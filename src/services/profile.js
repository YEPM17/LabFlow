import { createHash } from "node:crypto";
import { ApiError, conflict, notFound } from "../errors.js";
import { hashPassword, verifyPassword } from "../security.js";
import { timestampNow } from "../time.js";
import { optionalString, stringField } from "../validate.js";
import { mapUser } from "./users.js";

const PROTECTED_FIELDS = ["username", "role", "active", "password", "passwordHash", "createdAt"];

function validateEmail(value) {
  const email = optionalString(value, "邮箱", { max: 120 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, "INVALID_EMAIL", "邮箱格式无效");
  }
  return email;
}

/**
 * Sessions are identified outside the server by a short, stable fingerprint of
 * the stored token hash. It is one-way, so a leaked session id cannot be turned
 * back into a usable cookie.
 */
export function sessionPublicId(tokenHash) {
  return createHash("sha256").update(String(tokenHash)).digest("hex").slice(0, 16);
}

function rejectProtectedFields(body) {
  const found = PROTECTED_FIELDS.filter((field) => body[field] !== undefined);
  if (found.length) {
    throw new ApiError(400, "PROTECTED_FIELD", "用户名、角色、启用状态和密码不能在这里修改", {
      fields: found,
      hint: "用户名和角色由管理员维护；修改密码请使用 /api/me/password"
    });
  }
}

export function getProfile(db, session) {
  const unread = db.prepare(`
    SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL
  `).get(session.user.id).count;
  return {
    user: session.user,
    session: {
      id: sessionPublicId(session.tokenHash),
      expiresAt: new Date(session.expiresAt).toISOString()
    },
    editable: ["displayName", "email"]
  };
}

export function updateProfile(db, session, body) {
  rejectProtectedFields(body);
  if (body.displayName === undefined && body.email === undefined) {
    throw new ApiError(400, "NO_CHANGES", "没有需要保存的修改");
  }
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user.id);
  if (!row) throw notFound("未找到该账号");

  const displayName = body.displayName === undefined
    ? row.display_name
    : stringField(body.displayName, "姓名", { max: 60 });
  const email = body.email === undefined ? row.email : validateEmail(body.email);

  db.prepare("UPDATE users SET display_name = ?, email = ?, updated_at = ? WHERE id = ?")
    .run(displayName, email, timestampNow(), row.id);
  return mapUser(db.prepare("SELECT * FROM users WHERE id = ?").get(row.id));
}

export async function changePassword(db, session, body, config) {
  rejectProtectedFields(body);
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = stringField(body.newPassword, "新密码", { min: 8, max: 72 });
  if (!currentPassword) {
    throw new ApiError(400, "VALIDATION_ERROR", "请输入当前密码");
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, "SAME_PASSWORD", "新密码不能与当前密码相同");
  }

  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user.id);
  if (!row) throw notFound("未找到该账号");
  const valid = await verifyPassword(currentPassword, row.password_hash);
  if (!valid) {
    throw new ApiError(400, "INVALID_CURRENT_PASSWORD", "当前密码不正确");
  }

  const passwordHash = await hashPassword(newPassword);
  db.exec("BEGIN IMMEDIATE;");
  try {
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .run(passwordHash, timestampNow(), row.id);
    // Keep the session that performed the change, sign every other one out.
    const revoked = db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
      .run(row.id, session.tokenHash).changes;
    db.exec("COMMIT;");
    return { revokedSessions: Number(revoked) };
  } catch (error) {
    db.exec("ROLLBACK;");
    throw error;
  }
}

export function listSessions(db, session) {
  const rows = db.prepare(`
    SELECT token_hash, created_at, last_seen_at, expires_at
    FROM sessions
    WHERE user_id = ? AND expires_at > ?
    ORDER BY last_seen_at DESC
  `).all(session.user.id, Date.now());
  return rows.map((row) => ({
    id: sessionPublicId(row.token_hash),
    current: row.token_hash === session.tokenHash,
    createdAt: new Date(Number(row.created_at)).toISOString(),
    lastSeenAt: new Date(Number(row.last_seen_at)).toISOString(),
    expiresAt: new Date(Number(row.expires_at)).toISOString()
  }));
}

function assertSessionId(value) {
  const id = String(value || "").trim().toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(id)) {
    throw new ApiError(400, "VALIDATION_ERROR", "登录设备编号无效");
  }
  return id;
}

export function revokeSession(db, session, publicId) {
  const target = assertSessionId(publicId);
  if (target === sessionPublicId(session.tokenHash)) {
    throw conflict("CANNOT_REVOKE_CURRENT", "不能在这里下线当前设备，请使用退出登录");
  }
  const rows = db.prepare("SELECT token_hash FROM sessions WHERE user_id = ?").all(session.user.id);
  const match = rows.find((row) => sessionPublicId(row.token_hash) === target);
  if (!match) throw notFound("未找到该登录设备");
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(match.token_hash);
  return { revoked: 1, id: target };
}

export function revokeOtherSessions(db, session) {
  const revoked = db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
    .run(session.user.id, session.tokenHash).changes;
  return { revoked: Number(revoked) };
}
