// Sơ đồ giải toán Tiểu học, nét đen trắng: sơ đồ đoạn thẳng (tổng - tỉ, hiệu - tỉ, tổng - hiệu)
// và sơ đồ chuyển động đều. Dựng thành nét, vùng tô và chữ của cùng một "cảnh" (Scene) như hình học.

import { type Vec, v } from "./geom.ts";
import type { Scene, FillStyle, LineStyle } from "./engine.ts";

type Err = (line: number, msg: string) => never;

export type TapeRow = {
  name: string; parts: number; line: number;
  extra?: number; extraText?: string; less?: number; lessText?: string;
  right?: string; fill?: FillStyle;
};
export type TapeState = {
  line: number; unit: number; height: number; gap: number; // height, gap: cm
  rows: TapeRow[]; total?: string; diff?: string; diffLine?: number;
};
/** height, gap tính bằng cm khi in, để hàng không phình ra khi sơ đồ có ít phần. */
export const tapeState = (line: number): TapeState => ({ line, unit: 1, height: 0.5, gap: 0.42, rows: [] });

export type Stop = { name: string; at: number; line: number };
export type Mover = { name: string; from: number; dir: 1 | -1; text?: string; line: number };
export type MotionState = {
  line: number; length: number;
  stops: Stop[]; movers: Mover[];
  distances: { a: string; b: string; text: string; line: number }[];
};
export const motionState = (line: number): MotionState => ({ line, length: 10, stops: [], movers: [], distances: [] });

const SOLID: LineStyle = { dashed: false, thick: false };
const THICK: LineStyle = { dashed: false, thick: true };
const DASHED: LineStyle = { dashed: true, thick: false };
const ARROW: LineStyle = { dashed: false, thick: false, arrow: true };

const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)];

/** Mũi tên kích thước hai đầu từ p đến q (cùng tung độ hoặc cùng hoành độ), chữ ghi ở giữa theo hướng dir. */
function dimension(scene: Scene, p: Vec, q: Vec, text: string, dir: string): void {
  const mid = v((p.x + q.x) / 2, (p.y + q.y) / 2);
  scene.prims.push({ k: "poly", pts: [mid, p], closed: false, style: ARROW });
  scene.prims.push({ k: "poly", pts: [mid, q], closed: false, style: ARROW });
  scene.texts.push({ k: "fixed", p: mid, text, dir, italic: false });
}

/** Cỡ chữ đổi ra đơn vị của sơ đồ, ước theo bề rộng in. */
const fontUnits = (scene: Scene, spanUnits: number): number =>
  (scene.settings.fontPt * spanUnits) / ((scene.settings.widthCm / 2.54) * 72);

export function buildTape(t: TapeState, scene: Scene, err: Err): void {
  if (t.rows.length === 0) err(t.line, 'sơ đồ đoạn thẳng chưa có hàng nào: thêm dòng row "Tên:" số_phần');
  const u = t.unit;
  // đổi cm ra đơn vị sơ đồ: phần hình chiếm khoảng 70% bề rộng in, còn lại cho tên hàng và chữ bên phải
  const span = Math.max(...t.rows.map((r) => (r.parts + (r.extra ?? 0)) * u));
  const unitsPerCm = span / (0.7 * scene.settings.widthCm);
  const h = t.height * unitsPerCm, gap = t.gap * unitsPerCm;
  const ends: { y: number; x: number }[] = [];
  let y = 0;
  for (const r of t.rows) {
    const full = r.parts * u;
    const cut = r.less ? full - r.less * u : full;
    for (let i = 0; i < r.parts; i++) {
      const a = i * u, b = Math.min((i + 1) * u, cut);
      if (b - a < 1e-9) break;
      const ring = rect(a, y, b, y + h);
      if (r.fill && r.fill !== "white") scene.fills.push({ rings: [ring], style: r.fill });
      scene.prims.push({ k: "poly", pts: ring, closed: true, style: SOLID });
    }
    let x = cut;
    if (r.less) {
      // phần bớt đi: khung nét đứt nối tiếp hàng, hàng thật dừng trước phần này
      scene.prims.push({ k: "poly", pts: [v(cut, y + h), v(full, y + h), v(full, y), v(cut, y)], closed: false, style: DASHED });
      if (r.lessText) scene.texts.push({ k: "fixed", p: v((cut + full) / 2, y + h), text: r.lessText, dir: "n", italic: false });
    }
    if (r.extra) {
      const ring = rect(x, y, x + r.extra * u, y + h);
      scene.fills.push({ rings: [ring], style: "hatch" });
      scene.prims.push({ k: "poly", pts: ring, closed: true, style: SOLID });
      if (r.extraText) scene.texts.push({ k: "fixed", p: v(x + (r.extra * u) / 2, y + h), text: r.extraText, dir: "n", italic: false });
      x += r.extra * u;
    }
    scene.texts.push({ k: "fixed", p: v(-0.12 * u, y + h / 2), text: r.name, dir: "w", italic: false });
    if (r.right) scene.texts.push({ k: "fixed", p: v(Math.max(x, full) + 0.12 * u, y + h / 2), text: r.right, dir: "e", italic: false });
    ends.push({ y, x });
    y -= h + gap;
  }
  const xMax = Math.max(...ends.map((e) => e.x));
  if (t.total) {
    if (t.rows.some((r) => r.right)) err(t.line, '"total" (ngoặc tổng bên phải) không dùng chung với "right" ở từng hàng');
    const xb = xMax + 0.35 * u, w = 0.22 * u;
    const y0 = ends[ends.length - 1].y, y1 = ends[0].y + h;
    scene.prims.push({ k: "poly", pts: [v(xb, y0), v(xb + w, y0), v(xb + w, y1), v(xb, y1)], closed: false, style: SOLID });
    scene.texts.push({ k: "fixed", p: v(xb + w, (y0 + y1) / 2), text: t.total, dir: "e", italic: false });
  }
  if (t.diff) {
    if (t.rows.length < 2) err(t.diffLine ?? t.line, '"diff" cần ít nhất hai hàng');
    const xMin = Math.min(...ends.map((e) => e.x));
    if (xMax - xMin < 1e-9) err(t.diffLine ?? t.line, '"diff": các hàng dài bằng nhau nên không có phần hơn');
    const yy = ends[ends.length - 1].y - 0.7 * h;
    for (const xm of [xMin, xMax]) {
      const top = Math.max(...ends.filter((e) => Math.abs(e.x - xm) < 1e-9).map((e) => e.y));
      scene.prims.push({ k: "poly", pts: [v(xm, top), v(xm, yy)], closed: false, style: DASHED });
    }
    dimension(scene, v(xMin, yy), v(xMax, yy), t.diff, "s");
  }
}

