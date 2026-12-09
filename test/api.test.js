import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createApp } from "../src/app.js";
import { config as defaultConfig } from "../src/config.js";
import { closeDatabase, createDatabase, seedDatabase } from "../src/db.js";
import { addDays, dateKey, localParts } from "../src/time.js";
import { runReminderScan } from "../src/scheduler.js";

const PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=";

async function startTestServer() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "labflow-test-"));
  const dbPath = path.join(directory, "test.db");
  const uploadDir = path.join(directory, "uploads");
  await fs.mkdir(uploadDir, { recursive: true });
  const db = createDatabase(dbPath);
  await seedDatabase(db);
  const config = {
    ...defaultConfig,
    dbPath,
    uploadDir,
    logRequests: false,
    maxBodyBytes: 12 * 1024 * 1024
  };
  const handler = createApp({ db, config });
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    db,
    config,
    directory,
    baseUrl: `http://127.0.0.1:${address.port}`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      closeDatabase(db);
      await fs.rm(directory, { recursive: true, force: true });
    }
  };
}

function createClient(baseUrl) {
  let cookie = "";
  async function request(pathname, { method = "GET", body, headers = {}, useCookie = true } = {}) {
    const requestHeaders = { ...headers };
    if (body !== undefined) requestHeaders["Content-Type"] = "application/json";
    if (useCookie && cookie) requestHeaders.Cookie = cookie;
    const response = await fetch(`${baseUrl}${pathname}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual"
    });
    const setCookies = response.headers.getSetCookie();
    if (setCookies.length) cookie = setCookies[0].split(";")[0];
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: response.status, data, headers: response.headers };
  }
  return {
    request,
    get cookie() { return cookie; },
    async login(username, password) {
      const result = await request("/api/auth/login", { method: "POST", body: { username, password } });
      assert.equal(result.status, 200, JSON.stringify(result.data));
      return result.data.user;
    }
  };
}

test("LabFlow API end-to-end", async (t) => {
  const server = await startTestServer();
  t.after(() => server.close());
  const student = createClient(server.baseUrl);
  const teacher = createClient(server.baseUrl);
  const admin = createClient(server.baseUrl);
  const anonymous = createClient(server.baseUrl);
  let approvedReservationId;
  let repairId;
  let newDeviceId;
  const tomorrow = addDays(dateKey(), 1);

  await t.test("health and static frontend", async () => {
    const health = await anonymous.request("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.status, "ok");
    const page = await fetch(`${server.baseUrl}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /LabFlow/);
    const devicePage = await fetch(`${server.baseUrl}/device.html`);
    assert.equal(devicePage.status, 200);
    assert.match(await devicePage.text(), /device\.js/);
    const adminPage = await fetch(`${server.baseUrl}/admin.html`);
    assert.equal(adminPage.status, 200);
    const adminMarkup = await adminPage.text();
    assert.match(adminMarkup, /admin\.js/);
    assert.match(adminMarkup, /用户与权限/);
    const teacherPage = await fetch(`${server.baseUrl}/teacher.html`);
    const teacherMarkup = await teacherPage.text();
    assert.match(teacherMarkup, /id="teacherQrDialog"/);
    assert.match(teacherMarkup, /workspace-151/);
    const teacherScript = await fetch(`${server.baseUrl}/teacher.js`);
    const teacherSource = await teacherScript.text();
    assert.match(teacherSource, /data-action="qr"/);
    assert.doesNotMatch(teacherSource, /href="\/api\/devices\/\$\{encodeURIComponent\(device\.id\)\}\/qr\.svg"/);
    const aboutPage = await fetch(`${server.baseUrl}/about.html`);
    assert.equal(aboutPage.status, 200);
    assert.match(await aboutPage.text(), /about\.js/);
    const loginPage = await fetch(`${server.baseUrl}/login.html`);
    assert.match(await loginPage.text(), /value="admin"/);
    const uiScript = await fetch(`${server.baseUrl}/ui.js`);
    const uiSource = await uiScript.text();
    assert.match(uiSource, /class="account-action account-about" href="about\.html"/);
    assert.doesNotMatch(uiSource, /class="account-action account-about" href="index\.html"/);
    const csp = page.headers.get("content-security-policy");
    assert.match(csp, /default-src 'self'/);
  });

  await t.test("public device directory exposes effective status", async () => {
    const result = await anonymous.request("/api/public/devices");
    assert.equal(result.status, 200);
    assert.equal(result.data.devices.length, 5);
    assert.equal(result.data.devices.find((device) => device.name === "焊台").status, "maintenance");
    const codes = result.data.devices.map((device) => device.code);
    assert.ok(codes.every((code) => /^LF-[2-9A-HJ-NP-Z]{6}$/.test(code)));
    const byCode = await anonymous.request(`/api/public/devices/code/${codes[0]}`);
    assert.equal(byCode.status, 200);
    assert.equal(byCode.data.device.id, result.data.devices[0].id);
    const unknownCode = await anonymous.request("/api/public/devices/code/LF-ZZZZZZ");
    assert.equal(unknownCode.status, 404);
  });

  await t.test("device QR endpoint serves the booking deep link as SVG", async () => {
    const qr = await anonymous.request("/api/devices/1/qr.svg");
    assert.equal(qr.status, 200);
    assert.match(qr.headers.get("content-type"), /image\/svg\+xml/);
    assert.match(qr.data, /<svg/);
    assert.match(qr.data, /device\.html\?device=1/);
    const missing = await anonymous.request("/api/devices/999/qr.svg");
    assert.equal(missing.status, 404);
  });

  await t.test("authentication rejects bad credentials and protects private routes", async () => {
    const bad = await anonymous.request("/api/auth/login", {
      method: "POST",
      body: { username: "student", password: "wrong-password" }
    });
    assert.equal(bad.status, 401);
    const privateResult = await anonymous.request("/api/devices");
    assert.equal(privateResult.status, 401);
    const user = await student.login("student", "Student@2026");
    assert.equal(user.role, "student");
    const me = await student.request("/api/auth/me");
    assert.equal(me.status, 200);
    assert.equal(me.data.user.displayName, "陈同学");
  });

  await t.test("device list supports keyword, room, type and status filters", async () => {
    const result = await student.request(`/api/devices?q=${encodeURIComponent("数字")}&room=${encodeURIComponent("实验楼 A201")}&type=${encodeURIComponent("电子测量")}`);
    assert.equal(result.status, 200);
    assert.equal(result.data.total, 1);
    assert.equal(result.data.items[0].name, "数字示波器");
    assert.deepEqual(result.data.summary, { total: 5, available: 4, reserved: 0, maintenance: 1 });
  });

  await t.test("reservation creation, conflict detection and approval", async () => {
    const created = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: 1, date: tomorrow, start: "09:00", end: "10:30" }
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.reservation.status, "pending");
    approvedReservationId = created.data.reservation.id;

    const conflict = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: 1, date: tomorrow, start: "10:00", end: "11:00" }
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.data.error.code, "RESERVATION_CONFLICT");

    const availability = await student.request(`/api/devices/1/availability?date=${tomorrow}&start=09:00&end=10:30`);
    assert.equal(availability.status, 200);
    assert.equal(availability.data.available, false);

    await teacher.login("teacher", "Teacher@2026");
    const pending = await teacher.request("/api/reservations?status=pending");
    assert.equal(pending.data.items.length, 1);
    const reviewed = await teacher.request(`/api/reservations/${approvedReservationId}/review`, {
      method: "POST",
      body: { decision: "approved" }
    });
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.data.reservation.status, "approved");

    const notifications = await student.request("/api/notifications");
    assert.equal(notifications.data.items[0].type, "reservation_approved");
    assert.equal(notifications.data.unreadCount, 1);
  });

  await t.test("student can cancel a pending booking and the slot is released", async () => {
    const created = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: 4, date: tomorrow, start: "11:00", end: "12:00" }
    });
    assert.equal(created.status, 201);
    const id = created.data.reservation.id;
    const cancelled = await student.request(`/api/reservations/${id}/cancel`, { method: "POST" });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.reservation.status, "cancelled");
    const availability = await student.request(`/api/devices/4/availability?date=${tomorrow}&start=11:00&end=12:00`);
    assert.equal(availability.data.available, true);
  });

  await t.test("approved reservation cannot be cancelled inside the cutoff window", async () => {
    const now = Date.now();
    const parts = localParts(now + 10 * 60_000, server.config.utcOffsetMinutes);
    const pad = (value) => String(value).padStart(2, "0");
    const localDate = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
    const start = `${pad(parts.hour)}:${pad(parts.minute)}`;
    const endParts = localParts(now + 70 * 60_000, server.config.utcOffsetMinutes);
    const end = `${pad(endParts.hour)}:${pad(endParts.minute)}`;
    server.db.prepare("UPDATE reservations SET date = ?, start_time = ?, end_time = ? WHERE id = ?")
      .run(localDate, start, end, approvedReservationId);
    const blocked = await student.request(`/api/reservations/${approvedReservationId}/cancel`, { method: "POST" });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.data.error.code, "CANCEL_WINDOW_CLOSED");
  });

  await t.test("repair workflow stores photos, updates device state and notifies the student", async () => {
    const created = await student.request("/api/repairs", {
      method: "POST",
      body: {
        deviceId: 2,
        title: "电源无输出",
        description: "开机后指示灯不亮",
        photos: [{ name: "fault.png", type: "image/png", data: PNG_DATA_URL }]
      }
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    repairId = created.data.repair.id;
    assert.equal(created.data.repair.photos.length, 1);

    const photo = await fetch(`${server.baseUrl}${created.data.repair.photos[0].url}`, {
      headers: { Cookie: student.cookie }
    });
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get("content-type"), "image/png");

    const tooMany = await student.request("/api/repairs", {
      method: "POST",
      body: {
        deviceId: 2,
        title: "多图测试",
        description: "四张图片应当被拒绝",
        photos: Array.from({ length: 4 }, (_, index) => ({ name: `p${index}.png`, type: "image/png", data: PNG_DATA_URL }))
      }
    });
    assert.equal(tooMany.status, 400);
    assert.equal(tooMany.data.error.code, "TOO_MANY_PHOTOS");

    const started = await teacher.request(`/api/repairs/${repairId}/start`, { method: "POST" });
    assert.equal(started.status, 200);
    assert.equal(started.data.repair.status, "processing");
    let device = await teacher.request("/api/devices/2");
    assert.equal(device.data.device.status, "maintenance");

    const completed = await teacher.request(`/api/repairs/${repairId}/complete`, { method: "POST" });
    assert.equal(completed.status, 200);
    assert.equal(completed.data.repair.status, "completed");
    device = await teacher.request("/api/devices/2");
    assert.equal(device.data.device.status, "available");

    const notifications = await student.request("/api/notifications");
    assert.ok(notifications.data.items.some((item) => item.type === "repair_completed"));
  });

  await t.test("equipment management enforces roles, snapshot updates and delete protection", async () => {
    const forbidden = await student.request("/api/devices", {
      method: "POST",
      body: { name: "越权设备", room: "实验楼 C101", type: "其他", description: "不应创建" }
    });
    assert.equal(forbidden.status, 403);

    const created = await teacher.request("/api/devices", {
      method: "POST",
      body: { name: "逻辑分析仪", room: "实验楼 C101", type: "电子测量", description: "用于数字信号分析" }
    });
    assert.equal(created.status, 201);
    newDeviceId = created.data.device.id;
    assert.match(created.data.device.code, /^LF-/);

    const booking = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: newDeviceId, date: tomorrow, start: "14:00", end: "15:00" }
    });
    assert.equal(booking.status, 201);
    const bookingId = booking.data.reservation.id;

    const renamed = await teacher.request(`/api/devices/${newDeviceId}`, {
      method: "PATCH",
      body: { name: "逻辑分析仪 Pro" }
    });
    assert.equal(renamed.status, 200);
    const updatedBooking = await teacher.request(`/api/reservations/${bookingId}`);
    assert.equal(updatedBooking.data.reservation.deviceName, "逻辑分析仪 Pro");

    const blockedDelete = await teacher.request(`/api/devices/${newDeviceId}`, { method: "DELETE" });
    assert.equal(blockedDelete.status, 409);
    assert.equal(blockedDelete.data.error.code, "DEVICE_IN_USE");

    await student.request(`/api/reservations/${bookingId}/cancel`, { method: "POST" });
    const deleted = await teacher.request(`/api/devices/${newDeviceId}`, { method: "DELETE" });
    assert.equal(deleted.status, 200);
    const historical = await teacher.request(`/api/reservations/${bookingId}`);
    assert.equal(historical.data.reservation.deviceId, null);
    assert.equal(historical.data.reservation.deviceName, "逻辑分析仪 Pro");
  });

  await t.test("administrator can manage users and the last admin is protected", async () => {
    await admin.login("admin", "Admin@2026");
    const users = await admin.request("/api/users");
    assert.equal(users.status, 200);
    assert.ok(users.data.items.length >= 3);

    const created = await admin.request("/api/users", {
      method: "POST",
      body: {
        username: "student2",
        displayName: "王同学",
        role: "student",
        password: "Student2@2026"
      }
    });
    assert.equal(created.status, 201);
    const otherStudent = createClient(server.baseUrl);
    await otherStudent.login("student2", "Student2@2026");
    const photoDenied = await fetch(`${server.baseUrl}/api/repairs/${repairId}/photos/${(await teacher.request(`/api/repairs/${repairId}`)).data.repair.photos[0].id}`, {
      headers: { Cookie: otherStudent.cookie }
    });
    assert.equal(photoDenied.status, 403);

    const adminRow = users.data.items.find((user) => user.username === "admin");
    const demote = await admin.request(`/api/users/${adminRow.id}`, {
      method: "PATCH",
      body: { role: "student" }
    });
    assert.equal(demote.status, 409);
    assert.equal(demote.data.error.code, "LAST_ADMIN");
  });

  await t.test("teacher stats expose weekly utilization and peak hours", async () => {
    const stats = await teacher.request("/api/stats/overview?days=7");
    assert.equal(stats.status, 200);
    assert.equal(stats.data.devices.total, 5);
    assert.ok(stats.data.weekly.daily.length === 7);
    assert.ok(Array.isArray(stats.data.weekly.peakHours));
  });

  await t.test("scheduler creates a 15-minute reservation reminder", async () => {
    server.db.prepare("UPDATE reservations SET reminder_sent = 0 WHERE id = ?").run(approvedReservationId);
    runReminderScan(server.db, server.config);
    const notifications = await student.request("/api/notifications?limit=100");
    assert.ok(notifications.data.items.some((item) => item.type === "reservation_reminder"));
  });

  await t.test("profile center edits the account but refuses protected fields", async () => {
    const me = await student.request("/api/me");
    assert.equal(me.status, 200);
    assert.equal(me.data.user.username, "student");
    assert.match(me.data.session.id, /^[0-9a-f]{16}$/);
    assert.equal(me.data.session.token, undefined);

    const escalated = await student.request("/api/me", { method: "PATCH", body: { role: "admin" } });
    assert.equal(escalated.status, 400);
    assert.equal(escalated.data.error.code, "PROTECTED_FIELD");

    const renamed = await student.request("/api/me", {
      method: "PATCH",
      body: { displayName: "陈同学（测试）", email: "student@example.edu.cn" }
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.user.displayName, "陈同学（测试）");
    assert.equal(renamed.data.user.role, "student");

    const restored = await student.request("/api/me", {
      method: "PATCH",
      body: { displayName: "陈同学", email: null }
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.user.displayName, "陈同学");
  });

  await t.test("password change keeps the current session and revokes the others", async () => {
    const laptop = createClient(server.baseUrl);
    const phone = createClient(server.baseUrl);
    await laptop.login("student2", "Student2@2026");
    await phone.login("student2", "Student2@2026");

    const sessions = await laptop.request("/api/me/sessions");
    assert.equal(sessions.status, 200);
    assert.ok(sessions.data.items.length >= 2);
    assert.equal(sessions.data.items.filter((item) => item.current).length, 1);

    const wrong = await laptop.request("/api/me/password", {
      method: "POST",
      body: { currentPassword: "not-the-password", newPassword: "FreshPass@2026" }
    });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.error.code, "INVALID_CURRENT_PASSWORD");

    const changed = await laptop.request("/api/me/password", {
      method: "POST",
      body: { currentPassword: "Student2@2026", newPassword: "FreshPass@2026" }
    });
    assert.equal(changed.status, 200);
    assert.ok(changed.data.revokedSessions >= 1);

    const keptAlive = await laptop.request("/api/me");
    assert.equal(keptAlive.status, 200);
    const revoked = await phone.request("/api/me");
    assert.equal(revoked.status, 401);

    const relogin = createClient(server.baseUrl);
    await relogin.login("student2", "FreshPass@2026");
    const others = await relogin.request("/api/me/sessions");
    const stale = others.data.items.find((item) => !item.current);
    if (stale) {
      const dropped = await relogin.request(`/api/me/sessions/${stale.id}`, { method: "DELETE" });
      assert.equal(dropped.status, 200);
    }
    const selfDrop = await relogin.request(
      `/api/me/sessions/${others.data.items.find((item) => item.current).id}`,
      { method: "DELETE" }
    );
    assert.equal(selfDrop.status, 409);
    assert.equal(selfDrop.data.error.code, "CANNOT_REVOKE_CURRENT");
  });

  await t.test("device photos are stored, served publicly and removable", async () => {
    const denied = await student.request("/api/devices/1/image", {
      method: "POST",
      body: { data: PNG_DATA_URL }
    });
    assert.equal(denied.status, 403);

    const tooBig = await teacher.request("/api/devices/1/image", {
      method: "POST",
      body: { data: `data:image/png;base64,${"A".repeat(3 * 1024 * 1024)}` }
    });
    assert.equal(tooBig.status, 400);

    const uploaded = await teacher.request("/api/devices/1/image", {
      method: "POST",
      body: { data: PNG_DATA_URL }
    });
    assert.equal(uploaded.status, 200, JSON.stringify(uploaded.data));
    assert.equal(uploaded.data.device.imageUrl, "/api/devices/1/image");

    const anonymousImage = await fetch(`${server.baseUrl}/api/devices/1/image`);
    assert.equal(anonymousImage.status, 200);
    assert.equal(anonymousImage.headers.get("content-type"), "image/png");

    const listing = await anonymous.request("/api/public/devices");
    const first = listing.data.devices.find((device) => device.id === 1);
    assert.equal(first.imageUrl, "/api/devices/1/image");

    const cleared = await teacher.request("/api/devices/1/image", { method: "DELETE" });
    assert.equal(cleared.status, 200);
    const gone = await fetch(`${server.baseUrl}/api/devices/1/image`);
    assert.equal(gone.status, 404);
  });

  await t.test("device model is searchable and copied into reservations", async () => {
    const updated = await teacher.request("/api/devices/1", {
      method: "PATCH",
      body: { model: "DS-1054Z" }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.device.model, "DS-1054Z");

    const found = await student.request("/api/devices?q=DS-1054Z");
    assert.equal(found.data.total, 1);
    assert.equal(found.data.items[0].name, "数字示波器");

    const created = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: 5, date: addDays(dateKey(), 2), start: "09:00", end: "10:00" }
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.reservation.deviceModel, "DM-3058E");
  });

  await t.test("check-in opens before the slot and returning frees the device", async () => {
    const created = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: 5, date: addDays(dateKey(), 3), start: "09:00", end: "10:00" }
    });
    assert.equal(created.status, 201);
    const id = created.data.reservation.id;
    await teacher.request(`/api/reservations/${id}/review`, {
      method: "POST",
      body: { decision: "approved" }
    });

    const early = await student.request(`/api/reservations/${id}/checkin`, { method: "POST" });
    assert.equal(early.status, 409);
    assert.equal(early.data.error.code, "CHECKIN_NOT_OPEN");

    const now = Date.now();
    const pad = (value) => String(value).padStart(2, "0");
    const startParts = localParts(now - 5 * 60_000, server.config.utcOffsetMinutes);
    const endParts = localParts(now + 55 * 60_000, server.config.utcOffsetMinutes);
    const localDate = `${startParts.year}-${pad(startParts.month)}-${pad(startParts.day)}`;
    server.db.prepare("UPDATE reservations SET date = ?, start_time = ?, end_time = ? WHERE id = ?")
      .run(localDate, `${pad(startParts.hour)}:${pad(startParts.minute)}`, `${pad(endParts.hour)}:${pad(endParts.minute)}`, id);

    const ready = await student.request(`/api/reservations/${id}`);
    assert.equal(ready.data.reservation.canCheckIn, true);

    const checked = await student.request(`/api/reservations/${id}/checkin`, { method: "POST" });
    assert.equal(checked.status, 200, JSON.stringify(checked.data));
    assert.equal(checked.data.reservation.status, "checked_in");
    assert.ok(checked.data.reservation.checkedInAt);

    const occupied = await student.request("/api/devices/5");
    assert.equal(occupied.data.device.status, "reserved");

    const duplicate = await student.request(`/api/reservations/${id}/checkin`, { method: "POST" });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.data.error.code, "ALREADY_CHECKED_IN");

    const returned = await student.request(`/api/reservations/${id}/return`, { method: "POST" });
    assert.equal(returned.status, 200);
    assert.equal(returned.data.reservation.status, "completed");

    const freed = await student.request("/api/devices/5");
    assert.equal(freed.data.device.status, "available");
  });

  await t.test("missed bookings become no-shows and the limit blocks new requests", async () => {
    const created = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: 4, date: addDays(dateKey(), 4), start: "14:00", end: "15:00" }
    });
    assert.equal(created.status, 201);
    const id = created.data.reservation.id;
    await teacher.request(`/api/reservations/${id}/review`, {
      method: "POST",
      body: { decision: "approved" }
    });

    const now = Date.now();
    const pad = (value) => String(value).padStart(2, "0");
    const startParts = localParts(now - 3 * 60 * 60_000, server.config.utcOffsetMinutes);
    const endParts = localParts(now - 2 * 60 * 60_000, server.config.utcOffsetMinutes);
    const localDate = `${startParts.year}-${pad(startParts.month)}-${pad(startParts.day)}`;
    server.db.prepare("UPDATE reservations SET date = ?, start_time = ?, end_time = ? WHERE id = ?")
      .run(localDate, `${pad(startParts.hour)}:${pad(startParts.minute)}`, `${pad(endParts.hour)}:${pad(endParts.minute)}`, id);

    const marked = await teacher.request(`/api/reservations/${id}/no-show`, { method: "POST" });
    assert.equal(marked.status, 200, JSON.stringify(marked.data));
    assert.equal(marked.data.reservation.status, "no_show");

    const list = await student.request("/api/reservations?pageSize=200");
    assert.equal(list.data.summary.no_show, 1);
    assert.equal(list.data.noShow.count, 1);
    assert.equal(list.data.noShow.blocked, false);

    const notification = await student.request("/api/notifications?limit=100");
    assert.ok(notification.data.items.some((item) => item.type === "reservation_no_show"));

    // Fill the window up to the configured limit, then expect a hard block.
    const insert = server.db.prepare(`
      INSERT INTO reservations
        (id, student_id, device_id, device_name_snapshot, device_model_snapshot, date, start_time, end_time,
         status, reject_reason, reviewed_by, reviewed_at, reminder_sent, created_at, updated_at)
      VALUES (?, 1, 4, '信号发生器', '', ?, '08:00', '09:00', 'no_show', NULL, NULL, NULL, 0, ?, ?)
    `);
    for (let index = 0; index < server.config.noShowLimit; index += 1) {
      insert.run(`no-show-fixture-${index}`, addDays(dateKey(), -1), "2026-01-01 08:00:00", "2026-01-01 08:00:00");
    }
    const blocked = await student.request("/api/reservations", {
      method: "POST",
      body: { deviceId: 4, date: addDays(dateKey(), 5), start: "09:00", end: "10:00" }
    });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.data.error.code, "NO_SHOW_LIMIT");

    for (let index = 0; index < server.config.noShowLimit; index += 1) {
      server.db.prepare("DELETE FROM reservations WHERE id = ?").run(`no-show-fixture-${index}`);
    }
  });

  await t.test("notifications can be marked read and logout invalidates the session", async () => {
    const list = await student.request("/api/notifications");
    const unread = list.data.items.find((item) => !item.readAt);
    if (unread) {
      const marked = await student.request(`/api/notifications/${unread.id}/read`, { method: "POST" });
      assert.equal(marked.status, 200);
    }
    const loggedOut = await student.request("/api/auth/logout", { method: "POST" });
    assert.equal(loggedOut.status, 204);
    const me = await student.request("/api/auth/me");
    assert.equal(me.status, 401);
  });

  await t.test("marking the same notification read twice stays idempotent", async () => {
    const studentUser = server.db.prepare("SELECT id FROM users WHERE username = 'student'").get();
    const fixtureId = "idempotent-check";
    server.db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, body, related_type, related_id, read_at, created_at)
      VALUES (?, ?, 'system', '幂等校验', '', NULL, NULL, NULL, '2026-12-10 09:00:00')
    `).run(fixtureId, studentUser.id);

    await student.login("student", "Student@2026");
    const first = await student.request(`/api/notifications/${fixtureId}/read`, { method: "POST" });
    assert.equal(first.status, 200);
    assert.equal(first.data.changed, true);
    const firstCount = first.data.unreadCount;

    const second = await student.request(`/api/notifications/${fixtureId}/read`, { method: "POST" });
    assert.equal(second.status, 200);
    assert.equal(second.data.changed, false);
    assert.equal(second.data.unreadCount, firstCount);

    server.db.prepare("DELETE FROM notifications WHERE id = ?").run(fixtureId);
  });

  await t.test("read-all keeps the badge in sync with the server count", async () => {
    const studentUser = server.db.prepare("SELECT id FROM users WHERE username = 'student'").get();
    const fixtureIds = ["read-all-a", "read-all-b"];
    for (const id of fixtureIds) {
      server.db.prepare(`
        INSERT INTO notifications (id, user_id, type, title, body, related_type, related_id, read_at, created_at)
        VALUES (?, ?, 'system', '全部已读校验', '', NULL, NULL, NULL, '2026-12-10 10:00:00')
      `).run(id, studentUser.id);
    }

    const marked = await student.request("/api/notifications/read-all", { method: "POST" });
    assert.equal(marked.status, 200);
    assert.ok(marked.data.changed >= fixtureIds.length);
    assert.equal(marked.data.unreadCount, 0);

    const list = await student.request("/api/notifications?limit=100");
    assert.equal(list.status, 200);
    assert.equal(list.data.unreadCount, 0);
    assert.ok(list.data.items.every((item) => Boolean(item.readAt)));

    for (const id of fixtureIds) {
      server.db.prepare("DELETE FROM notifications WHERE id = ?").run(id);
    }
  });

  await t.test("notifications are scoped to the signed-in account", async () => {
    const teacherUser = server.db.prepare("SELECT id FROM users WHERE role = 'teacher' ORDER BY id LIMIT 1").get();
    const fixtureId = "teacher-only-check";
    server.db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, body, related_type, related_id, read_at, created_at)
      VALUES (?, ?, 'system', '仅教师可见', '', NULL, NULL, NULL, '2026-12-10 11:00:00')
    `).run(fixtureId, teacherUser.id);

    await teacher.login("teacher", "Teacher@2026");
    const teacherCount = (await teacher.request("/api/notifications?limit=100")).data.unreadCount;

    const studentList = await student.request("/api/notifications?limit=100");
    assert.equal(studentList.status, 200);
    assert.ok(!studentList.data.items.some((item) => item.id === fixtureId));

    const crossRead = await student.request(`/api/notifications/${fixtureId}/read`, { method: "POST" });
    assert.equal(crossRead.status, 200);
    assert.equal(crossRead.data.changed, false);

    const afterCount = (await teacher.request("/api/notifications?limit=100")).data.unreadCount;
    assert.equal(afterCount, teacherCount);

    server.db.prepare("DELETE FROM notifications WHERE id = ?").run(fixtureId);
  });
});
