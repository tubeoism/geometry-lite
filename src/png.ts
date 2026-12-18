// Xuất PNG từ SVG, đúng độ phân giải in (mặc định 300 dpi). Dùng @resvg/resvg-js nếu đã cài;
// chưa cài thì dùng LibreOffice (soffice) có sẵn trên máy. Ghi kèm khối pHYs để Word và trình xem
// ảnh hiểu đúng kích thước cm khi chèn.

import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RenderResult } from "./svg.ts";

const require = createRequire(import.meta.url);

export type PngOptions = { dpi?: number; fontFiles?: string[] };

// Danh sách phông thay thế cho Times New Roman nằm trong font-family của SVG (svg.ts).
// Nếu máy không có phông nào trong đó, resvg dùng phông serif dưới đây.

let crcTable: Uint32Array | undefined;
function crc32(buf: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Chèn (hoặc thay) khối pHYs ghi số điểm ảnh trên mét. */
export function setPngDpi(png: Uint8Array, dpi: number): Buffer {
  const ppm = Math.round(dpi / 0.0254);
  const body = Buffer.alloc(13);
  body.write("pHYs", 0, "ascii");
  body.writeUInt32BE(ppm, 4);
  body.writeUInt32BE(ppm, 8);
  body.writeUInt8(1, 12); // đơn vị: mét
  const chunk = Buffer.alloc(4 + 13 + 4);
  chunk.writeUInt32BE(9, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), 17);

  const src = Buffer.from(png);
  const parts: Buffer[] = [src.subarray(0, 8)];
  let pos = 8;
  let inserted = false;
  while (pos < src.length) {
    const lenN = src.readUInt32BE(pos);
    const type = src.toString("ascii", pos + 4, pos + 8);
    const end = pos + 12 + lenN;
    if (type === "IDAT" && !inserted) { parts.push(chunk); inserted = true; }
    if (type !== "pHYs") parts.push(src.subarray(pos, end));
    pos = end;
  }
  return Buffer.concat(parts);
}

function loadResvg(): typeof import("@resvg/resvg-js") | null {
  try { return require("@resvg/resvg-js") as typeof import("@resvg/resvg-js"); }
  catch (e) { if ((e as { code?: string }).code === "MODULE_NOT_FOUND") return null; throw e; }
}

/** Đổi SVG sang PNG bằng LibreOffice, đúng widthPx × heightPx điểm ảnh (phải cho cả hai, thiếu một thì LibreOffice bỏ qua). */
function pngBySoffice(svg: string, widthPx: number, heightPx: number): Buffer {
  const dir = mkdtempSync(join(tmpdir(), "geometry-lite-"));
  try {
    writeFileSync(join(dir, "hinh.svg"), svg);
    const filter = `png:draw_png_Export:{"PixelWidth":{"type":"long","value":"${widthPx}"},"PixelHeight":{"type":"long","value":"${heightPx}"}}`;
    try {
      execFileSync("soffice", [`-env:UserInstallation=file://${join(dir, "profile")}`, "--headless", "--convert-to", filter, "hinh.svg", "--outdir", dir],
        { cwd: dir, stdio: "ignore", timeout: 120_000 });
    } catch {
      throw new Error("Xuất PNG cần gói @resvg/resvg-js (npm install) hoặc LibreOffice (lệnh soffice); máy chưa có cả hai.");
    }
    return readFileSync(join(dir, "hinh.png"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Đổi kết quả render() sang PNG ở độ phân giải dpi. */
export function toPng(r: RenderResult, opts: PngOptions = {}): Buffer {
  const dpi = opts.dpi ?? 300;
  const widthPx = Math.max(1, Math.round((r.widthCm / 2.54) * dpi));
  const mod = loadResvg();
  if (!mod) return setPngDpi(pngBySoffice(r.svg, widthPx, Math.max(1, Math.round((r.heightCm / 2.54) * dpi))), dpi);
  const { Resvg } = mod;
  const resvg = new Resvg(r.svg, {
    fitTo: { mode: "width", value: widthPx },
    background: "#ffffff",
    font: {
      loadSystemFonts: true,
      fontFiles: opts.fontFiles ?? [],
      defaultFontFamily: "DejaVu Serif",
      serifFamily: "DejaVu Serif",
    },
  });
  return setPngDpi(resvg.render().asPng(), dpi);
}
