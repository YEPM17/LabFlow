import {
  cancelReservation,
  checkInReservation,
  createReservation,
  getReservation,
  listReservations,
  markNoShow,
  returnReservation,
  reviewReservation
} from "../services/reservations.js";

export function registerReservationRoutes(router) {
  router.get("/api/reservations", async (ctx) => {
    ctx.json(200, listReservations(ctx.db, ctx.user, ctx.query, ctx.config));
  }, { auth: true });

  router.get("/api/reservations/:id", async (ctx) => {
    ctx.json(200, { reservation: getReservation(ctx.db, ctx.user, ctx.params.id, ctx.config) });
  }, { auth: true });

  router.post("/api/reservations", async (ctx) => {
    ctx.json(201, { reservation: createReservation(ctx.db, ctx.user, ctx.body || {}, ctx.config) });
  }, { auth: true, roles: ["student"] });

  router.post("/api/reservations/:id/cancel", async (ctx) => {
    ctx.json(200, { reservation: cancelReservation(ctx.db, ctx.user, ctx.params.id, ctx.config) });
  }, { auth: true, roles: ["student"] });

  router.post("/api/reservations/:id/review", async (ctx) => {
    ctx.json(200, { reservation: reviewReservation(ctx.db, ctx.user, ctx.params.id, ctx.body || {}, ctx.config) });
  }, { auth: true, roles: ["teacher", "admin"] });

  router.post("/api/reservations/:id/checkin", async (ctx) => {
    ctx.json(200, { reservation: checkInReservation(ctx.db, ctx.user, ctx.params.id, ctx.config) });
  }, { auth: true, roles: ["student"] });

  router.post("/api/reservations/:id/return", async (ctx) => {
    ctx.json(200, { reservation: returnReservation(ctx.db, ctx.user, ctx.params.id, ctx.config) });
  }, { auth: true });

  router.post("/api/reservations/:id/no-show", async (ctx) => {
    ctx.json(200, { reservation: markNoShow(ctx.db, ctx.user, ctx.params.id, ctx.config) });
  }, { auth: true, roles: ["teacher", "admin"] });
}
