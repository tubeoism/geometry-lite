// Lõi hình học: chạy kế hoạch theo thứ tự, tính toạ độ mọi đối tượng, tạo "cảnh" (Scene) để vẽ.
// Mọi toạ độ ở đây là toạ độ toán học (y hướng lên), đơn vị tuỳ ý.

import {
  type Vec, v, add, sub, mul, dist, lerp, norm, angleOf, fromAngle, ccwSpan,
  foot, intersectLines, intersectLineCircle, sampleArc, centroid, cross, dot, len, perpL, EPS,
} from "./geom.ts";
import { type Plan, type Statement, type Token, GeoError, parse } from "./parser.ts";

export type LineStyle = { dashed: boolean; thick: boolean };
export type FillStyle = "gray" | "light" | "dark" | "hatch" | "white";

export type Prim =
  | { k: "poly"; pts: Vec[]; closed: boolean; style: LineStyle }
  | { k: "circle"; c: Vec; r: number; style: LineStyle }
  | { k: "arc"; c: Vec; r: number; a0: number; span: number; style: LineStyle }
  | { k: "line"; p: Vec; d: Vec; style: LineStyle }
  | { k: "ray"; p: Vec; d: Vec; style: LineStyle }
  | { k: "grid"; origin: Vec; w: number; h: number; step: number };

export type Fill = { rings: Vec[][]; style: FillStyle };

export type Mark =
  | { k: "right"; a: Vec; b: Vec; c: Vec }
  | { k: "ticks"; a: Vec; b: Vec; n: number }
  | { k: "angle"; a: Vec; b: Vec; c: Vec; n: number };

export type TextItem =
  | { k: "seg"; a: Vec; b: Vec; text: string; poly?: Vec[] }
  | { k: "pt"; p: Vec; text: string };

export type PointInfo = { name: string; p: Vec; line: number; label: boolean; dot: boolean; dir?: string };

export type CheckResult = { line: number; text: string; ok: boolean; detail: string };

export type Scene = {
  points: PointInfo[];
  prims: Prim[];
  fills: Fill[];
  marks: Mark[];
  texts: TextItem[];
  polygons: { names: string[]; pts: Vec[] }[];
  checks: CheckResult[];
  settings: { widthCm: number; fontPt: number };
};

type Circle = { c: Vec; r: number; line: number };

const LINE_STYLES = new Set(["dashed", "thick"]);
const FILL_STYLES = new Set(["gray", "light", "dark", "hatch", "white"]);
const DIRS = new Set(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);

/** Bộ đọc tham số cho một câu lệnh, báo lỗi rõ ràng kèm số dòng. */
class Args {
  st: Statement;
  toks: Token[];
  i = 0;
  constructor(st: Statement, toks?: Token[]) { this.st = st; this.toks = toks ?? st.args; }
  err(msg: string): never { throw new GeoError(this.st.line, msg); }
  more(): boolean { return this.i < this.toks.length; }
  peek(): Token | undefined { return this.toks[this.i]; }
  peekId(): string | undefined { const t = this.peek(); return t && t.t === "id" ? t.v : undefined; }
  skipComma(): void { if (this.peek()?.t === "comma") this.i++; }
  id(what: string): string {
    this.skipComma();
    const t = this.peek();
    if (!t || t.t !== "id") this.err(`lệnh "${this.st.cmd}" cần ${what}`);
    this.i++;
    return (t as { v: string }).v;
  }
  num(what: string): number {
    this.skipComma();
    const t = this.peek();
    if (!t || t.t !== "num") this.err(`lệnh "${this.st.cmd}" cần số cho ${what}`);
    this.i++;
    return (t as { v: number }).v;
  }
  str(what: string): string {
    const t = this.peek();
    if (!t || t.t !== "str") this.err(`lệnh "${this.st.cmd}" cần chuỗi trong dấu " " cho ${what}`);
    this.i++;
    return (t as { v: string }).v;
  }
  /** Lấy từ khoá nếu có ở vị trí hiện tại. */
  kw(word: string): boolean {
    this.skipComma();
    const t = this.peek();
    if (t && t.t === "id" && t.v.toLowerCase() === word) { this.i++; return true; }
    return false;
  }
  expectKw(word: string): void { if (!this.kw(word)) this.err(`lệnh "${this.st.cmd}" cần từ khoá "${word}"`); }
  optNum(): number | undefined {
    this.skipComma();
    const t = this.peek();
    if (t && t.t === "num") { this.i++; return t.v; }
    return undefined;
  }
  done(): void {
    this.skipComma();
    if (this.more()) this.err(`thừa tham số "${tokText(this.peek()!)}" ở cuối lệnh "${this.st.cmd}"`);
  }
}

