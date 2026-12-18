// Biểu đồ thống kê đơn sắc kiểu sách giáo khoa: cột (cột kép), đoạn thẳng, hình quạt tròn, tần số ghép nhóm.
// Biểu đồ được dựng thành nét, vùng tô và chữ của cùng một "cảnh" (Scene) như hình học.

import { type Vec, v, add, fromAngle, sampleArc } from "./geom.ts";
import type { Scene, FillStyle, LineStyle } from "./engine.ts";

export type ChartKind = "bar" | "line" | "pie" | "histogram";
export type ChartSeries = { name?: string; values: number[]; style?: FillStyle; line: number };
export type ChartState = {
  kind: ChartKind;
  line: number;
  values: boolean;
  guides: boolean;
  polygon: boolean;
  percent: boolean;
  width: number;
  height: number;
  categories?: string[];
  categoriesLine?: number;
  classes?: number[];
  classesLine?: number;
  series: ChartSeries[];
  xlabel?: string;
  ylabel?: string;
  ymax?: number;
  ystep?: number;
  grid: boolean;
  yaxisLine?: number;
  /** Chỉ dùng mẫu tô in đen trắng an toàn (không tô xám đặc). */
  bw: boolean;
};

export const chartState = (kind: ChartKind, line: number): ChartState => ({
  kind, line, values: false, guides: false, polygon: false, percent: kind === "pie",
  width: 10, height: 6, series: [], grid: false, bw: false,
});

type Err = (line: number, msg: string) => never;

/** Số viết kiểu Việt Nam: dấu phẩy thập phân, dấu trừ dài. */
export function vn(x: number, digits = 3): string {
  const k = 10 ** digits;
  const r = Math.round(x * k) / k;
  return (Object.is(r, -0) ? 0 : r).toString().replace(".", ",").replace("-", "−");
}

/** Bước chia "đẹp" (1, 2, 2,5, 5 nhân luỹ thừa của 10) cho khoảng 4 đến 6 vạch. */
export function niceStep(max: number): number {
  const raw = max / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * mag >= raw - 1e-12) return m * mag;
  return 10 * mag;
}

const SOLID: LineStyle = { dashed: false, thick: false };
const DASHED: LineStyle = { dashed: true, thick: false };
const ARROW: LineStyle = { dashed: false, thick: false, arrow: true };
const BAR_FILLS: FillStyle[] = ["gray", "hatch", "white", "dots"];
const PIE_FILLS: FillStyle[] = ["white", "light", "hatch", "gray", "dots", "rhatch", "cross", "vlines", "dark", "hlines"];
/** Bản đen trắng (lệnh `chart ... bw`): không tô xám đặc, không lưới chéo dày. */
const BAR_FILLS_BW: FillStyle[] = ["hatch", "white", "dots", "rhatch", "vlines", "hlines"];
const PIE_FILLS_BW: FillStyle[] = ["white", "hatch", "dots", "rhatch", "vlines", "hlines"];
/** Kiểu tô mà chữ đen đặt lên vẫn đọc rõ. */
const PLAIN = new Set<FillStyle>(["white", "light", "gray"]);

