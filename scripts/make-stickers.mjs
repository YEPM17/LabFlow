#!/usr/bin/env node
/**
 * Generate LabFlow device QR stickers (70 x 45 mm) from the current backend data.
 *
 * Usage:
 *   node scripts/make-stickers.mjs --base https://labflow.example.edu
 *   node scripts/make-stickers.mjs --check
 *
 * Options:
 *   --base <url>   Public root of the deployed frontend (required for a real batch).
 *   --db <path>    SQLite file, default data/labflow.db.
 *   --out <dir>    Output directory, default docs/design/qr-stickers.
 *   --check        Verify the existing batch against the database; exit 1 on problems.
 *   --force        Replace a batch that was generated for a different base URL.
 *
 * Guarantees:
 *   - The QR payload is derived from devices.id, never typed by hand.
 *   - One file per id (sticker-<id>.svg), named from the database row.
 *   - manifest.json / manifest.csv record batch id, base URL, device fields and URLs.
 *   - After writing, every file is read back and checked against the expected URL.
 *   - --check detects missing, stale and orphaned stickers.
 */

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const WINE = "#892e39";
const INK = "#1c2325";
const MUTED = "#596360";
const FONT = "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif";

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
const has = (name) => argv.includes(`--${name}`);

const base = arg("base", "http://127.0.0.1:3000").replace(/\/+$/, "");
const dbPath = arg("db", "data/labflow.db");
const outDir = arg("out", "docs/design/qr-stickers");
const checkOnly = has("check");
const force = has("force");

const pad = (id) => String(id).padStart(2, "0");
const deviceUrl = (id) => `${base}/device.html?device=${id}`;
const stickerFile = (id) => path.join(outDir, `sticker-${pad(id)}.svg`);

const escapeXml = (value) =>
  String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[ch]);

function readDevices() {
  const db = new DatabaseSync(dbPath);
  try {
    const ddl = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='devices'").get();
    if (!ddl || !/AUTOINCREMENT/i.test(ddl.sql)) {
      console.warn("WARNING: devices.id is not AUTOINCREMENT; deleted ids may be reused, so old stickers could point to a new device.");
    }
    return db
      .prepare("SELECT id, code, name, room, type FROM devices ORDER BY id")
      .all()
      .map((row) => ({
        id: Number(row.id),
        code: String(row.code || ""),
        name: String(row.name),
        room: String(row.room),
        type: String(row.type)
      }));
  } finally {
    db.close();
  }
}

async function fetchQrPath(url) {
  const endpoint = "https://api.qrserver.com/v1/create-qr-code/";
  const query = `?size=300x300&format=svg&data=${encodeURIComponent(url)}`;
  const response = await fetch(endpoint + query);
  if (!response.ok) throw new Error(`QR service returned ${response.status} for ${url}`);
  const svg = await response.text();
  const pathMatch = /<path[^>]*\sd="([^"]+)"/.exec(svg);
  const viewBoxMatch = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  if (!pathMatch) throw new Error(`Cannot parse QR SVG for ${url}`);
  return {
    path: pathMatch[1],
    modules: viewBoxMatch ? Number(viewBoxMatch[1]) : 29
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchQrWithRetry(url, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fetchQrPath(url);
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) await sleep(700 * (attempt + 1));
    }
  }
  throw lastError;
}

/**
 * Reuse the QR already embedded in an existing sticker when the QR service is
 * unreachable, but only if that file encodes the same URL. This keeps layout
 * regeneration possible offline without ever reusing a code for another device.
 */
function readCachedQr(id, url) {
  const file = stickerFile(id);
  if (!fs.existsSync(file)) return null;
  const svg = fs.readFileSync(file, "utf8");
  if (!svg.includes(`<desc>${escapeXml(url)}</desc>`)) return null;
  const match = /<svg x="3.5" y="3.5"[^>]*viewBox="0 0 (\d+) \d+"[^>]*>\s*<path d="([^"]+)"/.exec(svg);
  if (!match) return null;
  return { modules: Number(match[1]), path: match[2] };
}

function logoMark(x, y, size) {
  const scale = size / 9;
  return `<g transform="translate(${x},${y}) scale(${scale})">
    <rect width="9" height="9" rx="1.7" fill="${WINE}"/>
    <path d="M2.3 2.3v5h2.5M5.9 2.3v5M5.9 2.3h2M5.9 4.9h1.7"
          fill="none" stroke="#ffffff" stroke-width="0.95" stroke-linecap="square"/>
  </g>`;
}

