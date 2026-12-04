import { ApiError } from "../errors.js";
import {
  changePassword,
  getProfile,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  updateProfile
} from "../services/profile.js";

function passwordRateEntry(store, key, windowMs) {
  const now = Date.now();
  let entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    store.set(key, entry);
  }
  return entry;
}

export function registerProfileRoutes(router) {
  router.get("/api/me", async (ctx) => {
    ctx.json(200, getProfile(ctx.db, ctx.session));
  }, { auth: true });

  router.patch("/api/me", async (ctx) => {
    const user = updateProfile(ctx.db, ctx.session, ctx.body || {});
    ctx.json(200, { user, session: { id: getProfile(ctx.db, ctx.session).session.id } });
  }, { auth: true });

  router.post("/api/me/password", async (ctx) => {
    const limit = ctx.config.passwordRateLimit;
    const key = `${ctx.ip}:${ctx.user.id}`;
    const entry = passwordRateEntry(ctx.passwordAttempts, key, limit.windowMs);
    if (entry.count >= limit.maxAttempts) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1000));
      ctx.json(429, {
        error: {
          code: "TOO_MANY_ATTEMPTS",
          message: "密码尝试次数过多，请稍后再试",
          details: { retryAfterSeconds: retryAfter }
        }
      }, { "Retry-After": String(retryAfter) });
      return;
    }
    try {
      const result = await changePassword(ctx.db, ctx.session, ctx.body || {}, ctx.config);
      ctx.passwordAttempts.delete(key);
      ctx.json(200, {
        changed: true,
        revokedSessions: result.revokedSessions,
        message: "密码已更新，其他登录设备已被下线"
      });
    } catch (error) {
      if (error.code === "INVALID_CURRENT_PASSWORD") entry.count += 1;
      if (error.code === "PROTECTED_FIELD") {
        throw new ApiError(400, "PROTECTED_FIELD", "修改密码只接受 currentPassword 和 newPassword", error.details);
      }
      throw error;
    }
  }, { auth: true });

  router.get("/api/me/sessions", async (ctx) => {
    ctx.json(200, { items: listSessions(ctx.db, ctx.session) });
  }, { auth: true });

  router.delete("/api/me/sessions/:id", async (ctx) => {
    ctx.json(200, revokeSession(ctx.db, ctx.session, ctx.params.id));
  }, { auth: true });

  router.post("/api/me/sessions/revoke-others", async (ctx) => {
    ctx.json(200, revokeOtherSessions(ctx.db, ctx.session));
  }, { auth: true });
}
