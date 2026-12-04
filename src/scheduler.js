import { atLocal } from "./time.js";
import { createNotification } from "./services/notifications.js";
import { reservationsForReminder, sweepNoShows } from "./services/reservations.js";

const REMINDER_MINUTES = 15;

export function runNoShowScan(db, config) {
  return sweepNoShows(db, config);
}

export function runReminderScan(db, config) {
  const now = Date.now();
  const rows = reservationsForReminder(db);
  for (const row of rows) {
    const startMs = atLocal(row.date, row.start_time, config.utcOffsetMinutes);
    if (!Number.isFinite(startMs)) continue;
    const minutesUntilStart = (startMs - now) / 60_000;
    if (minutesUntilStart <= 0) {
      db.prepare("UPDATE reservations SET reminder_sent = 1 WHERE id = ?").run(row.id);
      continue;
    }
    if (minutesUntilStart <= REMINDER_MINUTES) {
      createNotification(db, {
        userId: row.student_id,
        type: "reservation_reminder",
        title: "预约即将开始",
        body: `你预约的「${row.device_name_snapshot}」将在 ${row.date} ${row.start_time} 开始，请提前到场。`,
        relatedType: "reservation",
        relatedId: row.id
      });
      db.prepare("UPDATE reservations SET reminder_sent = 1 WHERE id = ?").run(row.id);
    }
  }
}

export function startReminderScheduler(db, config, intervalMs = 30_000) {
  const tick = () => {
    try {
      runNoShowScan(db, config);
    } catch (error) {
      console.error(`[scheduler] no-show ${error.stack || error}`);
    }
    try {
      runReminderScan(db, config);
    } catch (error) {
      console.error(`[scheduler] ${error.stack || error}`);
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  tick();
  return () => clearInterval(timer);
}