function tokText(t: Token): string {
  switch (t.t) {
    case "id": return t.v;
    case "num": return t.raw;
    case "str": return `"${t.v}"`;
    case "comma": return ",";
    case "lparen": return "(";
    case "rparen": return ")";
  }
}

export function run(source: string): Scene {
  return evaluate(parse(source));
}

export function evaluate(plan: Plan): Scene {
  const pts = new Map<string, PointInfo>();
  const circles = new Map<string, Circle>();
  const scene: Scene = {
    points: [], prims: [], fills: [], marks: [], texts: [], polygons: [], checks: [],
    settings: { widthCm: 8, fontPt: 12 },
  };
  let autoId = 0;

  const getP = (a: Args, name: string): Vec => {
    const p = pts.get(name);
    if (!p) a.err(`chưa có điểm "${name}" (phải định nghĩa trước khi dùng)`);
    return p!.p;
  };
  const pid = (a: Args, what = "tên điểm"): [string, Vec] => { const n = a.id(what); return [n, getP(a, n)]; };
  const defPoint = (a: Args, name: string, p: Vec): void => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) a.err(`không tính được toạ độ điểm "${name}"`);
    const old = pts.get(name);
    if (old) a.err(`điểm "${name}" đã được định nghĩa ở dòng ${old.line}`);
    if (circles.has(name)) a.err(`tên "${name}" đã dùng cho một đường tròn`);
    const info: PointInfo = { name, p, line: a.st.line, label: true, dot: false };
    pts.set(name, info);
    scene.points.push(info);
  };
  const lineStyle = (a: Args): LineStyle => {
    const s: LineStyle = { dashed: false, thick: false };
    while (a.more()) {
      const w = a.peekId()?.toLowerCase();
      if (w && LINE_STYLES.has(w)) { a.i++; (s as Record<string, boolean>)[w] = true; } else break;
    }
    return s;
  };
  const addPolygon = (names: string[], style: LineStyle, draw = true): void => {
    const p = names.map((n) => pts.get(n)!.p);
    scene.polygons.push({ names, pts: p });
    if (draw) scene.prims.push({ k: "poly", pts: p, closed: true, style });
  };
  const origin = (a: Args): Vec => (a.kw("at") ? v(a.num("toạ độ x"), a.num("toạ độ y")) : v(0, 0));
  const getCircle = (a: Args): Circle => {
    const n = a.id("tên đường tròn");
    const c = circles.get(n);
    if (!c) a.err(`chưa có đường tròn "${n}"`);
    return c!;
  };
  const wrap = <T>(a: Args, f: () => T): T => {
    try { return f(); } catch (e) {
      if (e instanceof GeoError) throw e;
      a.err((e as Error).message);
    }
  };

  /** Đọc một hình để tô: danh sách điểm (đa giác), circle c, sector O A B, semicircle A B [flip]. */
  const readRegion = (a: Args): Vec[] => {
    const w = a.peekId()?.toLowerCase();
    if (w === "circle") {
      a.i++;
      const c = getCircle(a);
      return sampleArc(c.c, c.r, 0, 2 * Math.PI).slice(0, -1);
    }
    if (w === "sector") {
      a.i++;
      const [, o] = pid(a); const [, pa] = pid(a); const [, pb] = pid(a);
      const r = dist(o, pa);
      const a0 = angleOf(sub(pa, o));
      return [o, ...sampleArc(o, r, a0, ccwSpan(a0, angleOf(sub(pb, o))))];
    }
    if (w === "semicircle") {
      a.i++;
      const [, pa] = pid(a); const [, pb] = pid(a);
      const flip = a.kw("flip");
      const { c, r, a0 } = semiParams(pa, pb, flip);
      return sampleArc(c, r, a0, Math.PI);
    }
    if (w === "poly") a.i++;
    const ring: Vec[] = [];
    while (a.more()) {
      const n = a.peekId();
      if (!n || n.toLowerCase() === "minus" || FILL_STYLES.has(n.toLowerCase())) break;
      a.i++;
      ring.push(getP(a, n));
      a.skipComma();
    }
    if (ring.length < 3) a.err("vùng tô dạng đa giác cần ít nhất 3 điểm");
    return ring;
  };

  for (const st of plan.statements) {
    const a = new Args(st);
    const name = st.name;
    const needName = (): string => { if (!name) a.err(`lệnh "${st.cmd}" phải có dạng TÊN = ${st.cmd} ...`); return name!; };
    const noName = (): void => { if (name) a.err(`lệnh "${st.cmd}" không tạo đối tượng có tên, bỏ "${name} =" đi`); };

    switch (st.cmd) {
      // ---------- điểm tự do ----------
      case "point": {
        const n = needName();
        const t = st.args;
        const ok = t.length === 5 && t[0].t === "lparen" && t[1].t === "num" && t[2].t === "comma" &&
          t[3].t === "num" && t[4].t === "rparen";
        if (!ok) a.err(`toạ độ phải viết dạng ${n} = (x, y)`);
        defPoint(a, n, v((t[1] as { v: number }).v, (t[3] as { v: number }).v));
        break;
      }

      // ---------- hình có sẵn: tự tạo đỉnh và vẽ cạnh ----------
      case "rect": case "square": {
        noName();
        const ns = [a.id("đỉnh A"), a.id("đỉnh B"), a.id("đỉnh C"), a.id("đỉnh D")];
        let W: number, H: number;
        if (st.cmd === "rect") { a.expectKw("size"); W = a.num("chiều dài"); H = a.num("chiều rộng"); }
        else { a.expectKw("side"); W = H = a.num("cạnh"); }
        const o = origin(a);
        const style = lineStyle(a);
        a.done();
        if (W <= 0 || H <= 0) a.err("kích thước phải dương");
        // Quy ước: ABCD đi theo chiều kim đồng hồ, A ở góc trên bên trái, DC là cạnh đáy.
        const c = [v(o.x, o.y + H), v(o.x + W, o.y + H), v(o.x + W, o.y), v(o.x, o.y)];
        ns.forEach((n, i) => defPoint(a, n, c[i]));
        addPolygon(ns, style);
        break;
      }
      case "triangle": {
        noName();
        const ns = [a.id("đỉnh A"), a.id("đỉnh B"), a.id("đỉnh C")];
        let A: Vec, B: Vec, C: Vec;
        if (a.kw("sides")) {
          // sides a b c: BC = a, CA = b, AB = c
          const sa = a.num("cạnh BC"), sb = a.num("cạnh CA"), sc = a.num("cạnh AB");
          if (sa + sb <= sc || sa + sc <= sb || sb + sc <= sa) a.err("ba cạnh không tạo thành tam giác");
          const o = origin(a);
          const x = (sc * sc + sa * sa - sb * sb) / (2 * sa);
          B = o; C = add(o, v(sa, 0)); A = add(o, v(x, Math.sqrt(Math.max(0, sc * sc - x * x))));
        } else {
          a.expectKw("base"); const W = a.num("cạnh đáy BC");
          a.expectKw("height"); const H = a.num("chiều cao");
          const t = a.kw("apex") ? a.num("vị trí đỉnh A") : 0.35;
          const o = origin(a);
          B = o; C = add(o, v(W, 0)); A = add(o, v(t * W, H));
        }
        const style = lineStyle(a);
        a.done();
        defPoint(a, ns[0], A); defPoint(a, ns[1], B); defPoint(a, ns[2], C);
        addPolygon(ns, style);
        break;
      }
      case "trapezoid": {
        noName();
        const ns = [a.id("đỉnh A"), a.id("đỉnh B"), a.id("đỉnh C"), a.id("đỉnh D")];
        a.expectKw("bottom"); const L = a.num("đáy lớn DC");
        a.expectKw("top"); const T = a.num("đáy bé AB");
        a.expectKw("height"); const H = a.num("chiều cao");
        let off = (L - T) / 2;
        if (a.kw("right")) off = 0; else if (a.kw("offset")) off = a.num("độ lệch");
        const o = origin(a);
        const style = lineStyle(a);
        a.done();
        const c = [v(o.x + off, o.y + H), v(o.x + off + T, o.y + H), v(o.x + L, o.y), o];
        ns.forEach((n, i) => defPoint(a, n, c[i]));
        addPolygon(ns, style);
        break;
      }
      case "parallelogram": {
        noName();
        const ns = [a.id("đỉnh A"), a.id("đỉnh B"), a.id("đỉnh C"), a.id("đỉnh D")];
        a.expectKw("base"); const L = a.num("cạnh đáy");
        a.expectKw("height"); const H = a.num("chiều cao");
        const s = a.kw("slant") ? a.num("độ nghiêng") : L * 0.25;
        const o = origin(a);
        const style = lineStyle(a);
        a.done();
        const c = [v(o.x + s, o.y + H), v(o.x + s + L, o.y + H), v(o.x + L, o.y), o];
        ns.forEach((n, i) => defPoint(a, n, c[i]));
        addPolygon(ns, style);
        break;
      }
      case "polygon": {
        noName();
        const ns: string[] = [];
        while (a.more() && a.peekId() && !LINE_STYLES.has(a.peekId()!.toLowerCase())) { const n = a.id("đỉnh"); getP(a, n); ns.push(n); a.skipComma(); }
        if (ns.length < 3) a.err("đa giác cần ít nhất 3 đỉnh");
        const style = lineStyle(a);
        a.done();
        addPolygon(ns, style);
        break;
      }

      // ---------- đường tròn, cung ----------
      case "circle": {
        const n = name ?? `_c${++autoId}`;
        if (circles.has(n) || pts.has(n)) a.err(`tên "${n}" đã được dùng`);
        let c: Vec, r: number;
        if (a.kw("center")) {
          const [, o] = pid(a, "tâm");
          c = o;
          if (a.kw("radius")) r = a.num("bán kính");
          else if (a.kw("through")) { const [, p] = pid(a); r = dist(o, p); }
          else a.err('sau "center O" cần "radius r" hoặc "through A"');
        } else if (a.kw("diameter")) {
          const [, p] = pid(a); const [, q] = pid(a);
          c = lerp(p, q, 0.5); r = dist(p, q) / 2;
        } else a.err('đường tròn viết dạng "circle center O radius r", "circle center O through A" hoặc "circle diameter A B"');
        const style = lineStyle(a);
        a.done();
        if (!(r! > EPS)) a.err("bán kính phải dương");
        circles.set(n, { c: c!, r: r!, line: st.line });
        scene.prims.push({ k: "circle", c: c!, r: r!, style });
        break;
      }
      case "semicircle": {
        noName();
        const [, pa] = pid(a); const [, pb] = pid(a);
        const flip = a.kw("flip");
        const style = lineStyle(a);
        a.done();
        const { c, r, a0 } = semiParams(pa, pb, flip);
        scene.prims.push({ k: "arc", c, r, a0, span: Math.PI, style });
        break;
      }
      case "arc": case "sector": {
        noName();
        const [, o] = pid(a, "tâm"); const [, pa] = pid(a); const [, pb] = pid(a);
        const style = lineStyle(a);
        a.done();
        const r = dist(o, pa);
        const a0 = angleOf(sub(pa, o));
        const span = ccwSpan(a0, angleOf(sub(pb, o)));
        scene.prims.push({ k: "arc", c: o, r, a0, span, style });
        if (st.cmd === "sector") {
          scene.prims.push({ k: "poly", pts: [pa, o, add(o, fromAngle(a0 + span, r))], closed: false, style });
        }
        break;
      }

      // ---------- điểm dựng ----------
      case "midpoint": {
        const n = needName(); const [, p] = pid(a); const [, q] = pid(a); a.done();
        defPoint(a, n, lerp(p, q, 0.5));
        break;
      }
      case "on": {
        const n = needName(); const [, p] = pid(a); const [, q] = pid(a); const t = a.num("tỉ số (từ điểm đầu)"); a.done();
        defPoint(a, n, lerp(p, q, t));
        break;
      }
      case "foot": {
        const n = needName(); const [, p] = pid(a, "điểm hạ vuông góc"); const [, q] = pid(a); const [, r] = pid(a); a.done();
        defPoint(a, n, wrap(a, () => foot(p, q, r)));
        break;
      }
      case "intersect": {
        const n = needName();
        const [, p1] = pid(a); const [, p2] = pid(a); const [, q1] = pid(a); const [, q2] = pid(a); a.done();
        defPoint(a, n, wrap(a, () => intersectLines(p1, sub(p2, p1), q1, sub(q2, q1))));
        break;
      }
      case "through": {
        // X = through P parallel|perp A B meet C D
        const n = needName();
        const [, p] = pid(a, "điểm đi qua");
        let d: Vec;
        if (a.kw("parallel")) { const [, s1] = pid(a); const [, s2] = pid(a); d = sub(s2, s1); }
        else if (a.kw("perp")) { const [, s1] = pid(a); const [, s2] = pid(a); d = perpL(sub(s2, s1)); }
        else a.err('sau "through P" cần "parallel A B" hoặc "perp A B"');
        a.expectKw("meet");
        const [, q1] = pid(a); const [, q2] = pid(a); a.done();
        defPoint(a, n, wrap(a, () => intersectLines(p, d!, q1, sub(q2, q1))));
        break;
      }
      case "meet": {
        // X = meet A B circle c [1|2]: giao đường thẳng AB với đường tròn
        const n = needName();
        const [, p1] = pid(a); const [, p2] = pid(a);
        a.expectKw("circle");
        const c = getCircle(a);
        const idx = a.optNum() ?? 2;
        a.done();
        const sol = intersectLineCircle(p1, sub(p2, p1), c.c, c.r);
        if (sol.length === 0) a.err("đường thẳng không cắt đường tròn");
        if (idx !== 1 && idx !== 2) a.err("chỉ số giao điểm phải là 1 hoặc 2");
        defPoint(a, n, sol[Math.min(idx - 1, sol.length - 1)]);
        break;
      }
      case "center": {
        const n = needName();
        const list: Vec[] = [];
        while (a.more()) { list.push(pid(a)[1]); a.skipComma(); }
        if (list.length < 2) a.err('"center" cần ít nhất 2 điểm');
        defPoint(a, n, centroid(list));
        break;
      }

      // ---------- nét vẽ ----------
      case "seg": case "path": {
        noName();
        const list: Vec[] = [];
        while (a.more() && a.peekId() && !LINE_STYLES.has(a.peekId()!.toLowerCase())) { list.push(pid(a)[1]); a.skipComma(); }
        if (st.cmd === "seg" && list.length !== 2) a.err('"seg" nối đúng 2 điểm; dùng "path" cho đường gấp khúc');
        if (list.length < 2) a.err("cần ít nhất 2 điểm");
        const style = lineStyle(a);
        a.done();
        scene.prims.push({ k: "poly", pts: list, closed: false, style });
        break;
      }
      case "line": case "ray": {
        noName();
        const [, p] = pid(a); const [, q] = pid(a);
        const style = lineStyle(a);
        a.done();
        if (dist(p, q) < EPS) a.err("hai điểm trùng nhau");
        scene.prims.push({ k: st.cmd, p, d: sub(q, p), style });
        break;
      }
      case "grid": {
        noName();
        const w = a.num("số ô ngang"), h = a.num("số ô dọc");
        const step = a.kw("step") ? a.num("cạnh ô") : 1;
        const o = origin(a);
        a.done();
        scene.prims.unshift({ k: "grid", origin: o, w, h, step });
        break;
      }
      case "fill": {
        noName();
        const rings: Vec[][] = [readRegion(a)];
        while (a.kw("minus")) rings.push(readRegion(a));
        let style: FillStyle = "gray";
        const w = a.peekId()?.toLowerCase();
        if (w && FILL_STYLES.has(w)) { a.i++; style = w as FillStyle; }
        a.done();
        scene.fills.push({ rings, style });
        break;
      }

      // ---------- nhãn, ký hiệu ----------
      case "label": {
        noName();
        const [, p] = pid(a);
        if (a.peek()?.t === "str") {
          const text = a.str("nội dung nhãn"); a.done();
          scene.texts.push({ k: "pt", p, text });
        } else {
          const [, q] = pid(a);
          const text = a.str("nội dung nhãn"); a.done();
          const poly = scene.polygons.find((pg) => isEdge(pg.pts, p, q));
          scene.texts.push({ k: "seg", a: p, b: q, text, poly: poly?.pts });
        }
        break;
      }
      case "mark": {
        noName();
        const kind = a.id('loại ký hiệu ("right", "equal" hoặc "angle")').toLowerCase();
        if (kind === "right") {
          const [n1, p1] = pid(a);
          if (!a.more()) {
            const pg = [...scene.polygons].reverse().find((g) => g.names.includes(n1));
            if (!pg) a.err(`không tìm thấy đa giác chứa đỉnh "${n1}"; viết đủ "mark right A ${n1} C"`);
            const i = pg!.names.indexOf(n1);
            const m = pg!.pts.length;
            scene.marks.push({ k: "right", a: pg!.pts[(i - 1 + m) % m], b: p1, c: pg!.pts[(i + 1) % m] });
          } else {
            const [, p2] = pid(a); const [, p3] = pid(a); a.done();
            scene.marks.push({ k: "right", a: p1, b: p2, c: p3 });
          }
        } else if (kind === "equal") {
          const segs: [Vec, Vec][] = [];
          let n = 1;
          while (a.more()) {
            const t = a.peek()!;
            if (t.t === "num") { n = a.num("số gạch"); break; }
            const [, p] = pid(a); const [, q] = pid(a); a.skipComma();
            segs.push([p, q]);
          }
          a.done();
          if (segs.length === 0) a.err('"mark equal" cần ít nhất một đoạn');
          if (n < 1 || n > 4 || !Number.isInteger(n)) a.err("số gạch phải là 1, 2, 3 hoặc 4");
          for (const [p, q] of segs) scene.marks.push({ k: "ticks", a: p, b: q, n });
        } else if (kind === "angle") {
          const [, p1] = pid(a); const [, p2] = pid(a); const [, p3] = pid(a);
          const n = a.optNum() ?? 1;
          a.done();
          if (n < 1 || n > 3 || !Number.isInteger(n)) a.err("số cung phải là 1, 2 hoặc 3");
          scene.marks.push({ k: "angle", a: p1, b: p2, c: p3, n });
        } else a.err(`không có ký hiệu "${kind}"; dùng right, equal hoặc angle`);
        break;
      }
      case "dot": case "hide": case "show": {
        noName();
        while (a.more()) {
          const n = a.id("tên điểm"); getP(a, n); a.skipComma();
          const info = pts.get(n)!;
          if (st.cmd === "dot") info.dot = true;
          if (st.cmd === "hide") info.label = false;
          if (st.cmd === "show") info.label = true;
        }
        break;
      }
      case "labelpos": {
        noName();
        const n = a.id("tên điểm"); getP(a, n);
        const d = a.id("hướng (n, ne, e, se, s, sw, w, nw)").toLowerCase();
        a.done();
        if (!DIRS.has(d)) a.err(`hướng "${d}" không hợp lệ; dùng n, ne, e, se, s, sw, w, nw`);
        pts.get(n)!.dir = d;
        break;
      }

      // ---------- cài đặt ----------
      case "width": {
        noName(); const w = a.num("bề rộng (cm)"); a.kw("cm"); a.done();
        if (w < 1 || w > 30) a.err("bề rộng nên trong khoảng 1 đến 30 cm");
        scene.settings.widthCm = w;
        break;
      }
      case "font": {
        noName(); const f = a.num("cỡ chữ (pt)"); a.kw("pt"); a.done();
        if (f < 6 || f > 30) a.err("cỡ chữ nên trong khoảng 6 đến 30 pt");
        scene.settings.fontPt = f;
        break;
      }

      // ---------- kiểm tra số học ----------
      case "check": {
        noName();
        scene.checks.push(runCheck(a, pid, getCircle));
        break;
      }

      default:
        a.err(`không có lệnh "${st.cmd}"`);
    }
  }
  return scene;
}