function stickerSvg(device, qr) {
  const id = pad(device.id);
  const url = deviceUrl(device.id);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="70mm" height="45mm" viewBox="0 0 70 45" role="img" aria-label="${escapeXml(device.name)} 预约二维码">
  <title>${escapeXml(device.name)} · No.${id}</title>
  <desc>${escapeXml(url)}</desc>
  <rect width="70" height="45" fill="#ffffff"/>
  <rect x="0" y="0" width="70" height="2.2" fill="${WINE}"/>
  ${logoMark(4, 5, 8.4)}
  <text x="14.2" y="9.1" font-family="${FONT}" font-size="2.5" font-weight="700" fill="${WINE}">LabFlow</text>
  <text x="14.2" y="12.2" font-family="${FONT}" font-size="1.7" fill="${MUTED}">实验室设备预约</text>
  <text x="4" y="19.8" font-family="${FONT}" font-size="4.2" font-weight="700" fill="${INK}">${escapeXml(device.name)}</text>
  <text x="4" y="23.8" font-family="${FONT}" font-size="2.2" fill="${MUTED}">${escapeXml(device.type)}</text>
  <text x="4" y="28.4" font-family="${FONT}" font-size="2.8" font-weight="700" letter-spacing="0.2" fill="${WINE}">编号 ${escapeXml(device.code || `No.${id}`)}</text>
  <text x="4" y="32.2" font-family="${FONT}" font-size="2.4" fill="${INK}">${escapeXml(device.room)}</text>
  <text x="4" y="38.8" font-family="${FONT}" font-size="2.4" font-weight="700" fill="${WINE}">扫码查看 · 预约需登录</text>
  <text x="4" y="42" font-family="${FONT}" font-size="1.8" fill="${MUTED}">学生账号登录后可预约</text>
  <g transform="translate(36,7)">
    <rect width="31" height="31" fill="#ffffff"/>
    <svg x="3.5" y="3.5" width="24" height="24" viewBox="0 0 ${qr.modules} ${qr.modules}">
      <path d="${qr.path}" fill="#000000"/>
    </svg>
  </g>
</svg>
`;
}

function templateSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="70mm" height="45mm" viewBox="0 0 70 45">
  <rect width="70" height="45" fill="#ffffff"/>
  <rect x="0" y="0" width="70" height="2.2" fill="${WINE}"/>
  ${logoMark(4, 5, 8.4)}
  <text x="14.2" y="9.1" font-family="${FONT}" font-size="2.5" font-weight="700" fill="${WINE}">LabFlow</text>
  <text x="14.2" y="12.2" font-family="${FONT}" font-size="1.7" fill="${MUTED}">实验室设备预约</text>
  <text x="4" y="19.8" font-family="${FONT}" font-size="4.2" font-weight="700" fill="${INK}">{{DEVICE_NAME}}</text>
  <text x="4" y="23.8" font-family="${FONT}" font-size="2.2" fill="${MUTED}">{{DEVICE_TYPE}}</text>
  <text x="4" y="28.4" font-family="${FONT}" font-size="2.8" font-weight="700" letter-spacing="0.2" fill="${WINE}">编号 {{DEVICE_CODE}}</text>
  <text x="4" y="32.2" font-family="${FONT}" font-size="2.4" fill="${INK}">{{ROOM}}</text>
  <text x="4" y="38.8" font-family="${FONT}" font-size="2.4" font-weight="700" fill="${WINE}">扫码查看 · 预约需登录</text>
  <text x="4" y="42" font-family="${FONT}" font-size="1.8" fill="${MUTED}">学生账号登录后可预约</text>
  <g transform="translate(36,7)">
    <rect width="31" height="31" fill="none" stroke="#c9c6bd" stroke-width="0.3" stroke-dasharray="1 1"/>
    <text x="15.5" y="16.6" text-anchor="middle" font-family="${FONT}" font-size="2.2" fill="#9a958b">QR</text>
  </g>
</svg>
`;
}