export function buildChart(ch: ChartState, scene: Scene, err: Err): void {
  if (ch.series.length === 0) err(ch.line, 'biểu đồ chưa có số liệu: thêm dòng "series ..."');
  for (const s of ch.series) for (const x of s.values) if (!(x >= 0)) err(s.line, "số liệu của biểu đồ không được âm");
  if (ch.kind === "pie") return pie(ch, scene, err);

  const W = ch.width, H = ch.height;
  let n: number;
  if (ch.kind === "histogram") {
    const cl = ch.classes;
    if (!cl) err(ch.line, 'biểu đồ ghép nhóm cần dòng "classes a0 a1 a2 ..." (các đầu mút của nhóm)');
    if (ch.series.length !== 1) err(ch.series[1].line, "biểu đồ ghép nhóm chỉ có một dãy số liệu");
    n = cl!.length - 1;
    if (ch.series[0].values.length !== n) err(ch.series[0].line, `có ${n} nhóm nên cần đúng ${n} số liệu`);
  } else {
    const cat = ch.categories;
    if (!cat) err(ch.line, 'biểu đồ cần dòng "categories ..." (tên các cột)');
    n = cat!.length;
    for (const s of ch.series) if (s.values.length !== n) err(s.line, `có ${n} tên trong "categories" nên mỗi dãy cần đúng ${n} số liệu`);
    if (ch.series.length > 4) err(ch.series[4].line, "biểu đồ có nhiều nhất 4 dãy số liệu");
  }

  // ----- trục tung -----
  const dataMax = Math.max(...ch.series.flatMap((s) => s.values));
  let step = ch.ystep ?? 0, top = ch.ymax ?? 0;
  if (ch.ymax !== undefined && ch.ymax < dataMax) err(ch.yaxisLine ?? ch.line, `giá trị lớn nhất trên trục (${vn(ch.ymax)}) nhỏ hơn số liệu lớn nhất (${vn(dataMax)})`);
  if (!step) step = niceStep(top || Math.max(dataMax, 1e-9));
  if (!top) top = Math.max(step, Math.ceil(dataMax / step - 1e-9) * step);
  const Y = (y: number): number => (y / top) * H;
  const ext = 0.6;

  // ----- trục hoành -----
  let X: (i: number) => number; // vị trí tâm cột i (bar, line) hoặc đầu mút thứ i (histogram)
  let axisPts: Vec[] = [v(0, 0), v(W + ext, 0)];
  if (ch.kind === "histogram") {
    const cl = ch.classes!;
    const c0 = cl[0], c1 = cl[cl.length - 1];
    const gap = c0 !== 0 ? 0.9 : 0;
    X = (i) => gap + ((cl[i] - c0) / (c1 - c0)) * (W - gap);
    // trục bị cắt (dấu răng cưa) khi nhóm đầu không bắt đầu từ 0
    if (gap) axisPts = [v(0, 0), v(0.25, 0), v(0.35, 0.16), v(0.5, -0.16), v(0.6, 0), v(W + ext, 0)];
  } else {
    const slot = W / n;
    X = (i) => slot * (i + 0.5);
  }
  scene.prims.push({ k: "poly", pts: axisPts, closed: false, style: ARROW });
  scene.prims.push({ k: "poly", pts: [v(0, 0), v(0, H + ext)], closed: false, style: ARROW });
  const tk = 0.1;
  for (let j = 0; j * step <= top + 1e-9; j++) {
    const y = Y(j * step);
    if (j > 0) scene.marks.push({ k: "path", pts: [v(-tk, y), v(tk, y)] });
    if (ch.grid && j > 0) scene.prims.push({ k: "poly", pts: [v(0, y), v(W, y)], closed: false, style: DASHED });
    scene.texts.push({ k: "fixed", p: v(0, y), text: vn(j * step), dir: "w", italic: false });
  }
  if (ch.ylabel) scene.texts.push({ k: "fixed", p: v(0, H + ext), text: ch.ylabel, dir: "n", italic: false });
  if (ch.xlabel) scene.texts.push({ k: "fixed", p: v(W + ext, 0), text: ch.xlabel, dir: "se", italic: false });

  const guide = (p: Vec, down: boolean): void => {
    if (!ch.guides) return;
    if (p.x > 1e-9 && p.y > 1e-9) scene.prims.push({ k: "poly", pts: [v(0, p.y), p], closed: false, style: DASHED });
    if (down && p.y > 1e-9) scene.prims.push({ k: "poly", pts: [p, v(p.x, 0)], closed: false, style: DASHED });
  };
  const valueText = (p: Vec, x: number, dir = "n"): void => {
    if (ch.values) scene.texts.push({ k: "fixed", p, text: vn(x), dir, italic: false });
  };

  if (ch.kind === "bar") {
    const k = ch.series.length;
    const slot = W / n;
    const groupW = (k === 1 ? 0.55 : 0.8) * slot;
    const bw = groupW / k;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < k; j++) {
        const s = ch.series[j];
        const x0 = X(i) - groupW / 2 + j * bw, h = Y(s.values[i]);
        const ring = [v(x0, 0), v(x0 + bw, 0), v(x0 + bw, h), v(x0, h)];
        if (h > 1e-9) {
          scene.fills.push({ rings: [ring], style: s.style ?? (ch.bw ? BAR_FILLS_BW : BAR_FILLS)[j] });
          scene.prims.push({ k: "poly", pts: ring, closed: true, style: SOLID });
        }
        guide(v(x0, h), false);
        valueText(v(x0 + bw / 2, h), s.values[i]);
      }
      scene.texts.push({ k: "fixed", p: v(X(i), 0), text: ch.categories![i], dir: "s", italic: false });
    }
    if (k > 1) legend(scene, ch.series.map((s, j) => ({ name: s.name ?? `Dãy ${j + 1}`, fill: s.style ?? (ch.bw ? BAR_FILLS_BW : BAR_FILLS)[j] })), v(W + 1, H));
  } else if (ch.kind === "line") {
    const lineStyles: LineStyle[] = [SOLID, DASHED, { dashed: false, thick: true }, { dashed: true, thick: true }];
    ch.series.forEach((s, j) => {
      const pts = s.values.map((x, i) => v(X(i), Y(x)));
      scene.prims.push({ k: "poly", pts, closed: false, style: lineStyles[j] });
      pts.forEach((p, i) => {
        scene.points.push({ name: `_chart${j}_${i}`, p, line: s.line, label: false, dot: true });
        if (ch.guides && p.y > 1e-9) scene.prims.push({ k: "poly", pts: [p, v(p.x, 0)], closed: false, style: DASHED });
        valueText(p, s.values[i], pathLabelDir(pts, i));
      });
    });
    for (let i = 0; i < n; i++) scene.texts.push({ k: "fixed", p: v(X(i), 0), text: ch.categories![i], dir: "s", italic: false });
    if (ch.series.length > 1) legend(scene, ch.series.map((s, j) => ({ name: s.name ?? `Dãy ${j + 1}`, line: lineStyles[j] })), v(W + 1, H));
  } else {
    const s = ch.series[0], cl = ch.classes!;
    const tops: Vec[] = [];
    for (let i = 0; i < n; i++) {
      const x0 = X(i), x1 = X(i + 1), h = Y(s.values[i]);
      const ring = [v(x0, 0), v(x1, 0), v(x1, h), v(x0, h)];
      if (h > 1e-9) {
        scene.fills.push({ rings: [ring], style: s.style ?? (ch.bw ? "hatch" : "gray") });
        scene.prims.push({ k: "poly", pts: ring, closed: true, style: SOLID });
      }
      guide(v(x0, h), false);
      tops.push(v((x0 + x1) / 2, h));
    }
    tops.forEach((p, i) => valueText(p, s.values[i], ch.polygon ? pathLabelDir(tops, i) : "n"));
    for (let i = 0; i <= n; i++) {
      scene.marks.push({ k: "path", pts: [v(X(i), -tk), v(X(i), tk)] });
      scene.texts.push({ k: "fixed", p: v(X(i), 0), text: vn(cl[i]), dir: "s", italic: false });
    }
    if (ch.polygon) {
      scene.prims.push({ k: "poly", pts: tops, closed: false, style: { dashed: false, thick: true } });
      tops.forEach((p, i) => scene.points.push({ name: `_chart_m${i}`, p, line: s.line, label: false, dot: true }));
    }
  }
}

