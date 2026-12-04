import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { notFound } from "../errors.js";
import { decodeImageDataUrl } from "../images.js";
import { integerField } from "../validate.js";
import { timestampNow } from "../time.js";

export function deviceImageDir(uploadDir) {
  return path.join(uploadDir, "devices");
}

function storedFileName(deviceId, extension) {
  return `${deviceId}-${randomBytes(6).toString("hex")}.${extension}`;
}

async function removeFile(directory, name) {
  if (!name) return;
  await fs.rm(path.join(directory, path.basename(name)), { force: true }).catch(() => {});
}

/**
 * Replaces the photo of one device. The new file is written and committed
 * first; the previous file is removed afterwards so a failed write never
 * leaves the catalog pointing at a missing image.
 */
export async function setDeviceImage(db, id, body, config) {
  const deviceId = integerField(id, "设备编号");
  const row = db.prepare("SELECT id, image_name FROM devices WHERE id = ?").get(deviceId);
  if (!row) throw notFound("未找到该设备");

  const decoded = decodeImageDataUrl(body?.data, {
    maxBytes: config.maxDeviceImageBytes,
    label: "设备图片"
  });
  const directory = deviceImageDir(config.uploadDir);
  await fs.mkdir(directory, { recursive: true });
  const fileName = storedFileName(deviceId, decoded.extension);
  await fs.writeFile(path.join(directory, fileName), decoded.buffer, { mode: 0o600, flag: "wx" });

  try {
    db.prepare(`
      UPDATE devices SET image_name = ?, image_mime = ?, updated_at = ? WHERE id = ?
    `).run(fileName, decoded.mimeType, timestampNow(), deviceId);
  } catch (error) {
    await removeFile(directory, fileName);
    throw error;
  }
  await removeFile(directory, row.image_name);
  return { imageUrl: `/api/devices/${deviceId}/image`, mimeType: decoded.mimeType, sizeBytes: decoded.buffer.length };
}

export async function clearDeviceImage(db, id, config) {
  const deviceId = integerField(id, "设备编号");
  const row = db.prepare("SELECT id, image_name FROM devices WHERE id = ?").get(deviceId);
  if (!row) throw notFound("未找到该设备");
  db.prepare("UPDATE devices SET image_name = NULL, image_mime = NULL, updated_at = ? WHERE id = ?")
    .run(timestampNow(), deviceId);
  await removeFile(deviceImageDir(config.uploadDir), row.image_name);
  return { imageUrl: null };
}

export async function readDeviceImage(db, id, config) {
  const deviceId = integerField(id, "设备编号");
  const row = db.prepare("SELECT image_name, image_mime FROM devices WHERE id = ?").get(deviceId);
  if (!row) throw notFound("未找到该设备");
  if (!row.image_name) throw notFound("该设备还没有图片");
  const directory = deviceImageDir(config.uploadDir);
  const filePath = path.join(directory, path.basename(row.image_name));
  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    throw notFound("设备图片文件不存在");
  }
  return { filePath, mimeType: row.image_mime || "application/octet-stream", size: stat.size };
}
