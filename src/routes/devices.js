import fs from "node:fs";
import {
  createDevice,
  deleteDevice,
  deviceAvailability,
  getDevice,
  getDeviceByCode,
  listDevices,
  listPublicDevices,
  updateDevice
} from "../services/devices.js";
import {
  clearDeviceImage,
  readDeviceImage,
  setDeviceImage
} from "../services/deviceImages.js";
import { qrSvg } from "../qr.js";

function publicBase(ctx) {
  const configured = ctx.config.publicBaseUrl;
  if (configured) return configured.replace(/\/+$/, "");
  const forwarded = String(ctx.req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return `${forwarded || "http"}://${ctx.req.headers.host}`;
}

export function registerDeviceRoutes(router) {
  router.get("/api/public/devices", async (ctx) => {
    ctx.json(200, { devices: listPublicDevices(ctx.db) });
  });

  router.get("/api/public/devices/code/:code", async (ctx) => {
    ctx.json(200, { device: getDeviceByCode(ctx.db, ctx.params.code) });
  });

  router.get("/api/devices/:id/qr.svg", async (ctx) => {
    const device = getDevice(ctx.db, ctx.params.id);
    const url = `${publicBase(ctx)}/device.html?device=${device.id}`;
    const svg = qrSvg(url, {
      title: `${device.name} 预约二维码`,
      label: `${device.name} 设备预约二维码`
    });
    ctx.res.writeHead(200, {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Length": Buffer.byteLength(svg),
      "Cache-Control": "public, max-age=300"
    });
    ctx.handled = true;
    ctx.res.end(svg);
  });

  // Public on purpose: the device catalog, the QR landing page and the student
  // cards all show the same photo, and a device photo carries no personal data.
  router.get("/api/devices/:id/image", async (ctx) => {
    const image = await readDeviceImage(ctx.db, ctx.params.id, ctx.config);
    ctx.res.writeHead(200, {
      "Content-Type": image.mimeType,
      "Content-Length": image.size,
      "Cache-Control": "public, max-age=300",
      ETag: `W/"${image.size.toString(16)}-${image.mimeType.length}"`
    });
    ctx.handled = true;
    const stream = fs.createReadStream(image.filePath);
    stream.on("error", () => ctx.res.destroy());
    stream.pipe(ctx.res);
  });

  router.post("/api/devices/:id/image", async (ctx) => {
    const result = await setDeviceImage(ctx.db, ctx.params.id, ctx.body || {}, ctx.config);
    ctx.json(200, {
      image: result,
      device: getDevice(ctx.db, ctx.params.id)
    });
  }, { auth: true, roles: ["teacher", "admin"] });

  router.delete("/api/devices/:id/image", async (ctx) => {
    await clearDeviceImage(ctx.db, ctx.params.id, ctx.config);
    ctx.json(200, { image: { imageUrl: null }, device: getDevice(ctx.db, ctx.params.id) });
  }, { auth: true, roles: ["teacher", "admin"] });

  router.get("/api/devices", async (ctx) => {
    ctx.json(200, listDevices(ctx.db, ctx.query, ctx.config));
  }, { auth: true });

  router.get("/api/devices/:id", async (ctx) => {
    ctx.json(200, { device: getDevice(ctx.db, ctx.params.id) });
  }, { auth: true });

  router.get("/api/devices/:id/availability", async (ctx) => {
    ctx.json(200, deviceAvailability(ctx.db, ctx.params.id, ctx.query, ctx.config));
  }, { auth: true });

  router.post("/api/devices", async (ctx) => {
    ctx.json(201, { device: createDevice(ctx.db, ctx.body || {}) });
  }, { auth: true, roles: ["teacher", "admin"] });

  router.patch("/api/devices/:id", async (ctx) => {
    ctx.json(200, { device: updateDevice(ctx.db, ctx.params.id, ctx.body || {}) });
  }, { auth: true, roles: ["teacher", "admin"] });

  router.delete("/api/devices/:id", async (ctx) => {
    const device = deleteDevice(ctx.db, ctx.params.id);
    ctx.json(200, { deleted: true, device });
  }, { auth: true, roles: ["teacher", "admin"] });
}