function pie(ch: ChartState, scene: Scene, err: Err): void {
  if (ch.series.length !== 1) err(ch.series[1].line, "biểu đồ hình quạt tròn chỉ có một dãy số liệu");
  const s = ch.series[0];
  const cat = ch.categories;
  if (!cat) err(ch.line, 'biểu đồ cần dòng "categories ..." (tên các phần)');
  if (s.values.length !== cat!.length) err(s.line, `có ${cat!.length} tên trong "categories" nên cần đúng ${cat!.length} số liệu`);
  const fills = ch.bw ? PIE_FILLS_BW : PIE_FILLS;
  if (cat!.length > fills.length) err(ch.categoriesLine ?? ch.line, `biểu đồ hình quạt tròn${ch.bw ? " đen trắng" : ""} có nhiều nhất ${fills.length} phần`);
  const sum = s.values.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) err(s.line, "tổng số liệu phải dương");
  const R = ch.height / 2;
  const c = v(0, 0);
  let a = Math.PI / 2; // bắt đầu từ phía trên, đi theo chiều kim đồng hồ
  const styles = s.values.map((_, i) => fills[i]);
  s.values.forEach((x, i) => {
    const span = (2 * Math.PI * x) / sum;
    if (span < 1e-12) return;
    const arc = sampleArc(c, R, a - span, span);
    const ring = span >= 2 * Math.PI - 1e-9 ? arc.slice(0, -1) : [c, ...arc];
    scene.fills.push({ rings: [ring], style: styles[i] });
    scene.prims.push({ k: "poly", pts: ring, closed: true, style: SOLID });
    const mid = a - span / 2;
    const text = ch.percent ? `${vn((100 * x) / sum, 1)}%` : vn(x);
    if (ch.percent || ch.values) {
      if (PLAIN.has(styles[i]) && span > 0.35) scene.texts.push({ k: "center", p: add(c, fromAngle(mid, 0.62 * R)), text });
      else scene.texts.push({ k: "fixed", p: add(c, fromAngle(mid, R)), text, dir: dirName(fromAngle(mid, 1)), italic: false });
    }
    a -= span;
  });
  scene.prims.push({ k: "circle", c, r: R, style: SOLID });
  legend(scene, cat!.map((name, i) => ({ name, fill: styles[i] })), v(R + 1.2, Math.min(R, 0.375 * cat!.length)));
}