function semiParams(pa: Vec, pb: Vec, flip: boolean): { c: Vec; r: number; a0: number } {
  const c = lerp(pa, pb, 0.5);
  const r = dist(pa, pb) / 2;
  // Mặc định: nửa đường tròn nằm bên trái hướng A→B (đi ngược chiều kim đồng hồ từ B về A).
  const a0 = flip ? angleOf(sub(pa, c)) : angleOf(sub(pb, c));
  return { c, r, a0 };
}

function isEdge(poly: Vec[], p: Vec, q: Vec): boolean {
  for (let i = 0; i < poly.length; i++) {
    const u = poly[i], w = poly[(i + 1) % poly.length];
    if ((same(u, p) && same(w, q)) || (same(u, q) && same(w, p))) return true;
  }
  // cạnh nằm trên một cạnh đa giác (ví dụ BM với M thuộc BC)
  for (let i = 0; i < poly.length; i++) {
    const u = poly[i], w = poly[(i + 1) % poly.length];
    if (onSeg(p, u, w) && onSeg(q, u, w)) return true;
  }
  return false;
}
const same = (a: Vec, b: Vec): boolean => dist(a, b) < 1e-7;
function onSeg(p: Vec, a: Vec, b: Vec): boolean {
  const d = sub(b, a);
  const L = len(d);
  if (L < EPS) return false;
  if (Math.abs(cross(d, sub(p, a))) / L > 1e-7 * Math.max(1, L)) return false;
  const t = dot(sub(p, a), d) / (L * L);
  return t > -1e-9 && t < 1 + 1e-9;
}

