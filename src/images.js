import path from "node:path";
import { ApiError } from "./errors.js";

/**
 * Supported image types and the file extension used on disk. The MIME type is
 * always taken from the file content, never from the browser-supplied type.
 */
export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif"
};

export function sniffImageMime(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (buffer.length >= 8
    && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) {
    return "image/png";
  }
  if (buffer.length >= 6 && buffer.subarray(0, 6).toString("ascii").match(/^GIF8[79]a$/)) {
    return "image/gif";
  }
  if (buffer.length >= 12
    && buffer.subarray(0, 4).toString("ascii") === "RIFF"
    && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}

export function safeOriginalName(value, fallback) {
  if (typeof value !== "string" || !value.trim()) return fallback;
  return path.basename(value.trim()).replace(/[^\w.\-\u4e00-\u9fa5 ]/g, "_").slice(0, 120) || fallback;
}

/**
 * Turns a `data:image/...;base64,` string into a verified buffer. Both the
 * declared type and the real signature must agree, otherwise the upload is
 * rejected before anything is written to disk.
 */
export function decodeImageDataUrl(value, { maxBytes, label = "图片" } = {}) {
  const dataUrl = String(value || "");
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(dataUrl);
  if (!match) {
    throw new ApiError(400, "INVALID_IMAGE", `${label}格式无效，仅支持 JPEG、PNG、WebP、GIF`);
  }
  const declaredMime = match[1];
  const buffer = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  if (buffer.length === 0) {
    throw new ApiError(400, "EMPTY_IMAGE", `${label}内容为空`);
  }
  if (maxBytes && buffer.length > maxBytes) {
    throw new ApiError(400, "IMAGE_TOO_LARGE", `${label}超过 ${Math.round(maxBytes / 1024 / 1024)}MB`);
  }
  const mimeType = sniffImageMime(buffer);
  if (!mimeType || mimeType !== declaredMime || !IMAGE_TYPES[mimeType]) {
    throw new ApiError(400, "INVALID_IMAGE_TYPE", `${label}内容与图片类型不匹配`);
  }
  return { buffer, mimeType, extension: IMAGE_TYPES[mimeType] };
}