function printSheet(items) {
  const cells = items.map(({ svg }) => `<div class="cell">${svg}</div>`).join("\n");
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>LabFlow 设备二维码贴纸 · A4 打印版</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: ${FONT}; background: #fff; }
  .sheet { width: 186mm; display: grid; grid-template-columns: 70mm 70mm; gap: 8mm 10mm; }
  .cell { width: 70mm; height: 45mm; outline: 0.2mm dashed #d8d5cc; break-inside: avoid; }
  .cell svg { width: 70mm; height: 45mm; display: block; }
  @media screen { body { padding: 12mm; background: #efeee9; } .sheet { background: #fff; padding: 6mm; } }
</style>
</head>
<body>
<div class="sheet">
${cells}
</div>
</body>
</html>
`;
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(path.join(outDir, "manifest.json"), "utf8"));
  } catch {
    return null;
  }
}

function verifyBatch(devices) {
  const problems = [];
  const expectedFiles = new Set(devices.map((d) => `sticker-${pad(d.id)}.svg`));

  for (const device of devices) {
    const file = stickerFile(device.id);
    const relative = path.basename(file);
    if (!fs.existsSync(file)) {
      problems.push(["MISSING", relative, device.id, device.name]);
      continue;
    }
    const svg = fs.readFileSync(file, "utf8");
    const expected = `<desc>${escapeXml(deviceUrl(device.id))}</desc>`;
    if (!svg.includes(expected)) {
      problems.push(["STALE", relative, device.id, device.name]);
    } else {
      console.log(`OK       ${relative}  ${device.name}`);
    }
  }

  if (fs.existsSync(outDir)) {
    for (const file of fs.readdirSync(outDir)) {
      if (/^sticker-\d+\.svg$/.test(file) && !expectedFiles.has(file)) {
        problems.push(["ORPHAN", file, null, null]);
      }
    }
  }

  for (const [kind, file, id, name] of problems) {
    const suffix = id ? ` (device ${id} ${name ?? ""})` : " (not in devices table)";
    console.log(`${kind.padEnd(8)} ${file}${suffix}`);
  }
  return problems;
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function main() {
  const devices = readDevices();
  if (!devices.length) throw new Error(`No devices found in ${dbPath}`);

  if (checkOnly) {
    const problems = verifyBatch(devices);
    console.log(problems.length ? `\n${problems.length} problem(s) found.` : "\nAll stickers match the database.");
    process.exit(problems.length ? 1 : 0);
  }

  const previous = readManifest();
  if (previous && previous.base !== base && !force) {
    throw new Error(
      `Existing batch was generated for ${previous.base}. Re-run with --force to replace the whole batch.`
    );
  }

  fs.mkdirSync(outDir, { recursive: true });
  const items = [];
  for (const device of devices) {
    const url = deviceUrl(device.id);
    let qr;
    try {
      qr = await fetchQrWithRetry(url);
    } catch (error) {
      const cached = readCachedQr(device.id, url);
      if (!cached) throw error;
      console.warn(`warn     ${pad(device.id)} QR service unavailable; reused the cached code for ${url}`);
      qr = cached;
    }
    const svg = stickerSvg(device, qr);
    fs.writeFileSync(stickerFile(device.id), svg, "utf8");
    items.push({ device, svg });
    console.log(`sticker  ${pad(device.id)}  ${device.name} -> ${path.relative(process.cwd(), stickerFile(device.id))}`);
  }

  fs.writeFileSync(path.join(outDir, "print-sheet.html"), printSheet(items), "utf8");
  fs.writeFileSync(path.join(outDir, "sticker-template.svg"), templateSvg(), "utf8");
  fs.writeFileSync(path.join(outDir, "devices.json"), JSON.stringify(devices, null, 2), "utf8");

  const generatedAt = new Date().toISOString();
  const batch = {
    batchId: generatedAt.replace(/[:.]/g, "-"),
    base,
    generatedAt,
    count: devices.length,
    devices: devices.map((device) => ({
      ...device,
      url: deviceUrl(device.id),
      file: path.basename(stickerFile(device.id))
    }))
  };
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(batch, null, 2), "utf8");

  const header = ["id", "code", "name", "room", "type", "url", "file"];
  const rows = batch.devices.map((d) => [d.id, d.code, d.name, d.room, d.type, d.url, d.file]);
  const csv = "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
  fs.writeFileSync(path.join(outDir, "manifest.csv"), csv, "utf8");

  // Re-read what was just written; never trust the write blindly.
  const problems = verifyBatch(devices);
  if (problems.length) {
    throw new Error(`Generated batch failed self-check with ${problems.length} problem(s).`);
  }

  console.log(`\nBase URL: ${base}`);
  if (/127\.0\.0\.1|localhost/i.test(base)) {
    console.warn("WARNING: base URL is local. Regenerate with the deployed URL before printing.");
  }
  console.log(`Generated ${items.length} stickers in ${outDir}`);
  console.log(`Batch ${batch.batchId}; manifest.json / manifest.csv written.`);
  console.log("Print print-sheet.html at 100% scale on A4; do not use 'fit to page'.");
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
