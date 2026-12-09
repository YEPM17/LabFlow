import fs from "node:fs";
import path from "node:path";
import { config } from "../src/config.js";
import { closeDatabase, createDatabase, seedDatabase } from "../src/db.js";
import { insertDemoData } from "./seed-demo.js";

function removeDatabaseFiles() {
  for (const suffix of ["", "-wal", "-shm"]) {
    const target = config.dbPath + suffix;
    if (fs.existsSync(target)) {
      fs.rmSync(target, { force: true });
      console.log(`removed ${path.basename(target)}`);
    }
  }
}

function summarize(db) {
  const count = (table) => db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
  return {
    users: count("users"),
    devices: count("devices"),
    reservations: count("reservations"),
    repairs: count("repairs"),
    notifications: count("notifications")
  };
}

async function main() {
  removeDatabaseFiles();
  fs.mkdirSync(config.uploadDir, { recursive: true });

  const db = createDatabase(config.dbPath);
  await seedDatabase(db);
  await insertDemoData(db, config);

  const counts = summarize(db);
  const checks = [
    [counts.users >= 3, `示例账号 ${counts.users} 个（student / teacher / admin）`],
    [counts.devices >= 5, `演示设备 ${counts.devices} 台`],
    [counts.reservations >= 3, `预约样例 ${counts.reservations} 条（已通过 / 待审核 / 历史记录）`],
    [counts.repairs >= 1, `报修样例 ${counts.repairs} 条`],
    [counts.notifications >= 1, `通知样例 ${counts.notifications} 条`]
  ];

  let ok = true;
  console.log("\n演示环境自检：");
  for (const [passed, label] of checks) {
    console.log(`${passed ? "  ok  " : " warn "} ${label}`);
    if (!passed) ok = false;
  }

  closeDatabase(db);

  if (!ok) {
    console.error("\n演示库数据不完整，请检查 scripts/seed-demo.js 的种子数据。");
    process.exit(1);
  }
  console.log(`\n演示库已重建：${config.dbPath}`);
  console.log("下一步：node src/server.js，然后按 /api/net 返回的地址访问。");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