export function buildMotion(m: MotionState, scene: Scene, err: Err): void {
  if (m.stops.length < 2) err(m.line, 'sơ đồ chuyển động cần ít nhất hai mốc: thêm dòng "stop A 0" và "stop B 1"');
  const L = m.length;
  const X = (t: number): number => t * L;
  const fu = fontUnits(scene, L * 1.15);
  const tick = 0.9 * fu;
  // quãng đường
  const xs = m.stops.map((s) => s.at);
  const x0 = Math.min(0, ...xs), x1 = Math.max(1, ...xs);
  scene.prims.push({ k: "poly", pts: [v(X(x0), 0), v(X(x1), 0)], closed: false, style: THICK });
  const isEnd = (s: Stop): boolean => Math.abs(s.at - x0) < 1e-9 || Math.abs(s.at - x1) < 1e-9;
  for (const s of m.stops) {
    scene.prims.push({ k: "poly", pts: [v(X(s.at), -tick / 2), v(X(s.at), tick / 2)], closed: false, style: THICK });
    // tên mốc: hai đầu đặt sang hai bên để đường gióng phía dưới không đè lên tên
    const dir = isEnd(s) ? (Math.abs(s.at - x0) < 1e-9 ? "w" : "e") : "s";
    scene.texts.push({ k: "fixed", p: v(X(s.at), isEnd(s) ? 0 : -tick / 2), text: s.name, dir, italic: true });
  }
  // người, xe: mũi tên phía trên quãng đường, mỗi xe một tầng
  m.movers.forEach((mv, i) => {
    const y = (1.6 + 2.3 * i) * fu;
    const a = X(mv.from), b = a + mv.dir * 0.2 * L;
    scene.prims.push({ k: "poly", pts: [v(a, y), v(b, y)], closed: false, style: { ...ARROW, thick: true } });
    if (m.stops.every((s) => Math.abs(s.at - mv.from) > 0.02)) {
      scene.prims.push({ k: "poly", pts: [v(a, 0), v(a, y)], closed: false, style: DASHED });
    }
    const text = mv.text ? `${mv.name}: ${mv.text}` : mv.name;
    scene.texts.push({ k: "fixed", p: v((a + b) / 2, y + 0.3 * fu), text, dir: "n", italic: false });
  });
  // quãng đường giữa hai mốc: mũi tên kích thước phía dưới, mỗi đoạn một tầng
  const byName = new Map(m.stops.map((s) => [s.name, s]));
  m.distances.forEach((d, i) => {
    const p = byName.get(d.a), q = byName.get(d.b);
    if (!p) err(d.line, `chưa có mốc "${d.a}"`);
    if (!q) err(d.line, `chưa có mốc "${d.b}"`);
    const y = -(2.6 + 2.3 * i) * fu;
    for (const s of [p!, q!]) {
      const top = isEnd(s) ? -tick / 2 : -tick / 2 - 1.7 * fu;
      scene.prims.push({ k: "poly", pts: [v(X(s.at), top), v(X(s.at), y - 0.3 * fu)], closed: false, style: DASHED });
    }
    dimension(scene, v(X(p!.at), y), v(X(q!.at), y), d.text, "s");
  });
}
