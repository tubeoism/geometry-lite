// Bộ xuất SVG: đổi cảnh sang toạ độ màn hình (y hướng xuống), đặt nhãn tránh nét vẽ, xuất SVG đen trắng.

import {
  type Vec, v, add, sub, mul, dot, cross, len, norm, dist, fromAngle, sampleArc, centroid, angleOf,
} from "./geom.ts";
import type { Scene, Prim, LineStyle, TextItem } from "./engine.ts";
import { run } from "./engine.ts";

const PX_PER_CM = 96 / 2.54;
// Không đặt tên phông trong dấu nháy: resvg (xuất PNG) bỏ qua tên có nháy.
const FONT = "Times New Roman, Times, Liberation Serif, Tinos, Nimbus Roman, serif";
const STROKE = 1.3;
const STROKE_THICK = 2.1;
const DASH = "5 3.5";

type Box = { x0: number; y0: number; x1: number; y1: number };

export type RenderResult = { svg: string; widthCm: number; heightCm: number };

export function renderSource(source: string): RenderResult {
  return render(run(source));
}

const f = (x: number): string => {
  const r = Math.round(x * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString();
};
const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Mẫu tô đen trắng (ô 6×6 px). */
const PATTERNS: Partial<Record<string, string>> = {
  hatch: `<path d="M-1,1L1,-1M0,6L6,0M5,7L7,5" stroke="#000" stroke-width="0.7"/>`,
  rhatch: `<path d="M-1,5L1,7M0,0L6,6M5,-1L7,1" stroke="#000" stroke-width="0.7"/>`,
  cross: `<path d="M-1,1L1,-1M0,6L6,0M5,7L7,5M-1,5L1,7M0,0L6,6M5,-1L7,1" stroke="#000" stroke-width="0.6"/>`,
  vlines: `<path d="M3,0V6" stroke="#000" stroke-width="0.7"/>`,
  hlines: `<path d="M0,3H6" stroke="#000" stroke-width="0.7"/>`,
  dots: `<rect width="6" height="6" fill="#fff"/><circle cx="1.5" cy="1.5" r="0.85" fill="#000"/><circle cx="4.5" cy="4.5" r="0.85" fill="#000"/>`,
};

export function render(scene: Scene): RenderResult {
  const fontPx = (scene.settings.fontPt * 96) / 72;

  // 1) Khung bao của phần hình học (đơn vị toán học)
  const geo: Vec[] = [];
  for (const pr of scene.prims) {
    if (pr.k === "poly") geo.push(...pr.pts);
    else if (pr.k === "circle") geo.push(v(pr.c.x - pr.r, pr.c.y - pr.r), v(pr.c.x + pr.r, pr.c.y + pr.r));
    else if (pr.k === "arc") geo.push(...sampleArc(pr.c, pr.r, pr.a0, pr.span));
    else if (pr.k === "grid") geo.push(pr.origin, add(pr.origin, v(pr.w * pr.step, pr.h * pr.step)));
    else geo.push(pr.p);
  }
  for (const fl of scene.fills) for (const r of fl.rings) geo.push(...r);
  for (const p of scene.points) geo.push(p.p);
  if (geo.length === 0) throw new Error("Hình trống: chưa có đối tượng nào để vẽ");
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of geo) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const gw = Math.max(maxX - minX, 1e-6), gh = Math.max(maxY - minY, 1e-6);

  // 2) Tỉ lệ: phần hình chiếm bề rộng đặt trước, trừ lề cho nhãn
  const pad = 2 * fontPx;
  const target = scene.settings.widthCm * PX_PER_CM - 2 * pad;
  let s0 = target / gw;
  const sMax = (target * 1.3) / gh; // hình quá cao thì thu lại
  if (s0 > sMax) s0 = sMax;

  // Độ rộng ra phải đúng `width`: nhãn làm khung nhìn rộng thêm, nên dò lại tỉ lệ vài lần
  // rồi bù phần lẻ bằng lề trắng hai bên (hình quá cao thì lề trắng rộng hơn).
  const want = scene.settings.widthCm * PX_PER_CM;
  let r = build(s0);
  for (let i = 0; i < 8; i++) {
    const W = r.vb.x1 - r.vb.x0;
    if (Math.abs(W - want) < 0.3) break;
    const geoW = gw * s0;
    let ns = s0 * Math.max(0.2, (geoW + (want - W)) / geoW);
    if (ns > sMax) ns = sMax;
    if (Math.abs(ns - s0) < 1e-9) break;
    s0 = ns;
    r = build(s0);
  }
  let vb = r.vb;
  const W0 = vb.x1 - vb.x0;
  if (W0 < want) vb = { ...vb, x0: vb.x0 - (want - W0) / 2, x1: vb.x1 + (want - W0) / 2 };
  const W = vb.x1 - vb.x0, H = vb.y1 - vb.y0;
  const widthCm = W / PX_PER_CM, heightCm = H / PX_PER_CM;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${f(widthCm)}cm" height="${f(heightCm)}cm" ` +
    `viewBox="${f(vb.x0)} ${f(vb.y0)} ${f(W)} ${f(H)}">\n` + r.content + `\n</svg>\n`;
  return { svg, widthCm, heightCm };

  function build(s: number): { vb: Box; content: string } {
  const S = (p: Vec): Vec => v((p.x - minX) * s, (maxY - p.y) * s);
  const geoBox: Box = { x0: 0, y0: 0, x1: gw * s, y1: gh * s };
  const clipBox: Box = expand(geoBox, 0.08 * Math.hypot(geoBox.x1, geoBox.y1) + 0.5 * fontPx);

  // 3) Nét vẽ (toạ độ màn hình) + mẫu điểm để tránh nhãn
  const body: string[] = [];
  const samples: Vec[] = [];
  const addSamples = (pts: Vec[], closed = false): void => {
    const seq = closed ? [...pts, pts[0]] : pts;
    for (let i = 0; i + 1 < seq.length; i++) {
      const a = seq[i], b = seq[i + 1];
      const n = Math.max(1, Math.ceil(dist(a, b) / 2));
      for (let k = 0; k <= n; k++) samples.push(add(a, mul(sub(b, a), k / n)));
    }
  };
  const strokeAttr = (st: LineStyle): string =>
    `stroke="#000" stroke-width="${st.thick ? STROKE_THICK : STROKE}"${st.dashed ? ` stroke-dasharray="${DASH}"` : ""}` +
    ` fill="none" stroke-linejoin="round" stroke-linecap="round"`;

  // 3a) Vùng tô (vẽ trước để nét đè lên)
  const defs: string[] = [];
  const fillParts: string[] = [];
  for (const fl of scene.fills) {
    const d = fl.rings.map((r) => "M" + r.map((p) => { const q = S(p); return `${f(q.x)},${f(q.y)}`; }).join("L") + "Z").join("");
    let fill = "#d9d9d9";
    if (fl.style === "light") fill = "#eeeeee";
    if (fl.style === "dark") fill = "#a6a6a6";
    if (fl.style === "white") fill = "#ffffff";
    const pat = PATTERNS[fl.style];
    if (pat) {
      if (!defs.some((d) => d.includes(`id="${fl.style}"`))) {
        defs.push(`<pattern id="${fl.style}" width="6" height="6" patternUnits="userSpaceOnUse">${pat}</pattern>`);
      }
      fill = `url(#${fl.style})`;
    }
    fillParts.push(`<path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="none"/>`);
  }

  for (const pr of scene.prims) body.push(drawPrim(pr));
  function drawPrim(pr: Prim): string {
    switch (pr.k) {
      case "grid": {
        const parts: string[] = [];
        for (let i = 0; i <= pr.w; i++) {
          const a = S(add(pr.origin, v(i * pr.step, 0))), b = S(add(pr.origin, v(i * pr.step, pr.h * pr.step)));
          parts.push(`M${f(a.x)},${f(a.y)}V${f(b.y)}`);
        }
        for (let j = 0; j <= pr.h; j++) {
          const a = S(add(pr.origin, v(0, j * pr.step))), b = S(add(pr.origin, v(pr.w * pr.step, j * pr.step)));
          parts.push(`M${f(a.x)},${f(a.y)}H${f(b.x)}`);
        }
        return `<path d="${parts.join("")}" stroke="#9a9a9a" stroke-width="0.6" fill="none"/>`;
      }
      case "poly": {
        const q = pr.pts.map(S);
        addSamples(q, pr.closed);
        const d = "M" + q.map((p) => `${f(p.x)},${f(p.y)}`).join("L") + (pr.closed ? "Z" : "");
        let head = "";
        if (pr.style.arrow && q.length >= 2) {
          // mũi tên ở điểm cuối
          const tip = q[q.length - 1], dir = norm(sub(tip, q[q.length - 2]));
          const L = 0.6 * fontPx, W = 0.22 * fontPx, nn = v(-dir.y, dir.x);
          const back = sub(tip, mul(dir, L));
          const p1 = add(back, mul(nn, W)), p2 = sub(back, mul(nn, W));
          head = `<path d="M${f(tip.x)},${f(tip.y)}L${f(p1.x)},${f(p1.y)}L${f(p2.x)},${f(p2.y)}Z" fill="#000" stroke="none"/>`;
          const short = [...q.slice(0, -1), sub(tip, mul(dir, L * 0.8))];
          const d2 = "M" + short.map((p) => `${f(p.x)},${f(p.y)}`).join("L");
          return `<path d="${d2}" ${strokeAttr(pr.style)}/>` + head;
        }
        return `<path d="${d}" ${strokeAttr(pr.style)}/>`;
      }
      case "circle": {
        const c = S(pr.c);
        addSamples(sampleArc(pr.c, pr.r, 0, 2 * Math.PI).map(S));
        return `<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${f(pr.r * s)}" ${strokeAttr(pr.style)}/>`;
      }
      case "arc": {
        addSamples(sampleArc(pr.c, pr.r, pr.a0, pr.span).map(S));
        if (pr.span > 2 * Math.PI - 1e-6) {
          const c = S(pr.c);
          return `<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${f(pr.r * s)}" ${strokeAttr(pr.style)}/>`;
        }
        const a = S(add(pr.c, fromAngle(pr.a0, pr.r)));
        const b = S(add(pr.c, fromAngle(pr.a0 + pr.span, pr.r)));
        const R = f(pr.r * s);
        // Ngược chiều kim đồng hồ trong toạ độ toán học = sweep-flag 0 trong SVG
        return `<path d="M${f(a.x)},${f(a.y)}A${R},${R} 0 ${pr.span > Math.PI ? 1 : 0} 0 ${f(b.x)},${f(b.y)}" ${strokeAttr(pr.style)}/>`;
      }
      case "line": case "ray": {
        const p = S(pr.p);
        const d = norm(v(pr.d.x, -pr.d.y));
        const seg = clipLine(p, d, clipBox, pr.k === "ray" ? 0 : -Infinity);
        if (!seg) return "";
        addSamples(seg);
        return `<path d="M${f(seg[0].x)},${f(seg[0].y)}L${f(seg[1].x)},${f(seg[1].y)}" ${strokeAttr(pr.style)}/>`;
      }
    }
  }

  // 4) Ký hiệu
  const marks: string[] = [];
  // Điểm mẫu trên ký hiệu (gạch, góc vuông, cung) để nhãn độ dài không đè lên ký hiệu
  const markPts: Vec[] = [];
  const m = 0.55 * fontPx;
  for (const mk of scene.marks) {
    if (mk.k === "right") {
      const b = S(mk.b), u = norm(sub(S(mk.a), b)), w = norm(sub(S(mk.c), b));
      const p1 = add(b, mul(u, m)), p2 = add(p1, mul(w, m)), p3 = add(b, mul(w, m));
      marks.push(`<path d="M${f(p1.x)},${f(p1.y)}L${f(p2.x)},${f(p2.y)}L${f(p3.x)},${f(p3.y)}" stroke="#000" stroke-width="1" fill="none"/>`);
      markPts.push(p1, p2, p3, mul(add(p1, p2), 0.5), mul(add(p2, p3), 0.5));
    } else if (mk.k === "ticks") {
      const a = S(mk.a), b = S(mk.b), mid = mul(add(a, b), 0.5);
      const t = norm(sub(b, a)), nn = v(-t.y, t.x);
      const half = 0.3 * fontPx;
      const parts: string[] = [];
      for (let k = 0; k < mk.n; k++) {
        const c = add(mid, mul(t, (k - (mk.n - 1) / 2) * 3.2));
        const p = add(c, mul(nn, half)), q = sub(c, mul(nn, half));
        parts.push(`M${f(p.x)},${f(p.y)}L${f(q.x)},${f(q.y)}`);
        markPts.push(p, q, c);
      }
      marks.push(`<path d="${parts.join("")}" stroke="#000" stroke-width="1.1" fill="none"/>`);
    } else if (mk.k === "path") {
      const q = mk.pts.map(S);
      marks.push(`<path d="M${q.map((p) => `${f(p.x)},${f(p.y)}`).join("L")}" stroke="#000" stroke-width="1" fill="none"/>`);
    } else {
      const b = S(mk.b), u = norm(sub(S(mk.a), b)), w = norm(sub(S(mk.c), b));
      const sweep = cross(u, w) > 0 ? 1 : 0;
      // Hai góc kề nhau (chung đỉnh, chung một cạnh) được đánh dấu: chừa khe nhỏ ở cạnh chung để hai cung không liền nhau
      const shared = (dir: Vec): boolean => scene.marks.some((o) => o !== mk && o.k === "angle" && dist(S(o.b), b) < 0.5 &&
        [norm(sub(S(o.a), b)), norm(sub(S(o.c), b))].some((e) => dot(e, dir) > 1 - 1e-6));
      const turn = (from: Vec, to: Vec, g: number): Vec => {
        const t = sub(to, mul(from, dot(from, to)));
        if (len(t) < 1e-9) return from;
        return add(mul(from, Math.cos(g)), mul(norm(t), Math.sin(g)));
      };
      const gu = shared(u), gw = shared(w);
      const parts: string[] = [];
      for (let k = 0; k < mk.n; k++) {
        const r = 0.95 * fontPx + k * 3;
        const g = 2.5 / r;
        const p = add(b, mul(gu ? turn(u, w, g) : u, r)), q = add(b, mul(gw ? turn(w, u, g) : w, r));
        parts.push(`M${f(p.x)},${f(p.y)}A${f(r)},${f(r)} 0 0 ${sweep} ${f(q.x)},${f(q.y)}`);
        for (let j = 0; j <= 4; j++) {
          const dv = add(mul(u, 1 - j / 4), mul(w, j / 4));
          if (len(dv) > 1e-6) markPts.push(add(b, mul(norm(dv), r)));
        }
      }
      marks.push(`<path d="${parts.join("")}" stroke="#000" stroke-width="1" fill="none"/>`);
    }
  }

  // 5) Nhãn
  const boxes: Box[] = [];
  const texts: string[] = [];
  const sceneC = centroid(scene.points.length ? scene.points.map((p) => S(p.p)) : [v(geoBox.x1 / 2, geoBox.y1 / 2)]);
  // Nhãn nằm trên vùng tô (gạch sọc, chấm...) được lót nền trắng để đọc rõ khi in
  const tinted = scene.fills.filter((fl) => fl.style !== "white").map((fl) => fl.rings.map((rg) => rg.map(S)));
  const inTint = (q: Vec): boolean => tinted.some((rings) => rings.filter((rg) => inRing(q, rg)).length % 2 === 1);
  const knock: string[] = [];
  const placeText = (center: Vec, text: string, italic: boolean): void => {
    const { w, h } = textSize(text, fontPx, italic);
    boxes.push({ x0: center.x - w / 2, y0: center.y - h / 2, x1: center.x + w / 2, y1: center.y + h / 2 });
    const kx = w / 2 + 0.18 * fontPx, ky = h / 2 + 0.14 * fontPx;
    if ([v(0, 0), v(-kx, -ky), v(kx, -ky), v(kx, ky), v(-kx, ky)].some((o) => inTint(add(center, o)))) {
      knock.push(`<rect x="${f(center.x - kx)}" y="${f(center.y - ky)}" width="${f(2 * kx)}" height="${f(2 * ky)}" fill="#fff" stroke="none"/>`);
    }
    // Tên điểm kiểu F1, A2' viết chỉ số dưới: F₁, A₂'
    const m = italic ? /^([A-Za-z]+)(\d+)('*)$/.exec(text) : null;
    const body = m
      ? `${esc(m[1])}<tspan font-size="${f(0.7 * fontPx)}" dy="${f(0.25 * fontPx)}">${m[2]}</tspan>` +
        (m[3] ? `<tspan dy="${f(-0.25 * fontPx)}">${m[3]}</tspan>` : "")
      : esc(text);
    texts.push(
      `<text x="${f(center.x)}" y="${f(center.y + 0.34 * fontPx)}" font-family="${FONT}" font-size="${f(fontPx)}"` +
      `${italic ? ' font-style="italic"' : ""} text-anchor="middle" fill="#000">${body}</text>`,
    );
  };
  const hits = (b: Box): number => {
    let n = 0;
    for (const p of samples) if (p.x > b.x0 - 1 && p.x < b.x1 + 1 && p.y > b.y0 - 1 && p.y < b.y1 + 1) n++;
    const mg = 0.2 * fontPx;
    for (const p of markPts) if (p.x > b.x0 - mg && p.x < b.x1 + mg && p.y > b.y0 - mg && p.y < b.y1 + mg) n += 3;
    for (const o of boxes) if (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) n += 50;
    return n;
  };
  const boxAt = (anchor: Vec, dir: Vec, w: number, h: number, gap: number): { c: Vec; b: Box } => {
    const ext = Math.abs(dir.x) * w / 2 + Math.abs(dir.y) * h / 2;
    const c = add(anchor, mul(dir, gap + ext));
    return { c, b: { x0: c.x - w / 2, y0: c.y - h / 2, x1: c.x + w / 2, y1: c.y + h / 2 } };
  };

  // Chừa chỗ quanh các điểm có tên để nhãn độ dài không đè lên tên điểm
  const ptBoxes: Box[] = scene.points.filter((p) => p.label).map((p) => {
    const q = S(p.p), r = 1.1 * fontPx;
    return { x0: q.x - r, y0: q.y - r, x1: q.x + r, y1: q.y + r };
  });
  const reserved = (b: Box): number =>
    ptBoxes.filter((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0).length;

  // 5a) Nhãn độ dài trên cạnh
  for (const t of scene.texts.filter((x): x is Extract<TextItem, { k: "seg" }> => x.k === "seg")) {
    const a = S(t.a), b = S(t.b), mid = mul(add(a, b), 0.5);
    const dir = norm(sub(b, a));
    let n = v(-dir.y, dir.x);
    const ref = t.poly ? centroid(t.poly.map(S)) : sceneC;
    if (dot(n, sub(mid, ref)) < 0) n = mul(n, -1);
    const { w, h } = textSize(t.text, fontPx, false);
    // Thử giữa cạnh trước, rồi lệch dần về hai đầu; ưu tiên phía ngoài hình.
    let pick = boxAt(mid, n, w, h, 0.3 * fontPx), best = Infinity;
    for (const tt of [0.5, 0.35, 0.65, 0.25, 0.75]) {
      const at = add(a, mul(sub(b, a), tt));
      for (const [side, cost] of [[n, 0], [mul(n, -1), 3]] as [Vec, number][]) {
        const cand = boxAt(at, side, w, h, 0.3 * fontPx);
        const score = hits(cand.b) + reserved(cand.b) * 20 + cost + Math.abs(tt - 0.5) * 4;
        if (score < best) { best = score; pick = cand; }
      }
    }
    // Không chỗ nào sát cạnh mà sạch nét (thường là cạnh ngắn hơn nhãn, kẹp giữa hai nét như bề rộng
    // lối đi giữa hai đường tròn): thử đặt xa hơn theo pháp tuyến, rồi nối dài ra ngoài hai đầu cạnh.
    if (best >= 4) {
      // [điểm neo, hướng, khoảng cách (theo cỡ chữ), điểm phạt]
      const extra: [Vec, Vec, number, number][] = [
        [mid, n, 0.8, 4], [mid, mul(n, -1), 0.8, 6], [mid, n, 1.4, 5], [mid, mul(n, -1), 1.4, 7],
        [b, dir, 0.3, 3], [a, mul(dir, -1), 0.3, 4],
      ];
      for (const [at, side, gap, cost] of extra) {
        const cand = boxAt(at, side, w, h, gap * fontPx);
        const score = hits(cand.b) + reserved(cand.b) * 20 + cost;
        if (score < best) { best = score; pick = cand; }
      }
    }
    placeText(pick.c, t.text, false);
  }
  // 5b) Nhãn chữ gắn với điểm
  for (const t of scene.texts.filter((x): x is Extract<TextItem, { k: "pt" }> => x.k === "pt")) {
    const p = S(t.p);
    const { w, h } = textSize(t.text, fontPx, false);
    const best = bestDir(p, w, h);
    placeText(boxAt(p, best, w, h, 0.3 * fontPx).c, t.text, false);
  }
  // 5c) Tên điểm
  const dirVec: Record<string, Vec> = {
    n: v(0, -1), ne: norm(v(1, -1)), e: v(1, 0), se: norm(v(1, 1)),
    s: v(0, 1), sw: norm(v(-1, 1)), w: v(-1, 0), nw: norm(v(-1, -1)),
  };
  // Nhãn đặt cố định theo hướng (số trên trục, tên trục)
  for (const t of scene.texts.filter((x): x is Extract<TextItem, { k: "fixed" }> => x.k === "fixed")) {
    const p = S(t.p);
    const { w, h } = textSize(t.text, fontPx, t.italic);
    // Gốc O: thử thêm các góc khác nếu góc dưới-trái đè lên số trên trục
    const dirs = t.text === "O" && t.italic ? [t.dir, "sw", "ne", "nw", "se"] : [t.dir];
    // Số âm dưới trục Ox: canh chữ số (không canh dấu trừ) vào vạch chia
    if (!t.italic && t.dir === "s" && t.text.startsWith("−")) p.x -= 0.28 * fontPx;
    let pick = boxAt(p, dirVec[t.dir], w, h, 0.25 * fontPx), best = Infinity;
    for (const d of dirs) {
      const cand = boxAt(p, dirVec[d], w, h, 0.25 * fontPx);
      const sc = dirs.length > 1 ? hits(cand.b) : 0;
      if (sc < best) { best = sc; pick = cand; }
    }
    placeText(pick.c, t.text, t.italic);
  }
  // Nhãn đặt đúng tại một điểm (số đo diện tích, chu vi ở giữa hình)
  for (const t of scene.texts.filter((x): x is Extract<TextItem, { k: "center" }> => x.k === "center")) placeText(S(t.p), t.text, t.italic ?? false);
  // Số đo góc: đặt trên tia phân giác, ngoài cung đánh dấu
  for (const t of scene.texts.filter((x): x is Extract<TextItem, { k: "angle" }> => x.k === "angle")) {
    const b = S(t.b), u = norm(sub(S(t.a), b)), w2 = norm(sub(S(t.c), b));
    let bis = norm(add(u, w2));
    if (len(bis) < 1e-9) bis = v(-u.y, u.x);
    const half = Math.acos(Math.max(-1, Math.min(1, dot(u, w2)))) / 2;
    const { w, h } = textSize(t.text, fontPx, false);
    const rad = 0.5 * Math.hypot(w, h);
    // cung đánh dấu có bán kính khoảng 0.95 cỡ chữ; nhãn nằm ngoài cung và lọt giữa hai cạnh góc
    const d = Math.max(0.95 * fontPx + 0.35 * fontPx + rad, (rad + 1.5) / Math.max(0.15, Math.sin(half)));
    placeText(add(b, mul(bis, d)), t.text, false);
  }
  function bestDir(p: Vec, w: number, h: number): Vec {
    const R = 2.2 * fontPx;
    const inc: number[] = [];
    for (const q of samples) {
      const d = dist(p, q);
      if (d > 1 && d < R) inc.push(angleOf(sub(q, p)));
    }
    const away = norm(sub(p, sceneC));
    let best = v(0, -1), bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI) / 8;
      const dir = v(Math.cos(ang), Math.sin(ang));
      let gap = Math.PI;
      for (const a of inc) {
        let d = Math.abs(ang - a) % (2 * Math.PI);
        if (d > Math.PI) d = 2 * Math.PI - d;
        gap = Math.min(gap, d);
      }
      const { b } = boxAt(p, dir, w, h, 0.22 * fontPx);
      const score = gap + 0.35 * dot(dir, away) - 0.6 * Math.min(hits(b), 5);
      if (score > bestScore + 1e-9) { bestScore = score; best = dir; }
    }
    return best;
  }
  const dots: string[] = [];
  for (const pt of scene.points) {
    const p = S(pt.p);
    if (pt.dot) dots.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="2.2" fill="#000"/>`);
  }
  for (const pt of scene.points) {
    if (!pt.label) continue;
    const p = S(pt.p);
    const { w, h } = textSize(pt.name, fontPx, true);
    const dir = pt.dir ? dirVec[pt.dir] : bestDir(p, w, h);
    placeText(boxAt(p, dir, w, h, 0.22 * fontPx).c, pt.name, true);
  }

  // 6) Khung nhìn = phần hình + nhãn + lề nhỏ
  let vb: Box = { ...geoBox };
  for (const sp of samples) vb = union(vb, { x0: sp.x, y0: sp.y, x1: sp.x, y1: sp.y });
  for (const b of boxes) vb = union(vb, b);
  vb = expand(vb, 4);
  const content =
    (defs.length ? `<defs>${defs.join("")}</defs>\n` : "") +
    [...fillParts, ...knock, ...body.filter(Boolean), ...marks, ...dots, ...texts].join("\n");
  return { vb, content };
  }
}

function textSize(text: string, fontPx: number, italic: boolean): { w: number; h: number } {
  let w = 0;
  for (const ch of text) {
    if (/[A-ZĐ]/.test(ch)) w += 0.66;
    else if (/[a-z0-9đ]/.test(ch)) w += 0.5;
    else if (ch === " ") w += 0.28;
    else if (/[,.'’:;]/.test(ch)) w += 0.28;
    else w += 0.56;
  }
  return { w: w * fontPx * (italic ? 0.98 : 1), h: fontPx * 0.78 };
}

function inRing(q: Vec, rg: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) {
    const a = rg[i], b = rg[j];
    if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function union(a: Box, b: Box): Box {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}
function expand(a: Box, d: number): Box { return { x0: a.x0 - d, y0: a.y0 - d, x1: a.x1 + d, y1: a.y1 + d }; }

/** Cắt đường thẳng p + t·d (t >= tMin) theo hình chữ nhật (Liang–Barsky). */
function clipLine(p: Vec, d: Vec, b: Box, tMin: number): [Vec, Vec] | null {
  let t0 = tMin, t1 = Infinity;
  const tests: [number, number][] = [[-d.x, p.x - b.x0], [d.x, b.x1 - p.x], [-d.y, p.y - b.y0], [d.y, b.y1 - p.y]];
  for (const [pp, q] of tests) {
    if (Math.abs(pp) < 1e-12) { if (q < 0) return null; continue; }
    const r = q / pp;
    if (pp < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
  }
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t0 > t1) return null;
  return [add(p, mul(d, t0)), add(p, mul(d, t1))];
}

export { len };