function runCheck(
  a: Args,
  pid: (a: Args, what?: string) => [string, Vec],
  getCircle: (a: Args) => Circle,
): CheckResult {
  const kind = a.id('loại kiểm tra (collinear, parallel, perp, equal, oncircle)').toLowerCase();
  const tol = 1e-6;
  let ok = false;
  let detail = "";
  if (kind === "collinear") {
    const [, p] = pid(a); const [, q] = pid(a); const [, r] = pid(a); a.done();
    const val = Math.abs(cross(sub(q, p), sub(r, p))) / Math.max(1, dist(p, q) * dist(p, r));
    ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
  } else if (kind === "parallel" || kind === "perp") {
    const [, p1] = pid(a); const [, p2] = pid(a); const [, q1] = pid(a); const [, q2] = pid(a); a.done();
    const d1 = norm(sub(p2, p1)), d2 = norm(sub(q2, q1));
    const val = kind === "parallel" ? Math.abs(cross(d1, d2)) : Math.abs(dot(d1, d2));
    ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
  } else if (kind === "equal") {
    const [, p1] = pid(a); const [, p2] = pid(a); const [, q1] = pid(a); const [, q2] = pid(a); a.done();
    const l1 = dist(p1, p2), l2 = dist(q1, q2);
    ok = Math.abs(l1 - l2) < tol * Math.max(1, l1); detail = `${fmt(l1)} và ${fmt(l2)}`;
  } else if (kind === "oncircle") {
    const [, p] = pid(a); const c = getCircle(a); a.done();
    const val = Math.abs(dist(p, c.c) - c.r);
    ok = val < tol * Math.max(1, c.r); detail = `độ lệch ${val.toExponential(2)}`;
  } else a.err(`không có kiểm tra "${kind}"`);
  return { line: a.st.line, text: a.st.text, ok, detail };
}

const fmt = (x: number): string => (Math.round(x * 1e4) / 1e4).toString();
