import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const qrcode = require("./vendor/qrcode.cjs");

const CELL_PX = 8;
const MARGIN_MODULES = 4;

const escapeXml = (value) =>
  String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[ch]);

/**
 * Render a QR code as a standalone SVG string.
 * Uses the vendored MIT-licensed qrcode-generator (single file, no npm install).
 */
export function qrSvg(text, { title = "", label = "" } = {}) {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();

  const modules = qr.getModuleCount();
  const size = (modules + MARGIN_MODULES * 2) * CELL_PX;
  let path = "";
  for (let row = 0; row < modules; row += 1) {
    for (let col = 0; col < modules; col += 1) {
      if (!qr.isDark(row, col)) continue;
      const x = (col + MARGIN_MODULES) * CELL_PX;
      const y = (row + MARGIN_MODULES) * CELL_PX;
      path += `M${x},${y}h${CELL_PX}v${CELL_PX}h-${CELL_PX}z`;
    }
  }

  const aria = label ? ` aria-label="${escapeXml(label)}"` : "";
  const titleTag = title ? `<title>${escapeXml(title)}</title>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img"${aria}>${titleTag}<desc>${escapeXml(text)}</desc><rect width="100%" height="100%" fill="#ffffff"/><path d="${path}" fill="#000000"/></svg>`;
}
