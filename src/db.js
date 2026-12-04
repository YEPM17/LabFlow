import fs from "node:fs";
import path from "node:path";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";
import { newDeviceCode } from "./ids.js";
import { hashPassword } from "./security.js";
import { timestampNow } from "./time.js";

const schemaSql = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

const SCHEMA_VERSION = 3;

function tableColumns(db, table) {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
}

function addColumn(db, table, column, definition) {
  if (!tableColumns(db, table).includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

/**
 * Old databases keep the table definition they were created with, because
 * CREATE TABLE IF NOT EXISTS does nothing. Every upgrade therefore needs an
 * explicit step; all of them are idempotent so they can run on any version.
 */
function migrateSchema(db) {
  addColumn(db, "devices", "code", "TEXT");
  addColumn(db, "devices", "model", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "devices", "image_name", "TEXT");
  addColumn(db, "devices", "image_mime", "TEXT");

  // The reservation status CHECK constraint cannot be widened in place, so a
  // database that predates check-in support is rebuilt once. Nothing references
  // reservations, which keeps the copy safe.
  if (!tableColumns(db, "reservations").includes("checked_in_at")) {
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(`
        CREATE TABLE reservations_v3 (
          id TEXT PRIMARY KEY,
          student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
          device_id INTEGER REFERENCES devices(id) ON DELETE SET NULL,
          device_name_snapshot TEXT NOT NULL,
          device_model_snapshot TEXT NOT NULL DEFAULT '',
          date TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK (status IN ('pending', 'approved', 'checked_in', 'completed', 'rejected', 'cancelled', 'no_show')),
          reject_reason TEXT,
          reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          reviewed_at TEXT,
          checked_in_at TEXT,
          returned_at TEXT,
          no_show_marked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          reminder_sent INTEGER NOT NULL DEFAULT 0 CHECK (reminder_sent IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO reservations_v3
          (id, student_id, device_id, device_name_snapshot, date, start_time, end_time,
           status, reject_reason, reviewed_by, reviewed_at, reminder_sent, created_at, updated_at)
        SELECT id, student_id, device_id, device_name_snapshot, date, start_time, end_time,
               status, reject_reason, reviewed_by, reviewed_at, reminder_sent, created_at, updated_at
        FROM reservations;
        DROP TABLE reservations;
        ALTER TABLE reservations_v3 RENAME TO reservations;
        CREATE INDEX IF NOT EXISTS idx_reservations_student ON reservations(student_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_reservations_device_date ON reservations(device_id, date, status);
        CREATE INDEX IF NOT EXISTS idx_reservations_status ON reservations(status);
      `);
      db.exec("COMMIT;");
    } catch (error) {
      db.exec("ROLLBACK;");
      throw error;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  } else {
    addColumn(db, "reservations", "device_model_snapshot", "TEXT NOT NULL DEFAULT ''");
    addColumn(db, "reservations", "returned_at", "TEXT");
    addColumn(db, "reservations", "no_show_marked_by", "INTEGER");
  }

  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
}

function ensureDeviceCodes(db) {
  const columns = db.prepare("PRAGMA table_info(devices)").all();
  if (!columns.some((column) => column.name === "code")) {
    db.exec("ALTER TABLE devices ADD COLUMN code TEXT;");
  }
  const missing = db.prepare("SELECT id FROM devices WHERE code IS NULL OR code = ''").all();
  if (missing.length) {
    const update = db.prepare("UPDATE devices SET code = ? WHERE id = ?");
    const exists = db.prepare("SELECT 1 FROM devices WHERE code = ?");
    for (const row of missing) {
      let code;
      do {
        code = newDeviceCode();
      } while (exists.get(code));
      update.run(code, row.id);
    }
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_devices_code ON devices(code);");
}

export function createDatabase(filePath = config.dbPath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(schemaSql);
  migrateSchema(db);
  ensureDeviceCodes(db);
  return db;
}

export function withTransaction(db, operation) {
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = operation();
    db.exec("COMMIT;");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // The original error is more useful than a failed rollback.
    }
    throw error;
  }
}

function insertUser(db, { username, displayName, role, passwordHash, email = null }) {
  const now = timestampNow();
  db.prepare(`
    INSERT INTO users (username, display_name, role, password_hash, email, active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
  `).run(username, displayName, role, passwordHash, email, now, now);
}

export async function seedDatabase(db, { demoAccounts = config.demoAccounts } = {}) {
  const userCount = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (userCount === 0) {
    const hashes = await Promise.all([
      hashPassword(demoAccounts.student.password),
      hashPassword(demoAccounts.teacher.password),
      hashPassword(demoAccounts.admin.password)
    ]);
    withTransaction(db, () => {
      insertUser(db, {
        username: demoAccounts.student.username,
        displayName: demoAccounts.student.displayName,
        role: "student",
        passwordHash: hashes[0]
      });
      insertUser(db, {
        username: demoAccounts.teacher.username,
        displayName: demoAccounts.teacher.displayName,
        role: "teacher",
        passwordHash: hashes[1],
        email: "teacher@example.edu.cn"
      });
      insertUser(db, {
        username: demoAccounts.admin.username,
        displayName: demoAccounts.admin.displayName,
        role: "admin",
        passwordHash: hashes[2]
      });
    });
  }

  const deviceCount = db.prepare("SELECT COUNT(*) AS count FROM devices").get().count;
  if (deviceCount === 0) {
    const now = timestampNow();
    const devices = [
      ["数字示波器", "DS-1102Z-E", "实验楼 A201", "电子测量", "available", "用于测量和观察电子信号"],
      ["直流稳压电源", "DP-832", "实验楼 A201", "电源设备", "available", "为电子实验提供稳定电源"],
      ["焊台", "FX-888D", "实验楼 B102", "焊接设备", "maintenance", "用于电子元器件焊接"],
      ["信号发生器", "DG-1022Z", "实验楼 A203", "信号源", "available", "用于产生测试信号"],
      ["数字万用表", "DM-3058E", "实验楼 B105", "电子测量", "available", "用于测量电压、电流和电阻"]
    ];
    const statement = db.prepare(`
      INSERT INTO devices (code, name, model, room, type, status, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    withTransaction(db, () => {
      for (const device of devices) statement.run(newDeviceCode(), ...device, now, now);
    });
  }
}

export function closeDatabase(db) {
  try {
    db.close();
  } catch {
    // Already closed.
  }
}