type LegendItem = { name: string; fill?: FillStyle; line?: LineStyle };

/** Chú giải xếp dọc: ô mẫu (hoặc đoạn mẫu) và tên, góc trên trái tại p. */
function legend(scene: Scene, items: LegendItem[], p: Vec): void {
  const box = 0.45, gapY = 0.75;
  items.forEach((it, i) => {
    const y = p.y - i * gapY;
    if (it.fill) {
      const ring = [v(p.x, y - box), v(p.x + box * 1.4, y - box), v(p.x + box * 1.4, y), v(p.x, y)];
      scene.fills.push({ rings: [ring], style: it.fill });
      scene.prims.push({ k: "poly", pts: ring, closed: true, style: SOLID });
      scene.texts.push({ k: "fixed", p: v(p.x + box * 1.4, y - box / 2), text: it.name, dir: "e", italic: false });
    } else {
      const ym = y - box / 2;
      scene.prims.push({ k: "poly", pts: [v(p.x, ym), v(p.x + 1, ym)], closed: false, style: it.line ?? SOLID });
      scene.texts.push({ k: "fixed", p: v(p.x + 1, ym), text: it.name, dir: "e", italic: false });
    }
  });
}

/** Hướng đặt số liệu cạnh một đỉnh của đường gấp khúc, tránh hai đoạn đi qua đỉnh. */
function pathLabelDir(pts: Vec[], i: number): string {
  const sgn = (x: number): number => (Math.abs(x) < 1e-9 ? 0 : Math.sign(x));
  let dl = i > 0 ? sgn(pts[i].y - pts[i - 1].y) : NaN;
  let dr = i + 1 < pts.length ? sgn(pts[i + 1].y - pts[i].y) : NaN;
  if (Number.isNaN(dl)) dl = Number.isNaN(dr) ? 0 : dr;
  if (Number.isNaN(dr)) dr = dl;
  if (dl > 0 && dr > 0) return "nw"; // đang đi lên
  if (dl < 0 && dr < 0) return "ne"; // đang đi xuống
  if (dl < 0 && dr > 0 && pts[i].y > 0.8) return "s"; // đáy
  return "n";
}

function dirName(d: Vec): string {
  const names = ["e", "ne", "n", "nw", "w", "sw", "s", "se"];
  const k = Math.round(Math.atan2(d.y, d.x) / (Math.PI / 4));
  return names[((k % 8) + 8) % 8];
}

