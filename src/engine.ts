// Lõi hình học: chạy kế hoạch theo thứ tự, tính toạ độ mọi đối tượng, tạo "cảnh" (Scene) để vẽ.
// Mọi toạ độ ở đây là toạ độ toán học (y hướng lên), đơn vị tuỳ ý.

import {
  type Vec, v, add, sub, mul, dist, lerp, norm, angleOf, fromAngle, ccwSpan,
  foot, intersectLines, intersectLineCircle, sampleArc, centroid, cross, dot, len, perpL, EPS, intersectCircles, rotateAround, commonTangent } from "./geom.ts";
import { type Plan, type Statement, type Token, GeoError, parse } from "./parser.ts";
import {
  type Vec3, type Projection, type Convex, type Sphere, type Plane,
  v3, add3, sub3, mul3, dot3, cross3, len3, dist3, lerp3, norm3, centroid3,
  defaultProjection, project, towardViewer, planeOf, footOnPlane, meetLinePlane, footOnLine3,
  intersectLines3, convexFromFaces, insideLengthConvex, insideLengthSphere, horizontalCircle,
  sectionPolygon, containsPoint,
} from "./geom3.ts";
import { parseEquation } from "./equation.ts";
import { type ChartState, type ChartKind, chartState, buildChart, vn } from "./chart.ts";
import { type TapeState, type TapeRow, type MotionState, tapeState, motionState, buildTape, buildMotion } from "./diagram.ts";

// solid: buộc nét liền (hình không gian); arrow: vẽ mũi tên ở đầu cuối.
export type LineStyle = { dashed: boolean; thick: boolean; solid?: boolean; arrow?: boolean };
export type FillStyle = "gray" | "light" | "dark" | "hatch" | "white" | "rhatch" | "cross" | "dots" | "vlines" | "hlines";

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
  | { k: "angle"; a: Vec; b: Vec; c: Vec; n: number }
  | { k: "path"; pts: Vec[] };

export type TextItem =
  | { k: "seg"; a: Vec; b: Vec; text: string; poly?: Vec[] }
  | { k: "pt"; p: Vec; text: string }
  | { k: "fixed"; p: Vec; text: string; dir: string; italic: boolean }
  | { k: "angle"; a: Vec; b: Vec; c: Vec; text: string }
  | { k: "center"; p: Vec; text: string; italic?: boolean };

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

const LINE_STYLES = new Set(["dashed", "thick", "solid"]);
const FILL_STYLES = new Set(["gray", "light", "dark", "hatch", "white", "rhatch", "cross", "dots", "vlines", "hlines"]);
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

  // ----- trạng thái hình không gian -----
  const pts3 = new Map<string, Vec3>();
  let proj: Projection = defaultProjection();
  type Solid3 = { cv?: Convex; sphere?: Sphere };
  const solids: Solid3[] = [];
  const segs3: { pts: Vec3[]; style: LineStyle; closed: boolean }[] = [];
  // ----- hệ toạ độ Oxyz -----
  const planes = new Map<string, Plane>();
  const spheres = new Map<string, Sphere>();
  let axesBox: [Vec3, Vec3] | null = null;
  const planeLabels: { ring: Vec[]; at: Vec | null; text: string }[] = [];
  // ----- biểu đồ thống kê -----
  let chart: ChartState | null = null;
  // ----- sơ đồ đoạn thẳng, sơ đồ chuyển động -----
  let tape: TapeState | null = null;
  let motion: MotionState | null = null;
  const oneDiagram = (a: Args): void => {
    const had = chart?.line ?? tape?.line ?? motion?.line;
    if (had !== undefined) a.err(`mỗi hình chỉ có một biểu đồ hoặc sơ đồ (đã có ở dòng ${had})`);
  };
  // ----- ghi lại ký hiệu và nhãn để tự kiểm logic hình ở cuối -----
  const audit = {
    equal: [] as { line: number; n: number; segs: [string, string][] }[],
    right: [] as { line: number; names: [string, string, string] }[],
    angle: [] as { line: number; n: number; names: [string, string, string] }[],
    segLabels: [] as { line: number; a: string; b: string; text: string }[],
    angLabels: [] as { line: number; names: [string, string, string]; text: string }[],
    texts: [] as { line: number; text: string }[],
  };
  let scaleFree = false;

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
    if (planes.has(name)) a.err(`tên "${name}" đã dùng cho một mặt phẳng`);
    const info: PointInfo = { name, p, line: a.st.line, label: true, dot: false };
    pts.set(name, info);
    scene.points.push(info);
  };
  const def3 = (a: Args, name: string, p: Vec3): void => {
    if (![p.x, p.y, p.z].every(Number.isFinite)) a.err(`không tính được toạ độ điểm "${name}"`);
    defPoint(a, name, project(proj, p));
    pts3.set(name, p);
  };
  const is3 = (names: string[]): boolean => names.length > 0 && names.every((n) => pts3.has(n));
  const get3 = (a: Args, n: string): Vec3 => {
    getP(a, n);
    const p = pts3.get(n);
    if (!p) a.err(`"${n}" là điểm trên mặt phẳng; lệnh này cần điểm trong không gian, viết ${n} = (x, y, z)`);
    return p!;
  };
  const id3 = (a: Args, what = "tên điểm"): [string, Vec3] => { const n = a.id(what); return [n, get3(a, n)]; };
  /** Điểm dưới dạng 3 chiều: điểm phẳng (x, y) được coi là (x, y, 0). */
  const as3 = (n: string): Vec3 => pts3.get(n) ?? (() => { const q = pts.get(n)!.p; return v3(q.x, q.y, 0); })();
  /** Ghi kết quả tính bằng vectơ 3 chiều: điểm không gian nếu mọi điểm vào là điểm không gian. */
  const defAuto = (a: Args, name: string, inputs: string[], p: Vec3): void => {
    if (is3(inputs)) def3(a, name, p); else defPoint(a, name, v(p.x, p.y));
  };
  const draw3 = (ps: Vec3[], style: LineStyle, closed = false): void => { segs3.push({ pts: ps, style, closed }); };
  const plain = (): LineStyle => ({ dashed: false, thick: false });
  /** Mặt phẳng: tên mặt phẳng đã định nghĩa (P = plane ...) hoặc ba điểm không gian. */
  const readPlane = (a: Args): Plane => {
    a.skipComma();
    const w = a.peekId();
    if (w && planes.has(w)) { a.i++; return planes.get(w)!; }
    const [, p] = id3(a); const [, q] = id3(a); const [, r] = id3(a);
    return wrap(a, () => planeOf(p, q, r));
  };
  const at3 = (a: Args): Vec3 => (a.kw("at") ? v3(a.num("x"), a.num("y"), a.num("z")) : v3(0, 0, 0));
  /** Lấy điểm không gian đã có, hoặc tạo mới tại vị trí cho trước. */
  const getOrDef3 = (a: Args, n: string, fallback: () => Vec3): Vec3 => {
    if (pts.has(n)) return get3(a, n);
    const p = fallback();
    def3(a, n, p);
    return p;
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


  /** Đọc "meet C D" hoặc "meet circle c [1|2]": giao của đường đi qua p theo hướng d. ray: chỉ lấy phía trước p. */
  const meetAlong = (a: Args, p: Vec, d: Vec, ray: boolean): Vec => {
    a.expectKw("meet");
    if (a.kw("circle")) {
      const c = getCircle(a);
      const idx = a.optNum() ?? 1;
      if (idx !== 1 && idx !== 2) a.err("chỉ số giao điểm phải là 1 hoặc 2");
      const dd = dot(d, d);
      const tol = 1e-9 * Math.max(1, c.r);
      const sol = intersectLineCircle(p, d, c.c, c.r)
        .map((q) => ({ q, t: dot(sub(q, p), d) / dd }))
        .filter((s) => Math.abs(s.t) * Math.sqrt(dd) > tol && (!ray || s.t > 0));
      if (sol.length === 0) a.err(ray ? "tia không cắt đường tròn (ngoài điểm gốc)" : "đường thẳng không cắt đường tròn");
      return sol[Math.min(idx - 1, sol.length - 1)].q;
    }
    const [, q1] = pid(a); const [, q2] = pid(a);
    const x = wrap(a, () => intersectLines(p, d, q1, sub(q2, q1)));
    if (ray && dot(sub(x, p), d) < -1e-9) a.err("tia không cắt đường thẳng đó (giao điểm nằm phía sau gốc tia)");
    return x;
  };

  /** Phép biến hình: reflect over O | reflect over B C | rotate around O angle d | dilate from O ratio k | translate by M N. */
  type Xf = { inputs: string[]; only2d: boolean; f: (p: Vec3) => Vec3 };
  const readXf = (a: Args, kind: string): Xf => {
    if (kind === "reflect") {
      a.expectKw("over");
      const [nb] = pid(a, "tâm hoặc điểm thứ nhất của trục đối xứng");
      const nx = a.peekId();
      if (nx && pts.has(nx)) {
        const [nc] = pid(a);
        const B = getP(a, nb), C = getP(a, nc);
        if (dist(B, C) < EPS) a.err("hai điểm xác định trục đối xứng trùng nhau");
        return { inputs: [nb, nc], only2d: true, f: (p) => { const q = v(p.x, p.y), H = foot(q, B, C); return v3(2 * H.x - q.x, 2 * H.y - q.y, 0); } };
      }
      const O = as3(nb);
      return { inputs: [nb], only2d: false, f: (p) => sub3(mul3(O, 2), p) };
    }
    if (kind === "rotate") {
      a.expectKw("around"); const [no, O] = pid(a, "tâm quay");
      a.expectKw("angle"); const t = (a.num("góc quay (độ)") * Math.PI) / 180;
      return { inputs: [no], only2d: true, f: (p) => { const q = rotateAround(v(p.x, p.y), O, t); return v3(q.x, q.y, 0); } };
    }
    if (kind === "dilate") {
      a.expectKw("from"); const [no] = pid(a, "tâm vị tự");
      a.expectKw("ratio"); const k = a.num("tỉ số vị tự");
      if (Math.abs(k) < 1e-12) a.err("tỉ số vị tự phải khác 0");
      const O = as3(no);
      return { inputs: [no], only2d: false, f: (p) => add3(O, mul3(sub3(p, O), k)) };
    }
    if (kind === "translate") {
      a.expectKw("by"); const [n1] = pid(a, "điểm đầu vectơ"); const [n2] = pid(a, "điểm cuối vectơ");
      const u = sub3(as3(n2), as3(n1));
      return { inputs: [n1, n2], only2d: false, f: (p) => add3(p, u) };
    }
    a.err(`không có phép biến hình "${kind}"; dùng reflect, rotate, dilate hoặc translate`);
  };
  /** Ghi ảnh của điểm src qua phép biến hình. */
  const defImage = (a: Args, name: string, src: string, xf: Xf): void => {
    const ins = [src, ...xf.inputs];
    const any3 = ins.some((n) => pts3.has(n));
    if (any3 && xf.only2d) a.err("phép biến hình này chỉ dùng cho hình phẳng");
    defAuto(a, name, ins, xf.f(as3(src)));
  };
  /** Viết số kiểu Việt Nam: dấu phẩy thập phân, dấu trừ dài. */
  const fmtVN = (x: number, digits: number): string => {
    const r = Math.round(x * 10 ** digits) / 10 ** digits;
    return (Object.is(r, -0) ? 0 : r).toString().replace(".", ",").replace("-", "−");
  };
  /** Đọc tuỳ chọn ghi số đo: unit "cm", digits n, prefix "S = ". */
  const readMeasureOpts = (a: Args): { unit: string; digits?: number; prefix: string } => {
    const o: { unit: string; digits?: number; prefix: string } = { unit: "", prefix: "" };
    for (;;) {
      if (a.kw("unit")) o.unit = a.str("đơn vị");
      else if (a.kw("digits")) { o.digits = a.num("số chữ số thập phân"); if (!Number.isInteger(o.digits) || o.digits! < 0 || o.digits! > 6) a.err("số chữ số thập phân là số nguyên từ 0 đến 6"); }
      else if (a.kw("prefix")) o.prefix = a.str("chữ đứng trước số");
      else break;
    }
    return o;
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
        const num = (i: number): number => (t[i] as { v: number }).v;
        const ok2 = t.length === 5 && t[0].t === "lparen" && t[1].t === "num" && t[2].t === "comma" &&
          t[3].t === "num" && t[4].t === "rparen";
        const ok3 = t.length === 7 && t[0].t === "lparen" && t[1].t === "num" && t[2].t === "comma" &&
          t[3].t === "num" && t[4].t === "comma" && t[5].t === "num" && t[6].t === "rparen";
        if (ok2) defPoint(a, n, v(num(1), num(3)));
        else if (ok3) def3(a, n, v3(num(1), num(3), num(5)));
        else a.err(`toạ độ phải viết dạng ${n} = (x, y) hoặc ${n} = (x, y, z)`);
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
        if (is3(ns)) { addPolygon(ns, style, false); draw3(ns.map((n) => pts3.get(n)!), style, true); }
        else addPolygon(ns, style);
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
        const n = needName(); const [n1] = pid(a); const [n2] = pid(a); a.done();
        defAuto(a, n, [n1, n2], lerp3(as3(n1), as3(n2), 0.5));
        break;
      }
      case "on": {
        // P = on c angle d: điểm trên đường tròn c ở góc d độ (tính từ hướng sang phải, ngược chiều kim đồng hồ)
        if (a.peekId() && circles.has(a.peekId()!) && a.toks[a.i + 1]?.t === "id" && (a.toks[a.i + 1] as { v: string }).v.toLowerCase() === "angle") {
          const n = needName(); const c = getCircle(a); a.expectKw("angle"); const d = a.num("góc (độ)"); a.done();
          defPoint(a, n, add(c.c, fromAngle((d * Math.PI) / 180, c.r)));
          break;
        }
        const n = needName(); const [n1] = pid(a); const [n2] = pid(a); const t = a.num("tỉ số (từ điểm đầu)"); a.done();
        defAuto(a, n, [n1, n2], lerp3(as3(n1), as3(n2), t));
        break;
      }
      case "foot": {
        const n = needName(); const [n1, p] = pid(a, "điểm hạ vuông góc"); const [n2, q] = pid(a); const [n3, r] = pid(a); a.done();
        if (is3([n1, n2, n3])) def3(a, n, wrap(a, () => footOnLine3(as3(n1), as3(n2), as3(n3))));
        else defPoint(a, n, wrap(a, () => foot(p, q, r)));
        break;
      }
      case "intersect": {
        const n = needName();
        const [m1, p1] = pid(a); const [m2, p2] = pid(a); const [m3, q1] = pid(a); const [m4, q2] = pid(a); a.done();
        if (is3([m1, m2, m3, m4])) def3(a, n, wrap(a, () => intersectLines3(as3(m1), as3(m2), as3(m3), as3(m4))));
        else defPoint(a, n, wrap(a, () => intersectLines(p1, sub(p2, p1), q1, sub(q2, q1))));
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
        if (a.kw("circle")) {
          // X = meet circle c circle d [1|2]: giao hai đường tròn; 1 bên trái hướng tâm c → tâm d, 2 bên phải
          const c1 = getCircle(a); a.expectKw("circle"); const c2 = getCircle(a);
          const idx = a.optNum() ?? 1;
          a.done();
          if (idx !== 1 && idx !== 2) a.err("chỉ số giao điểm phải là 1 hoặc 2");
          const sol = intersectCircles(c1.c, c1.r, c2.c, c2.r);
          if (sol.length === 0) a.err("hai đường tròn không cắt nhau");
          defPoint(a, n, sol[Math.min(idx - 1, sol.length - 1)]);
          break;
        }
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
      case "reflect": case "rotate": case "dilate": case "translate": {
        // X = reflect A over O | reflect A over B C | rotate A around O angle d | dilate A from O ratio k | translate A by M N
        const n = needName();
        const [na] = pid(a);
        const xf = readXf(a, st.cmd);
        a.done();
        defImage(a, n, na, xf);
        break;
      }
      case "map": {
        // map A B C to A' B' C' <phép biến hình> [nodraw] [dashed|thick]: ảnh của cả hình
        noName();
        const src: string[] = [];
        while (a.more() && a.peekId()?.toLowerCase() !== "to") { src.push(pid(a)[0]); a.skipComma(); }
        a.expectKw("to");
        const dst: string[] = [];
        for (let i = 0; i < src.length; i++) { dst.push(a.id("tên điểm ảnh")); a.skipComma(); }
        if (src.length === 0) a.err('"map" cần ít nhất một điểm');
        const kind = a.id("phép biến hình (reflect, rotate, dilate, translate)").toLowerCase();
        const xf = readXf(a, kind);
        const nodraw = a.kw("nodraw");
        const style = lineStyle(a);
        a.done();
        src.forEach((s, i) => defImage(a, dst[i], s, xf));
        if (!nodraw && dst.length >= 2) {
          if (is3(dst)) draw3(dst.map((m) => pts3.get(m)!), style, dst.length >= 3);
          else if (dst.length >= 3) addPolygon(dst, style);
          else scene.prims.push({ k: "poly", pts: dst.map((m) => getP(a, m)), closed: false, style });
        }
        break;
      }
      case "perpbisector": {
        // perpbisector A B [style]: vẽ đường trung trực; X = perpbisector A B meet C D | meet circle c [1|2]
        const [, A] = pid(a); const [, B] = pid(a);
        if (dist(A, B) < EPS) a.err("hai điểm trùng nhau");
        const M = lerp(A, B, 0.5), d = perpL(sub(B, A));
        if (name) { const X = meetAlong(a, M, d, false); a.done(); defPoint(a, name, X); break; }
        const style = lineStyle(a); a.done();
        scene.prims.push({ k: "line", p: M, d, style });
        break;
      }
      case "anglebisector": {
        // anglebisector A B C [outer] [style]: tia phân giác trong (hoặc đường phân giác ngoài) của góc ABC
        // X = anglebisector A B C [outer] meet ...: giao với đường thẳng hoặc đường tròn
        const [, A] = pid(a); const [, B] = pid(a); const [, C] = pid(a);
        if (dist(A, B) < EPS || dist(C, B) < EPS) a.err("hai điểm trùng nhau");
        const outer = a.kw("outer");
        const u = norm(sub(A, B)), w = norm(sub(C, B));
        let d = outer ? sub(u, w) : add(u, w);
        if (len(d) < 1e-9) d = perpL(u);
        if (name) { const X = meetAlong(a, B, d, !outer); a.done(); defPoint(a, name, X); break; }
        const style = lineStyle(a); a.done();
        scene.prims.push({ k: outer ? "line" : "ray", p: B, d, style });
        break;
      }
      case "regular": {
        // regular A B C D ... [side s [at x y]] [flip] [style]: đa giác đều; không có "side" thì A, B đã có sẵn
        noName();
        const KW = new Set(["side", "at", "flip", ...LINE_STYLES]);
        const ns: string[] = [];
        while (a.more() && a.peekId() && !KW.has(a.peekId()!.toLowerCase())) { ns.push(a.id("tên đỉnh")); a.skipComma(); }
        if (ns.length < 3) a.err("đa giác đều cần ít nhất 3 đỉnh");
        let A: Vec, B: Vec;
        const hasSide = a.kw("side");
        if (hasSide) {
          const s = a.num("độ dài cạnh");
          if (!(s > 0)) a.err("cạnh phải dương");
          A = origin(a); B = add(A, v(s, 0));
        } else {
          A = getP(a, ns[0]); B = getP(a, ns[1]);
          if (dist(A, B) < EPS) a.err("hai đỉnh đầu trùng nhau");
          if (is3([ns[0], ns[1]])) a.err('"regular" chỉ dùng cho hình phẳng; đáy hình chóp dùng "base ... regular"');
        }
        const flip = a.kw("flip");
        const style = lineStyle(a);
        a.done();
        const m = ns.length, s = dist(A, B);
        const left = norm(perpL(sub(B, A)));
        const O = add(lerp(A, B, 0.5), mul(left, ((flip ? -1 : 1) * s) / (2 * Math.tan(Math.PI / m))));
        const step = ((flip ? -1 : 1) * 2 * Math.PI) / m;
        ns.forEach((nm, k) => {
          if (!hasSide && k < 2) return;
          defPoint(a, nm, k === 0 ? A : k === 1 ? B : rotateAround(A, O, k * step));
        });
        addPolygon(ns, style);
        break;
      }
      case "from": {
        // C = from A B angle d [length L | ratio k | meet ...]: tia AC hợp với AB góc d độ (dương: ngược chiều kim đồng hồ)
        // C = from A angle d length L: tia từ A theo hướng d độ (0° là sang phải)
        const n = needName();
        const [na, A] = pid(a, "điểm gốc");
        let base: Vec | undefined;
        if (a.peekId()?.toLowerCase() !== "angle") { const [nb, B] = pid(a); if (dist(A, B) < EPS) a.err("hai điểm trùng nhau"); if (is3([na, nb])) a.err('"from" chỉ dùng cho hình phẳng'); base = sub(B, A); }
        a.expectKw("angle"); const t = (a.num("góc (độ)") * Math.PI) / 180;
        const dir = base ? rotateAround(norm(base), v(0, 0), t) : fromAngle(t, 1);
        let X: Vec;
        if (a.peekId()?.toLowerCase() === "meet") X = meetAlong(a, A, dir, true);
        else if (a.kw("length")) { const L = a.num("độ dài"); if (!(L > 0)) a.err("độ dài phải dương"); X = add(A, mul(dir, L)); }
        else if (a.kw("ratio")) { if (!base) a.err('"ratio" cần điểm B để lấy độ dài AB'); const k = a.num("tỉ số so với AB"); X = add(A, mul(dir, k * len(base!))); }
        else if (base) X = add(A, mul(dir, len(base)));
        else a.err('cần "length L" hoặc "meet ..." sau góc');
        a.done();
        defPoint(a, n, X!);
        break;
      }
      case "excenter": {
        // J = excenter A B C: tâm đường tròn bàng tiếp trong góc A
        const n = needName();
        const [na] = pid(a); const [nb] = pid(a); const [nc] = pid(a); a.done();
        const A = as3(na), B = as3(nb), C = as3(nc);
        const la = dist3(B, C), lb = dist3(C, A), lc = dist3(A, B);
        const den = -la + lb + lc;
        if (Math.abs(den) < EPS) a.err("ba điểm thẳng hàng, không có đường tròn bàng tiếp");
        defAuto(a, n, [na, nb, nc], mul3(add3(add3(mul3(A, -la), mul3(B, lb)), mul3(C, lc)), 1 / den));
        break;
      }
      case "excircle": {
        // c = excircle A B C [style]: đường tròn bàng tiếp trong góc A (tiếp xúc cạnh BC)
        const n = name ?? `_c${++autoId}`;
        if (circles.has(n) || pts.has(n)) a.err(`tên "${n}" đã được dùng`);
        const [na, A] = pid(a); const [nb, B] = pid(a); const [nc, C] = pid(a);
        const style = lineStyle(a);
        a.done();
        if (is3([na, nb, nc])) a.err('"excircle" chỉ dùng cho tam giác phẳng');
        const la = dist(B, C), lb = dist(C, A), lc = dist(A, B);
        const area = Math.abs(cross(sub(B, A), sub(C, A))) / 2;
        if (area < EPS) a.err("ba điểm thẳng hàng, không có đường tròn bàng tiếp");
        const den = -la + lb + lc;
        const c = v((-la * A.x + lb * B.x + lc * C.x) / den, (-la * A.y + lb * B.y + lc * C.y) / den);
        const r = (2 * area) / den;
        circles.set(n, { c, r, line: st.line });
        scene.prims.push({ k: "circle", c, r, style });
        break;
      }
      case "arcthrough": {
        // arcthrough A B C [style]: cung tròn từ A qua B đến C
        noName();
        const [na, A] = pid(a); const [nb, B] = pid(a); const [nc, C] = pid(a);
        const style = lineStyle(a);
        a.done();
        if (is3([na, nb, nc])) a.err('"arcthrough" chỉ dùng cho hình phẳng');
        const O3 = wrap(a, () => circumcenter3(v3(A.x, A.y, 0), v3(B.x, B.y, 0), v3(C.x, C.y, 0)));
        const O = v(O3.x, O3.y), r = dist(O, A);
        const aA = angleOf(sub(A, O)), aB = angleOf(sub(B, O)), aC = angleOf(sub(C, O));
        const spanC = ccwSpan(aA, aC), spanB = ccwSpan(aA, aB);
        if (spanB < spanC) scene.prims.push({ k: "arc", c: O, r, a0: aA, span: spanC, style });
        else scene.prims.push({ k: "arc", c: O, r, a0: aC, span: 2 * Math.PI - spanC, style });
        break;
      }
      case "measure": {
        // measure A B | measure angle A B C | measure area A B C ... | measure perimeter A B C ... [unit "cm"] [digits n] [prefix "S = "]
        noName();
        const w = a.peekId()?.toLowerCase();
        if ((w === "angle" || w === "area" || w === "perimeter") && !pts.has(a.peekId()!)) {
          a.i++;
          if (w === "angle") {
            const [n1, p1] = pid(a); const [n2, p2] = pid(a); const [n3, p3] = pid(a);
            const o = readMeasureOpts(a); a.done();
            const B = as3(n2), u = sub3(as3(n1), B), q = sub3(as3(n3), B);
            if (len3(u) < EPS || len3(q) < EPS) a.err("hai điểm trùng nhau");
            const deg = (Math.acos(Math.max(-1, Math.min(1, dot3(u, q) / (len3(u) * len3(q))))) * 180) / Math.PI;
            scene.texts.push({ k: "angle", a: p1, b: p2, c: p3, text: `${o.prefix}${fmtVN(deg, o.digits ?? 0)}°` });
            break;
          }
          const ns: string[] = [];
          while (a.more() && a.peekId() && !["unit", "digits", "prefix"].includes(a.peekId()!.toLowerCase())) { ns.push(pid(a)[0]); a.skipComma(); }
          if (ns.length < 3) a.err("cần ít nhất 3 đỉnh");
          const o = readMeasureOpts(a); a.done();
          const P3 = ns.map(as3);
          let val: number;
          if (w === "area") {
            let s3 = v3(0, 0, 0);
            for (let i = 0; i < P3.length; i++) s3 = add3(s3, cross3(P3[i], P3[(i + 1) % P3.length]));
            val = len3(s3) / 2;
          } else {
            val = 0;
            for (let i = 0; i < P3.length; i++) val += dist3(P3[i], P3[(i + 1) % P3.length]);
          }
          const unit = o.unit ? ` ${o.unit}${w === "area" ? "²" : ""}` : "";
          scene.texts.push({ k: "center", p: centroid(ns.map((m) => getP(a, m))), text: `${o.prefix}${fmtVN(val, o.digits ?? 2)}${unit}` });
          break;
        }
        const [n1, p1] = pid(a); const [n2, p2] = pid(a);
        const o = readMeasureOpts(a); a.done();
        const L = dist3(as3(n1), as3(n2));
        const poly = scene.polygons.find((pg) => isEdge(pg.pts, p1, p2));
        scene.texts.push({ k: "seg", a: p1, b: p2, text: `${o.prefix}${fmtVN(L, o.digits ?? 2)}${o.unit ? ` ${o.unit}` : ""}`, poly: poly?.pts });
        break;
      }
      case "commontangent": {
        // commontangent c d outer|inner [1|2] T U: tiếp tuyến chung, T trên c, U trên d
        noName();
        const c1 = getCircle(a), c2 = getCircle(a);
        const kind = a.id('loại tiếp tuyến ("outer" hoặc "inner")').toLowerCase();
        if (kind !== "outer" && kind !== "inner") a.err('loại tiếp tuyến là "outer" (chung ngoài) hoặc "inner" (chung trong)');
        const side = a.optNum() ?? 1;
        if (side !== 1 && side !== 2) a.err("phía tiếp tuyến phải là 1 hoặc 2");
        const tn = a.id("tên tiếp điểm trên đường tròn thứ nhất"), un = a.id("tên tiếp điểm trên đường tròn thứ hai");
        const style = lineStyle(a);
        a.done();
        const [T, U] = wrap(a, () => commonTangent(c1.c, c1.r, c2.c, c2.r, kind === "inner", side as 1 | 2));
        defPoint(a, tn, T);
        defPoint(a, un, U);
        if (dist(T, U) > EPS) scene.prims.push({ k: "poly", pts: [T, U], closed: false, style });
        break;
      }
      case "center": case "centroid": {
        const n = needName();
        const names: string[] = [];
        while (a.more()) { names.push(pid(a)[0]); a.skipComma(); }
        if (names.length < 2) a.err(`"${st.cmd}" cần ít nhất 2 điểm`);
        defAuto(a, n, names, centroid3(names.map(as3)));
        break;
      }

      // ---------- nét vẽ ----------
      case "seg": case "path": {
        noName();
        const list: Vec[] = [];
        const names: string[] = [];
        while (a.more() && a.peekId() && !LINE_STYLES.has(a.peekId()!.toLowerCase())) { const [nm, q] = pid(a); names.push(nm); list.push(q); a.skipComma(); }
        if (st.cmd === "seg" && list.length !== 2) a.err('"seg" nối đúng 2 điểm; dùng "path" cho đường gấp khúc');
        if (list.length < 2) a.err("cần ít nhất 2 điểm");
        const style = lineStyle(a);
        a.done();
        if (is3(names)) draw3(names.map((nm) => pts3.get(nm)!), style);
        else scene.prims.push({ k: "poly", pts: list, closed: false, style });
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
        if (a.peekId()?.toLowerCase() === "angle" && !pts.has(a.peekId()!)) {
          // label angle A B C "60°": ghi số đo trong góc ABC
          a.i++;
          const [n1, p1] = pid(a); const [n2, p2] = pid(a); const [n3, p3] = pid(a);
          const text = a.str("nội dung nhãn"); a.done();
          scene.texts.push({ k: "angle", a: p1, b: p2, c: p3, text });
          audit.angLabels.push({ line: st.line, names: [n1, n2, n3], text });
          audit.texts.push({ line: st.line, text });
          break;
        }
        const [np, p] = pid(a);
        if (a.peek()?.t === "str") {
          const text = a.str("nội dung nhãn"); a.done();
          scene.texts.push({ k: "pt", p, text });
          audit.texts.push({ line: st.line, text });
        } else {
          const [nq, q] = pid(a);
          const text = a.str("nội dung nhãn"); a.done();
          audit.segLabels.push({ line: st.line, a: np, b: nq, text });
          audit.texts.push({ line: st.line, text });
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
            audit.right.push({ line: st.line, names: [pg!.names[(i - 1 + m) % m], n1, pg!.names[(i + 1) % m]] });
          } else {
            const [n2, p2] = pid(a); const [n3, p3] = pid(a); a.done();
            audit.right.push({ line: st.line, names: [n1, n2, n3] });
            if (is3([n1, n2, n3])) {
              // Vẽ hình vuông nhỏ trong không gian rồi chiếu, để ký hiệu nằm đúng mặt phẳng của góc.
              const B = pts3.get(n2)!, u = sub3(pts3.get(n1)!, B), w = sub3(pts3.get(n3)!, B);
              const k = 0.12 * Math.min(len3(u), len3(w));
              const q1 = add3(B, mul3(norm3(u), k)), q3 = add3(B, mul3(norm3(w), k)), q2 = add3(q1, mul3(norm3(w), k));
              scene.marks.push({ k: "path", pts: [q1, q2, q3].map((q) => project(proj, q)) });
            } else scene.marks.push({ k: "right", a: p1, b: p2, c: p3 });
          }
        } else if (kind === "equal") {
          const segs: [Vec, Vec][] = [];
          const names: [string, string][] = [];
          let n = 1;
          while (a.more()) {
            const t = a.peek()!;
            if (t.t === "num") { n = a.num("số gạch"); break; }
            const [np, p] = pid(a); const [nq, q] = pid(a); a.skipComma();
            segs.push([p, q]); names.push([np, nq]);
          }
          a.done();
          if (segs.length === 0) a.err('"mark equal" cần ít nhất một đoạn');
          if (n < 1 || n > 4 || !Number.isInteger(n)) a.err("số gạch phải là 1, 2, 3 hoặc 4");
          for (const [p, q] of segs) scene.marks.push({ k: "ticks", a: p, b: q, n });
          audit.equal.push({ line: st.line, n, segs: names });
        } else if (kind === "angle") {
          const [n1, p1] = pid(a); const [n2, p2] = pid(a); const [n3, p3] = pid(a);
          const n = a.optNum() ?? 1;
          a.done();
          if (n < 1 || n > 3 || !Number.isInteger(n)) a.err("số cung phải là 1, 2 hoặc 3");
          audit.angle.push({ line: st.line, n, names: [n1, n2, n3] });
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
      case "scale": {
        // scale free: hình minh hoạ không theo tỉ lệ, bỏ qua kiểm tra nhãn số đo khớp với hình
        noName(); const w = a.id('"free"').toLowerCase(); a.done();
        if (w !== "free") a.err('chỉ có "scale free" (hình không theo tỉ lệ)');
        scaleFree = true;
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
        const planeArg = (b: Args): Plane => {
          b.skipComma();
          const w = b.peekId();
          if (w && planes.has(w)) { b.i++; return planes.get(w)!; }
          const p = as3(pid(b)[0]), q = as3(pid(b)[0]), r = as3(pid(b)[0]);
          return wrap(b, () => planeOf(p, q, r));
        };
        const sphereArg = (b: Args): Sphere => {
          const n = b.id("tên mặt cầu");
          const s = spheres.get(n);
          if (!s) b.err(`chưa có mặt cầu "${n}"`);
          return s!;
        };
        scene.checks.push(runCheck(a, pid, getCircle, as3, (n) => circles.has(n), planeArg, sphereArg));
        break;
      }


      // ---------- hình phẳng THPT ----------
      case "orthocenter": case "circumcenter": case "incenter": {
        const n = needName();
        const [na] = pid(a); const [nb] = pid(a); const [nc] = pid(a); a.done();
        const A = as3(na), B = as3(nb), C = as3(nc);
        let p: Vec3;
        if (st.cmd === "incenter") {
          const la = dist3(B, C), lb = dist3(C, A), lc = dist3(A, B);
          p = mul3(add3(add3(mul3(A, la), mul3(B, lb)), mul3(C, lc)), 1 / (la + lb + lc));
        } else {
          const O = wrap(a, () => circumcenter3(A, B, C));
          p = st.cmd === "circumcenter" ? O : sub3(add3(add3(A, B), C), mul3(O, 2));
        }
        defAuto(a, n, [na, nb, nc], p);
        break;
      }
      case "circumcircle": case "incircle": {
        const n = name ?? `_c${++autoId}`;
        if (circles.has(n) || pts.has(n)) a.err(`tên "${n}" đã được dùng`);
        const [na, A] = pid(a); const [nb, B] = pid(a); const [nc, C] = pid(a);
        const style = lineStyle(a);
        a.done();
        if (is3([na, nb, nc])) a.err(`"${st.cmd}" chỉ dùng cho tam giác phẳng`);
        let c: Vec, r: number;
        if (st.cmd === "circumcircle") {
          const O = wrap(a, () => circumcenter3(v3(A.x, A.y, 0), v3(B.x, B.y, 0), v3(C.x, C.y, 0)));
          c = v(O.x, O.y); r = dist(c, A);
        } else {
          const la = dist(B, C), lb = dist(C, A), lc = dist(A, B);
          const per = la + lb + lc;
          const area = Math.abs(cross(sub(B, A), sub(C, A))) / 2;
          if (area < EPS) a.err("ba điểm thẳng hàng, không có đường tròn nội tiếp");
          c = v((A.x * la + B.x * lb + C.x * lc) / per, (A.y * la + B.y * lb + C.y * lc) / per);
          r = (2 * area) / per;
        }
        circles.set(n, { c, r, line: st.line });
        scene.prims.push({ k: "circle", c, r, style });
        break;
      }
      case "bisector": {
        // D = bisector A B C: phân giác trong của góc ABC cắt đoạn AC tại D
        const n = needName();
        const [na] = pid(a); const [nb] = pid(a); const [nc] = pid(a); a.done();
        const A = as3(na), B = as3(nb), C = as3(nc);
        const ba = dist3(B, A), bc = dist3(B, C);
        if (ba < EPS || bc < EPS) a.err("hai điểm trùng nhau");
        defAuto(a, n, [na, nb, nc], lerp3(A, C, ba / (ba + bc)));
        break;
      }
      case "tangent": {
        if (name) {
          // T = tangent P c [1|2]: tiếp điểm của tiếp tuyến kẻ từ P tới đường tròn c
          const [, P] = pid(a, "điểm ngoài đường tròn"); const c = getCircle(a);
          const idx = a.optNum() ?? 1;
          a.done();
          if (idx !== 1 && idx !== 2) a.err("chỉ số tiếp điểm phải là 1 hoặc 2");
          const d = dist(P, c.c);
          if (d < c.r - 1e-9) a.err("điểm nằm trong đường tròn, không kẻ được tiếp tuyến");
          const base = angleOf(sub(P, c.c));
          const phi = Math.acos(Math.min(1, c.r / d));
          defPoint(a, name, add(c.c, fromAngle(base + (idx === 1 ? phi : -phi), c.r)));
        } else {
          // tangent A c: vẽ tiếp tuyến tại điểm A nằm trên đường tròn c
          const [, A] = pid(a); const c = getCircle(a);
          const style = lineStyle(a);
          a.done();
          if (Math.abs(dist(A, c.c) - c.r) > 1e-6 * Math.max(1, c.r)) a.err("điểm không nằm trên đường tròn");
          scene.prims.push({ k: "line", p: A, d: perpL(sub(A, c.c)), style });
        }
        break;
      }
      case "vec": {
        noName();
        const [, p] = pid(a); const [, q] = pid(a);
        const style = lineStyle(a);
        a.done();
        if (dist(p, q) < EPS) a.err("vectơ không: hai điểm trùng nhau");
        scene.prims.push({ k: "poly", pts: [p, q], closed: false, style: { ...style, arrow: true } });
        break;
      }
      case "axes": {
        // axes xmin xmax ymin ymax [step s] [numbers] [grid]
        noName();
        const x0 = a.num("x nhỏ nhất"), x1 = a.num("x lớn nhất"), y0 = a.num("y nhỏ nhất"), y1 = a.num("y lớn nhất");
        let step = 1, numbers = false, grid = false;
        for (;;) {
          if (a.kw("step")) step = a.num("bước chia");
          else if (a.kw("numbers")) numbers = true;
          else if (a.kw("grid")) grid = true;
          else break;
        }
        a.done();
        if (!(x0 < 0 && x1 > 0 && y0 < 0 && y1 > 0)) a.err("khoảng của trục phải chứa gốc toạ độ: xmin < 0 < xmax, ymin < 0 < ymax");
        if (!(step > 0)) a.err("bước chia phải dương");
        if (grid) {
          const w = Math.floor((x1 - x0) / step + 1e-9), h = Math.floor((y1 - y0) / step + 1e-9);
          scene.prims.unshift({ k: "grid", origin: v(x0, y0), w, h, step });
        }
        const ext = 0.6 * step;
        const arrow: LineStyle = { dashed: false, thick: false, arrow: true };
        scene.prims.push({ k: "poly", pts: [v(x0, 0), v(x1 + ext, 0)], closed: false, style: arrow });
        scene.prims.push({ k: "poly", pts: [v(0, y0), v(0, y1 + ext)], closed: false, style: arrow });
        const tk = 0.12 * step;
        for (let i = Math.ceil(x0 / step - 1e-9); i * step <= x1 + 1e-9; i++) {
          if (i === 0) continue;
          const x = i * step;
          scene.marks.push({ k: "path", pts: [v(x, -tk), v(x, tk)] });
          if (numbers) scene.texts.push({ k: "fixed", p: v(x, 0), text: fmtNum(x), dir: "s", italic: false });
        }
        for (let j = Math.ceil(y0 / step - 1e-9); j * step <= y1 + 1e-9; j++) {
          if (j === 0) continue;
          const y = j * step;
          scene.marks.push({ k: "path", pts: [v(-tk, y), v(tk, y)] });
          if (numbers) scene.texts.push({ k: "fixed", p: v(0, y), text: fmtNum(y), dir: "w", italic: false });
        }
        scene.texts.push({ k: "fixed", p: v(x1 + ext, 0), text: "x", dir: "s", italic: true });
        scene.texts.push({ k: "fixed", p: v(0, y1 + ext), text: "y", dir: "w", italic: true });
        scene.texts.push({ k: "fixed", p: v(0, 0), text: "O", dir: "sw", italic: true });
        break;
      }
      case "ellipse": case "hyperbola": case "parabola": {
        noName();
        const p1 = a.num(st.cmd === "parabola" ? "tham số p" : "bán trục a");
        const p2 = st.cmd === "parabola" ? 0 : a.num("bán trục b");
        let o = v(0, 0), Y: number | undefined, asym = false, dir = false;
        let foci: string[] = [];
        const style0 = plain();
        for (;;) {
          if (a.kw("at")) o = v(a.num("x"), a.num("y"));
          else if (a.kw("range")) Y = a.num("giới hạn |y|");
          else if (a.kw("asymptotes")) asym = true;
          else if (a.kw("directrix")) dir = true;
          else if (a.kw("foci") || a.kw("focus")) {
            foci = [a.id("tên tiêu điểm")];
            if (st.cmd !== "parabola") foci.push(a.id("tên tiêu điểm thứ hai"));
          } else if (a.peekId() && LINE_STYLES.has(a.peekId()!.toLowerCase())) Object.assign(style0, lineStyle(a));
          else break;
        }
        a.done();
        if (!(p1 > 0) || (st.cmd !== "parabola" && !(p2 > 0))) a.err("tham số phải dương");
        const P = (x: number, y: number): Vec => v(o.x + x, o.y + y);
        if (st.cmd === "ellipse") {
          const ring: Vec[] = [];
          for (let i = 0; i < 180; i++) { const t = (2 * Math.PI * i) / 180; ring.push(P(p1 * Math.cos(t), p2 * Math.sin(t))); }
          scene.prims.push({ k: "poly", pts: ring, closed: true, style: style0 });
          if (foci.length) {
            const c = Math.sqrt(Math.abs(p1 * p1 - p2 * p2));
            const [fa, fb] = p1 >= p2 ? [P(-c, 0), P(c, 0)] : [P(0, -c), P(0, c)];
            defPoint(a, foci[0], fa); defPoint(a, foci[1], fb);
          }
        } else if (st.cmd === "hyperbola") {
          const tmax = Y !== undefined ? Math.asinh(Y / p2) : Math.acosh(2.5);
          for (const sgn of [1, -1]) {
            const br: Vec[] = [];
            for (let i = 0; i <= 120; i++) { const t = -tmax + (2 * tmax * i) / 120; br.push(P(sgn * p1 * Math.cosh(t), p2 * Math.sinh(t))); }
            scene.prims.push({ k: "poly", pts: br, closed: false, style: style0 });
          }
          if (asym) {
            const xm = p1 * Math.cosh(tmax);
            const ym = (p2 / p1) * xm;
            const dashed: LineStyle = { dashed: true, thick: false };
            scene.prims.push({ k: "poly", pts: [P(-xm, -ym), P(xm, ym)], closed: false, style: dashed });
            scene.prims.push({ k: "poly", pts: [P(-xm, ym), P(xm, -ym)], closed: false, style: dashed });
          }
          if (foci.length) {
            const c = Math.sqrt(p1 * p1 + p2 * p2);
            defPoint(a, foci[0], P(-c, 0)); defPoint(a, foci[1], P(c, 0));
          }
        } else {
          // (P): y² = 2px, tiêu điểm (p/2; 0), đường chuẩn x = -p/2
          const ym = Y ?? 2 * p1;
          const br: Vec[] = [];
          for (let i = 0; i <= 120; i++) { const y = -ym + (2 * ym * i) / 120; br.push(P((y * y) / (2 * p1), y)); }
          scene.prims.push({ k: "poly", pts: br, closed: false, style: style0 });
          if (dir) scene.prims.push({ k: "poly", pts: [P(-p1 / 2, -ym), P(-p1 / 2, ym)], closed: false, style: { dashed: true, thick: false } });
          if (foci.length) defPoint(a, foci[0], P(p1 / 2, 0));
        }
        break;
      }

      // ---------- hình không gian ----------
      case "view": {
        noName();
        if (pts3.size > 0) a.err('"view" phải đứng trước mọi điểm trong không gian');
        const pr = defaultProjection();
        for (;;) {
          if (a.kw("oblique")) continue;
          if (a.kw("oxyz")) { pr.oxyz = true; continue; }
          break;
        }
        for (;;) {
          if (a.kw("angle")) pr.angleDeg = a.num("góc (độ)");
          else if (a.kw("ratio")) pr.ratio = a.num("hệ số rút gọn");
          else break;
        }
        a.done();
        if (!(pr.angleDeg > 0 && pr.angleDeg <= 90)) a.err("góc nên lớn hơn 0 và không quá 90 độ");
        if (!(pr.ratio > 0 && pr.ratio <= 1)) a.err("hệ số rút gọn nên nằm trong khoảng 0 đến 1");
        proj = pr;
        break;
      }
      case "base": {
        // base A B C D square s | rect a b | parallelogram a b [angle d] ; base A B C sides a b c | regular s ; base A B C D E... regular s
        noName();
        const ns: string[] = [];
        while (a.more() && a.peekId() && !["square", "rect", "parallelogram", "sides", "regular"].includes(a.peekId()!.toLowerCase())) {
          ns.push(a.id("tên đỉnh")); a.skipComma();
        }
        const kind = a.id("kiểu đáy (square, rect, parallelogram, sides, regular)").toLowerCase();
        let flat: Vec[] = [];
        if (kind === "square" || kind === "rect" || kind === "parallelogram") {
          if (ns.length !== 4) a.err(`đáy "${kind}" cần đúng 4 đỉnh`);
          const w = a.num("cạnh AB");
          const d = kind === "square" ? w : a.num("cạnh AD");
          const ang = kind === "parallelogram" && a.kw("angle") ? (a.num("góc BAD (độ)") * Math.PI) / 180 : kind === "parallelogram" ? Math.PI / 3 : Math.PI / 2;
          const D = v(d * Math.cos(ang), d * Math.sin(ang));
          flat = [v(0, 0), v(w, 0), add(v(w, 0), D), D];
        } else if (kind === "sides" || (kind === "regular" && ns.length === 3)) {
          if (ns.length !== 3) a.err('đáy "sides" cần đúng 3 đỉnh');
          const la = a.num("cạnh BC"), lb = kind === "sides" ? a.num("cạnh CA") : la, lc = kind === "sides" ? a.num("cạnh AB") : la;
          if (la + lb <= lc || la + lc <= lb || lb + lc <= la) a.err("ba cạnh không tạo thành tam giác");
          // A bên trái, C bên phải (cạnh AC ở phía sau), B ở phía trước
          const bx = (lc * lc - la * la + lb * lb) / (2 * lb);
          flat = [v(0, 0), v(bx, -Math.sqrt(Math.max(0, lc * lc - bx * bx))), v(lb, 0)];
        } else if (kind === "regular") {
          if (ns.length < 3) a.err("đa giác đều cần ít nhất 3 đỉnh");
          const sd = a.num("cạnh");
          const m = ns.length, R = sd / (2 * Math.sin(Math.PI / m));
          for (let k = 0; k < m; k++) flat.push(fromAngle(-Math.PI / 2 - Math.PI / m + (2 * Math.PI * k) / m, R));
        } else a.err(`không có kiểu đáy "${kind}"`);
        const o = at3(a);
        a.done();
        ns.forEach((nm, i) => def3(a, nm, v3(o.x + flat[i].x, o.y + flat[i].y, o.z)));
        break;
      }
      case "pyramid": {
        // pyramid S A B C D height h [over H]
        noName();
        const sName = a.id("tên đỉnh chóp");
        const ns: string[] = [];
        while (a.more() && a.peekId() && !["height", "over"].includes(a.peekId()!.toLowerCase())) { ns.push(a.id("đỉnh đáy")); a.skipComma(); }
        if (ns.length < 3) a.err("đáy hình chóp cần ít nhất 3 đỉnh");
        const B = ns.map((nm) => get3(a, nm));
        a.expectKw("height"); const h = a.num("chiều cao");
        const foot0 = a.kw("over") ? id3(a)[1] : centroid3(B);
        const style = lineStyle(a);
        a.done();
        const S = getOrDef3(a, sName, () => add3(foot0, v3(0, 0, h)));
        const cv = wrap(a, () => convexFromFaces([B, ...B.map((p, i) => [S, p, B[(i + 1) % B.length]])]));
        solids.push({ cv });
        for (const [p, q] of cv.edges) draw3([p, q], style);
        addPolygon(ns, style, false);
        break;
      }
      case "prism": case "box": {
        // prism A B C A' B' C' height h [shift dx dy] ; box A B C D A' B' C' D' size a b c [at x y z]
        noName();
        const all: string[] = [];
        while (a.more() && a.peekId() && !["height", "shift", "size", "at"].includes(a.peekId()!.toLowerCase())) { all.push(a.id("tên đỉnh")); a.skipComma(); }
        if (all.length % 2 !== 0 || all.length < 6) a.err("cần liệt kê các đỉnh đáy dưới rồi các đỉnh đáy trên, cùng số lượng");
        const m = all.length / 2;
        let h: number, dx = 0, dy = 0;
        if (st.cmd === "box") {
          if (m !== 4) a.err('"box" cần 8 đỉnh: A B C D A\' B\' C\' D\'');
          a.expectKw("size"); const w = a.num("dài"), d = a.num("rộng"); h = a.num("cao");
          const o = at3(a);
          [v(0, 0), v(w, 0), v(w, d), v(0, d)].forEach((q, i) => def3(a, all[i], v3(o.x + q.x, o.y + q.y, o.z)));
        } else {
          a.expectKw("height"); h = a.num("chiều cao");
          if (a.kw("shift")) { dx = a.num("độ lệch x"); dy = a.num("độ lệch y"); }
        }
        const style = lineStyle(a);
        a.done();
        const B = all.slice(0, m).map((nm) => get3(a, nm));
        const T = all.slice(m).map((nm, i) => getOrDef3(a, nm, () => add3(B[i], v3(dx, dy, h))));
        const faces: Vec3[][] = [B, T];
        for (let i = 0; i < m; i++) faces.push([B[i], B[(i + 1) % m], T[(i + 1) % m], T[i]]);
        const cv = wrap(a, () => convexFromFaces(faces));
        solids.push({ cv });
        for (const [p, q] of cv.edges) draw3([p, q], style);
        addPolygon(all.slice(0, m), style, false);
        addPolygon(all.slice(m), style, false);
        break;
      }
      case "cone": case "cylinder": {
        // cone S O radius r height h [at x y z] ; cylinder O O' radius r height h [at x y z]
        noName();
        const n1 = a.id(st.cmd === "cone" ? "tên đỉnh nón" : "tâm đáy dưới");
        const n2 = a.id(st.cmd === "cone" ? "tâm đáy" : "tâm đáy trên");
        a.expectKw("radius"); const r = a.num("bán kính");
        a.expectKw("height"); const h = a.num("chiều cao");
        const o = at3(a);
        const style = lineStyle(a);
        a.done();
        if (!(r > 0 && h > 0)) a.err("bán kính và chiều cao phải dương");
        const bottomName = st.cmd === "cone" ? n2 : n1;
        const O = getOrDef3(a, bottomName, () => o);
        const topName = st.cmd === "cone" ? n1 : n2;
        const Top = getOrDef3(a, topName, () => add3(O, v3(0, 0, h)));
        const ring = horizontalCircle(O, r);
        draw3(ring, style, true);
        const ring2D = ring.map((q) => project(proj, q));
        if (st.cmd === "cone") {
          solids.push({ cv: wrap(a, () => convexFromFaces([ring, ...ring.map((p, i) => [Top, p, ring[(i + 1) % ring.length]])])) });
          // đường sinh viền: tiếp tuyến từ ảnh của đỉnh tới ảnh của đường tròn đáy
          const s2 = project(proj, Top);
          const ang = ring2D.map((q) => angleOf(sub(q, s2)));
          const ref = angleOf(sub(project(proj, O), s2));
          const rel = ang.map((x) => { let d = x - ref; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; });
          const inside = ring2D.length > 0 && Math.max(...rel) - Math.min(...rel) > Math.PI * 0.999;
          if (!inside) {
            const iMin = rel.indexOf(Math.min(...rel)), iMax = rel.indexOf(Math.max(...rel));
            draw3([Top, ring[iMin]], { ...style, solid: true });
            draw3([Top, ring[iMax]], { ...style, solid: true });
          }
        } else {
          const top = horizontalCircle(Top, r);
          draw3(top, style, true);
          solids.push({ cv: wrap(a, () => convexFromFaces([ring, top, ...ring.map((p, i) => [p, ring[(i + 1) % ring.length], top[(i + 1) % ring.length], top[i]])])) });
          const axis = norm(sub(project(proj, Top), project(proj, O)));
          const perp = v(-axis.y, axis.x);
          const proj1 = ring2D.map((q) => dot(q, perp));
          const iMin = proj1.indexOf(Math.min(...proj1)), iMax = proj1.indexOf(Math.max(...proj1));
          draw3([ring[iMin], top[iMin]], { ...style, solid: true });
          draw3([ring[iMax], top[iMax]], { ...style, solid: true });
        }
        break;
      }
      case "sphere": {
        // sphere s center O radius r [at x y z] [noequator]
        // sphere s "x² + y² + z² − 2x + 4y − 4 = 0" [center I] [noequator]
        const n = name ?? `_c${++autoId}`;
        if (circles.has(n) || planes.has(n)) a.err(`tên "${n}" đã được dùng`);
        let C: Vec3, r: number;
        if (a.peek()?.t === "str") {
          const src = a.str("phương trình mặt cầu");
          const q = wrap(a, () => parseEquation(src));
          if (q.q === 0) a.err("phương trình mặt cầu phải có x² + y² + z²");
          const I = v3(-q.x / (2 * q.q), -q.y / (2 * q.q), -q.z / (2 * q.q));
          const r2 = dot3(I, I) - q.c / q.q;
          if (!(r2 > 1e-12)) a.err("phương trình này không phải mặt cầu (bán kính bình phương không dương)");
          r = Math.sqrt(r2);
          C = I;
          if (a.kw("center")) {
            const cName = a.id("tâm");
            if (pts.has(cName)) {
              const old = get3(a, cName);
              if (dist3(old, I) > 1e-9) a.err(`điểm "${cName}" đã có nhưng không phải tâm mặt cầu ${fmtCoord3(I)}`);
            } else def3(a, cName, I);
          }
        } else {
          a.expectKw("center"); const cName = a.id("tâm");
          a.expectKw("radius"); r = a.num("bán kính");
          if (!(r > 0)) a.err("bán kính phải dương");
          const o = at3(a);
          C = getOrDef3(a, cName, () => o);
        }
        const noEq = a.kw("noequator");
        const style = lineStyle(a);
        a.done();
        solids.push({ sphere: { c: C, r } });
        spheres.set(n, { c: C, r });
        const c2 = project(proj, C);
        scene.prims.push({ k: "circle", c: c2, r, style });
        circles.set(n, { c: c2, r, line: st.line });
        if (!noEq) draw3(horizontalCircle(C, r), style, true);
        break;
      }
      case "section": {
        // section M N P [light|gray|dark|hatch|white|nofill]
        noName();
        const [, M] = id3(a); const [, N] = id3(a); const [, P] = id3(a);
        let fillStyle: FillStyle | null = "light";
        const w = a.peekId()?.toLowerCase();
        if (w && FILL_STYLES.has(w)) { a.i++; fillStyle = w as FillStyle; } else if (a.kw("nofill")) fillStyle = null;
        const style = lineStyle(a);
        a.done();
        const pl = wrap(a, () => planeOf(M, N, P));
        const sc = scale3([...pts3.values()]);
        const host = [...solids].reverse().find((so) => so.cv && [M, N, P].every((q) => containsPoint(so.cv!, q, 1e-7 * sc)));
        if (!host) a.err("ba điểm không cùng nằm trong một khối đã vẽ (hình chóp, lăng trụ...)");
        const poly = sectionPolygon(host!.cv!, pl, 1e-9 * sc);
        if (poly.length < 3) a.err("mặt phẳng không cắt khối thành một đa giác");
        draw3(poly, style, true);
        if (fillStyle) scene.fills.push({ rings: [poly.map((q) => project(proj, q))], style: fillStyle });
        break;
      }
      case "meetplane": {
        // X = meetplane A B plane M N P
        const n = needName();
        const [, A] = id3(a); const [, B] = id3(a);
        a.expectKw("plane");
        const pl = readPlane(a);
        a.done();
        def3(a, n, wrap(a, () => meetLinePlane(A, B, pl)));
        break;
      }
      case "projplane": {
        // H = projplane S A B C: hình chiếu vuông góc của S lên mặt phẳng (ABC)
        const n = needName();
        const [, S] = id3(a);
        const pl = readPlane(a);
        a.done();
        def3(a, n, footOnPlane(S, pl));
        break;
      }


      // ---------- hệ toạ độ Oxyz ----------
      case "axes3": {
        // axes3 xmax ymax zmax [step s] [ticks] [numbers]
        noName();
        const xm = a.num("độ dài trục Ox"), ym = a.num("độ dài trục Oy"), zm = a.num("độ dài trục Oz");
        let step = 1, ticks = false, numbers = false;
        for (;;) {
          if (a.kw("step")) step = a.num("bước chia");
          else if (a.kw("ticks")) ticks = true;
          else if (a.kw("numbers")) { numbers = true; ticks = true; }
          else break;
        }
        a.done();
        if (!(xm > 0 && ym > 0 && zm > 0)) a.err("độ dài các trục phải dương");
        if (!(step > 0)) a.err("bước chia phải dương");
        if (axesBox) a.err("hình đã có hệ trục Oxyz");
        if (!proj.oxyz) {
          if (pts3.size > 0) a.err('"axes3" phải đứng trước mọi điểm trong không gian (hoặc viết "view oxyz" ở đầu)');
          proj = { ...proj, oxyz: true };
        }
        if (pts.has("O")) {
          if (dist3(get3(a, "O"), v3(0, 0, 0)) > 1e-9) a.err('điểm "O" đã có nhưng không phải gốc toạ độ');
        } else def3(a, "O", v3(0, 0, 0));
        const o2 = project(proj, v3(0, 0, 0));
        // tên gốc O đặt như trên hệ trục phẳng: thử vài góc, tránh số trên trục
        pts.get("O")!.label = false;
        scene.texts.push({ k: "fixed", p: o2, text: "O", dir: "nw", italic: true });
        const arrow: LineStyle = { dashed: false, thick: false, arrow: true };
        const ext = 0.6 * step;
        const axesDef: [Vec3, number, string][] = [[v3(1, 0, 0), xm, "x"], [v3(0, 1, 0), ym, "y"], [v3(0, 0, 1), zm, "z"]];
        for (const [u, m, lab] of axesDef) {
          const d2 = sub(project(proj, u), o2);
          const k = len(d2);
          // phần kéo dài có cùng độ dài trên hình vẽ ở cả ba trục
          const end = project(proj, mul3(u, m + ext / k));
          scene.prims.push({ k: "poly", pts: [o2, end], closed: false, style: arrow });
          scene.texts.push({ k: "fixed", p: end, text: lab, dir: dirName(d2), italic: true });
          if (!ticks) continue;
          const dn = norm(d2);
          const side = lab === "x" ? v(-dn.y, dn.x) : lab === "y" ? v(0, -1) : v(-1, 0);
          const pp = perpL(dn);
          const tk = 0.12 * step;
          for (let i = 1; i * step <= m + 1e-9; i++) {
            const q = project(proj, mul3(u, i * step));
            scene.marks.push({ k: "path", pts: [add(q, mul(pp, -tk)), add(q, mul(pp, tk))] });
            if (numbers) scene.texts.push({ k: "fixed", p: q, text: fmtNum(i * step), dir: dirName(side), italic: false });
          }
        }
        axesBox = [v3(0, 0, 0), v3(xm, ym, zm)];
        break;
      }
      case "coordlines": {
        // coordlines A [box] [numbers]: đường gióng từ A xuống mặt (Oxy) và về các trục
        noName();
        if (!proj.oxyz) a.err('"coordlines" cần hệ trục Oxyz ("axes3" hoặc "view oxyz")');
        const [, A] = id3(a);
        let box = false, numbers = false;
        for (;;) {
          if (a.kw("box")) box = true;
          else if (a.kw("numbers")) numbers = true;
          else break;
        }
        a.done();
        const dashed: LineStyle = { dashed: true, thick: false };
        const P = (q: Vec3): Vec => project(proj, q);
        const segs: [Vec3, Vec3][] = [];
        const add2 = (p: Vec3, q: Vec3): void => { if (dist3(p, q) > 1e-9) segs.push([p, q]); };
        const A1 = v3(A.x, A.y, 0), Ax = v3(A.x, 0, 0), Ay = v3(0, A.y, 0), Az = v3(0, 0, A.z);
        if (box) {
          // hộp chữ nhật có hai đỉnh đối là O và A; bỏ các cạnh nằm trên phần trục dương đã vẽ
          const cs = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((k) => v3(i * A.x, j * A.y, k * A.z))));
          for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
            const p = cs[i], q = cs[j];
            const diff = [p.x !== q.x, p.y !== q.y, p.z !== q.z].filter(Boolean).length;
            if (diff !== 1) continue;
            const onAxis = [p, q].every((r) => [r.x, r.y, r.z].filter((t) => t === 0).length >= 2);
            const coord = p.x !== q.x ? A.x : p.y !== q.y ? A.y : A.z;
            if (onAxis && coord > 0) continue;
            add2(p, q);
          }
        } else {
          add2(A, A1);
          if (A.x !== 0 && A.y !== 0) { add2(A1, Ax); add2(A1, Ay); }
          if (A.z !== 0 && (A.x !== 0 || A.y !== 0)) add2(A, Az);
          // toạ độ âm: kéo dài trục bằng nét đứt về phía âm
          if (A.x < 0) add2(v3(0, 0, 0), Ax);
          if (A.y < 0) add2(v3(0, 0, 0), Ay);
          if (A.z < 0) add2(v3(0, 0, 0), Az);
        }
        for (const [p, q] of segs) scene.prims.push({ k: "poly", pts: [P(p), P(q)], closed: false, style: dashed });
        if (numbers) {
          const o2 = P(v3(0, 0, 0));
          const nums: [Vec3, number, Vec3][] = [[Ax, A.x, v3(1, 0, 0)], [Ay, A.y, v3(0, 1, 0)], [Az, A.z, v3(0, 0, 1)]];
          for (const [q, val, u] of nums) {
            if (val === 0) continue;
            const dn = norm(sub(P(u), o2));
            const side = u.x ? v(-dn.y, dn.x) : u.y ? v(0, -1) : v(-1, 0);
            scene.texts.push({ k: "fixed", p: P(q), text: fmtNum(val), dir: dirName(side), italic: false });
          }
        }
        break;
      }
      case "plane": {
        // P = plane "2x − y + 3z − 6 = 0" | plane A B C
        //     [box x0 x1 y0 y1 z0 z1] [light|gray|dark|hatch|white|nofill] [label "(P)" | nolabel] [nodraw] [style]
        const n = needName();
        if (pts.has(n) || circles.has(n) || planes.has(n)) a.err(`tên "${n}" đã được dùng`);
        let pl: Plane;
        let fromEq = false;
        if (a.peek()?.t === "str") {
          const src = a.str("phương trình mặt phẳng");
          const q = wrap(a, () => parseEquation(src));
          if (q.q !== 0) a.err("phương trình mặt phẳng không có x², y², z² (đây là mặt cầu?)");
          const nv = v3(q.x, q.y, q.z), L = len3(nv);
          if (L < 1e-12) a.err("phương trình không chứa x, y, z nên không phải mặt phẳng");
          pl = { n: mul3(nv, 1 / L), d: -q.c / L };
          fromEq = true;
        } else {
          const [, p] = id3(a); const [, q] = id3(a); const [, r] = id3(a);
          pl = wrap(a, () => planeOf(p, q, r));
        }
        let box: [Vec3, Vec3] | null = axesBox;
        let fillStyle: FillStyle | null = "light";
        let label: string | null = n.startsWith("_") ? null : `(${n})`;
        let draw = true;
        let labelAt: Vec3 | null = null;
        for (;;) {
          if (a.kw("labelat")) { labelAt = v3(a.num("x"), a.num("y"), a.num("z")); continue; }
          if (a.kw("box")) {
            const x0 = a.num("x nhỏ nhất"), x1 = a.num("x lớn nhất"), y0 = a.num("y nhỏ nhất"), y1 = a.num("y lớn nhất"), z0 = a.num("z nhỏ nhất"), z1 = a.num("z lớn nhất");
            if (!(x0 < x1 && y0 < y1 && z0 < z1)) a.err("hộp phải có x0 < x1, y0 < y1, z0 < z1");
            box = [v3(x0, y0, z0), v3(x1, y1, z1)];
            continue;
          }
          if (a.kw("nofill")) { fillStyle = null; continue; }
          if (a.kw("label")) { label = a.str("nhãn mặt phẳng"); continue; }
          if (a.kw("nolabel")) { label = null; continue; }
          if (a.kw("nodraw")) { draw = false; continue; }
          const w = a.peekId()?.toLowerCase();
          if (w && FILL_STYLES.has(w)) { a.i++; fillStyle = w as FillStyle; continue; }
          break;
        }
        const style = lineStyle(a);
        a.done();
        planes.set(n, pl);
        if (!draw) break;
        if (!box) {
          if (fromEq) a.err('chưa biết vẽ mặt phẳng tới đâu: dùng "axes3" trước, hoặc thêm box x0 x1 y0 y1 z0 z1, hoặc "nodraw"');
          break;
        }
        const cv = boxConvex(box[0], box[1]);
        const sc = Math.max(1, dist3(box[0], box[1]));
        const poly = sectionPolygon(cv, pl, 1e-9 * sc);
        if (poly.length < 3) a.err("mặt phẳng không cắt hộp vẽ; thử nới rộng box hoặc trục");
        draw3(poly, style, true);
        const ring = poly.map((q) => project(proj, q));
        if (fillStyle) scene.fills.push({ rings: [ring], style: fillStyle });
        if (label) planeLabels.push({ ring, at: labelAt ? project(proj, labelAt) : null, text: label });
        break;
      }


      // ---------- biểu đồ thống kê ----------
      case "chart": {
        // chart bar|line|pie|histogram [values] [percent] [guides] [polygon] [bw] [size w h]
        noName();
        oneDiagram(a);
        const kind = a.id("loại biểu đồ (bar, line, pie, histogram)").toLowerCase();
        if (!["bar", "line", "pie", "histogram"].includes(kind)) a.err(`không có loại biểu đồ "${kind}"; dùng bar, line, pie hoặc histogram`);
        const ch = chartState(kind as ChartKind, st.line);
        for (;;) {
          if (a.kw("values")) { ch.values = true; if (kind === "pie") ch.percent = false; }
          else if (a.kw("percent")) ch.percent = true;
          else if (a.kw("guides")) ch.guides = true;
          else if (a.kw("polygon")) ch.polygon = true;
          else if (a.kw("bw")) ch.bw = true;
          else if (a.kw("size")) {
            if (kind === "pie") { ch.height = 2 * a.num("bán kính"); }
            else { ch.width = a.num("bề rộng"); ch.height = a.num("chiều cao"); }
          } else break;
        }
        a.done();
        if (ch.polygon && kind !== "histogram") a.err('"polygon" (đa giác tần số) chỉ dùng cho biểu đồ histogram');
        if (!(ch.width > 0 && ch.height > 0)) a.err("kích thước biểu đồ phải dương");
        chart = ch;
        break;
      }
      case "categories": case "classes": case "series": case "xlabel": case "ylabel": case "yaxis": {
        noName();
        if (!chart) a.err(`"${st.cmd}" phải đứng sau dòng "chart ..."`);
        const ch = chart!;
        if (st.cmd === "categories") {
          if (ch.categories) a.err('đã có dòng "categories"');
          const list: string[] = [];
          while (a.more()) { a.skipComma(); list.push(a.str("tên")); }
          if (list.length === 0) a.err('"categories" cần ít nhất một tên trong dấu " "');
          ch.categories = list; ch.categoriesLine = st.line;
        } else if (st.cmd === "classes") {
          if (ch.kind !== "histogram") a.err('"classes" chỉ dùng cho biểu đồ histogram');
          const list: number[] = [];
          while (a.more()) list.push(a.num("đầu mút nhóm"));
          if (list.length < 2) a.err('"classes" cần ít nhất hai đầu mút');
          for (let i = 1; i < list.length; i++) if (!(list[i] > list[i - 1])) a.err("các đầu mút nhóm phải tăng dần");
          ch.classes = list; ch.classesLine = st.line;
        } else if (st.cmd === "series") {
          const sr: { name?: string; values: number[]; style?: FillStyle; line: number } = { values: [], line: st.line };
          if (a.peek()?.t === "str") sr.name = a.str("tên dãy");
          while (a.more() && a.peek()?.t !== "id") sr.values.push(a.num("số liệu"));
          const w = a.peekId()?.toLowerCase();
          if (w && FILL_STYLES.has(w)) { a.i++; sr.style = w as FillStyle; }
          a.done();
          if (sr.values.length === 0) a.err('"series" cần ít nhất một số liệu');
          if (sr.style && (ch.kind === "line" || ch.kind === "pie")) a.err(`biểu đồ ${ch.kind === "line" ? "đoạn thẳng" : "hình quạt tròn"} tự chọn kiểu nét, kiểu tô`);
          ch.series.push(sr);
        } else if (st.cmd === "xlabel" || st.cmd === "ylabel") {
          const t = a.str("tên trục"); a.done();
          if (st.cmd === "xlabel") ch.xlabel = t; else ch.ylabel = t;
        } else {
          if (ch.kind === "pie") a.err('biểu đồ hình quạt tròn không có trục');
          for (;;) {
            if (a.kw("max")) ch.ymax = a.num("giá trị lớn nhất");
            else if (a.kw("step")) ch.ystep = a.num("bước chia");
            else if (a.kw("grid")) ch.grid = true;
            else break;
          }
          a.done();
          if (ch.ystep !== undefined && !(ch.ystep > 0)) a.err("bước chia phải dương");
          if (ch.ymax !== undefined && !(ch.ymax > 0)) a.err("giá trị lớn nhất phải dương");
          ch.yaxisLine = st.line;
        }
        break;
      }

      // ---------- sơ đồ đoạn thẳng ----------
      case "tape": {
        // tape [unit u] [height h] [gap g]
        noName(); oneDiagram(a);
        const t = tapeState(st.line);
        for (;;) {
          if (a.kw("unit")) t.unit = a.num("độ dài một phần");
          else if (a.kw("height")) t.height = a.num("bề cao mỗi hàng");
          else if (a.kw("gap")) t.gap = a.num("khoảng cách giữa hai hàng");
          else break;
        }
        a.done();
        if (!(t.unit > 0 && t.height > 0 && t.gap > 0)) a.err("unit, height, gap phải dương");
        tape = t;
        break;
      }
      case "row": case "total": case "diff": {
        noName();
        if (!tape) a.err(`"${st.cmd}" phải đứng sau dòng "tape"`);
        const t = tape!;
        if (st.cmd === "row") {
          const r: TapeRow = { name: a.str('tên hàng, ví dụ "Số bé:"'), parts: a.num("số phần bằng nhau"), line: st.line };
          if (!Number.isInteger(r.parts) || r.parts < 1 || r.parts > 30) a.err("số phần phải là số nguyên từ 1 đến 30");
          for (;;) {
            if (a.kw("extra")) { r.extra = a.num("độ dài phần thêm (tính theo một phần)"); if (a.peek()?.t === "str") r.extraText = a.str("nhãn"); }
            else if (a.kw("less")) { r.less = a.num("độ dài phần bớt (tính theo một phần)"); if (a.peek()?.t === "str") r.lessText = a.str("nhãn"); }
            else if (a.kw("right")) r.right = a.str("chữ ghi bên phải hàng");
            else {
              const w = a.peekId()?.toLowerCase();
              if (w && FILL_STYLES.has(w)) { a.i++; r.fill = w as FillStyle; } else break;
            }
          }
          a.done();
          if (r.extra !== undefined && !(r.extra > 0)) a.err("phần thêm phải dương");
          if (r.less !== undefined && !(r.less > 0 && r.less < r.parts)) a.err("phần bớt phải dương và ngắn hơn hàng");
          if (r.extra && r.less) a.err("một hàng chỉ có phần thêm hoặc phần bớt");
          t.rows.push(r);
        } else if (st.cmd === "total") {
          if (t.total) a.err('đã có dòng "total"');
          t.total = a.str("chữ ghi ở ngoặc tổng"); a.done();
        } else {
          if (t.diff) a.err('đã có dòng "diff"');
          t.diff = a.str("chữ ghi phần hơn"); t.diffLine = st.line; a.done();
        }
        break;
      }

      // ---------- sơ đồ chuyển động ----------
      case "motion": {
        // motion [length L]
        noName(); oneDiagram(a);
        const m = motionState(st.line);
        if (a.kw("length")) m.length = a.num("độ dài vẽ quãng đường");
        a.done();
        if (!(m.length > 0)) a.err("độ dài phải dương");
        motion = m;
        break;
      }
      case "stop": case "mover": case "distance": {
        noName();
        if (!motion) a.err(`"${st.cmd}" phải đứng sau dòng "motion"`);
        const m = motion!;
        if (st.cmd === "stop") {
          const name = a.id("tên mốc"); const at = a.num("vị trí mốc (0 là đầu, 1 là cuối quãng đường)"); a.done();
          if (m.stops.some((s) => s.name === name)) a.err(`đã có mốc "${name}"`);
          if (m.stops.some((s) => Math.abs(s.at - at) < 1e-9)) a.err("hai mốc trùng vị trí");
          m.stops.push({ name, at, line: st.line });
        } else if (st.cmd === "mover") {
          const name = a.str('tên người hoặc xe, ví dụ "Xe máy"');
          if (!a.kw("from")) a.err('cần "from vị_trí", ví dụ mover "Ô tô" from 0 right');
          const from = a.num("vị trí xuất phát (0 đến 1)");
          const d = a.id('hướng đi ("left" hoặc "right")').toLowerCase();
          if (d !== "left" && d !== "right") a.err('hướng đi là "left" hoặc "right"');
          const text = a.peek()?.t === "str" ? a.str("vận tốc") : undefined;
          a.done();
          m.movers.push({ name, from, dir: d === "right" ? 1 : -1, text, line: st.line });
        } else {
          const p = a.id("mốc đầu"), q = a.id("mốc cuối"); const text = a.str('chữ ghi, ví dụ "120 km"'); a.done();
          m.distances.push({ a: p, b: q, text, line: st.line });
        }
        break;
      }

      default:
        a.err(`không có lệnh "${st.cmd}"`);
    }
  }
  if (chart) buildChart(chart, scene, (line, msg) => { throw new GeoError(line, msg); });
  if (tape) buildTape(tape, scene, (line, msg) => { throw new GeoError(line, msg); });
  if (motion) buildMotion(motion, scene, (line, msg) => { throw new GeoError(line, msg); });
  // Nhãn mặt phẳng: đặt sau cùng để tránh mọi điểm đã có, trong miếng mặt phẳng, gần một góc.
  for (const pl of planeLabels) {
    let at = pl.at;
    if (!at) {
      const c = centroid(pl.ring);
      const others = scene.points.map((q) => q.p);
      let bestScore = -Infinity;
      at = c;
      for (const cand of [c, ...pl.ring.map((q) => lerp(c, q, 0.6))]) {
        const sc = others.length ? Math.min(...others.map((q) => dist(q, cand))) : 0;
        if (sc > bestScore + 1e-9) { bestScore = sc; at = cand; }
      }
    }
    scene.texts.push({ k: "center", p: at, text: pl.text, italic: true });
  }
  resolveHidden(scene, segs3, solids, proj, [...pts3.values()]);
  runAudit(scene, audit, scaleFree, pts, pts3);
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
  as3: (n: string) => Vec3,
  isCircle: (n: string) => boolean,
  planeArg: (a: Args) => Plane,
  sphereArg: (a: Args) => Sphere,
): CheckResult {
  const kind = a.id("loại kiểm tra (collinear, parallel, perp, equal, angle, equalangle, concyclic, oncircle, concurrent, congruent, similar, tangent, coplanar, perpplane, parallelplane, onplane, onsphere)").toLowerCase();
  const P = (): Vec3 => as3(pid(a)[0]);
  const tol = 1e-6;
  let ok = false;
  let detail = "";
  const unit = (p: Vec3, q: Vec3): Vec3 => {
    if (dist3(p, q) < 1e-12) a.err("hai điểm trùng nhau");
    return norm3(sub3(q, p));
  };
  if (kind === "collinear") {
    const p = P(), q = P(), r = P(); a.done();
    const val = len3(cross3(sub3(q, p), sub3(r, p))) / Math.max(1, dist3(p, q) * dist3(p, r));
    ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
  } else if (kind === "parallel" || kind === "perp") {
    const p1 = P(), p2 = P(), q1 = P(), q2 = P(); a.done();
    const d1 = unit(p1, p2), d2 = unit(q1, q2);
    const val = kind === "parallel" ? len3(cross3(d1, d2)) : Math.abs(dot3(d1, d2));
    ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
  } else if (kind === "equal") {
    const p1 = P(), p2 = P(), q1 = P(), q2 = P(); a.done();
    const l1 = dist3(p1, p2), l2 = dist3(q1, q2);
    ok = Math.abs(l1 - l2) < tol * Math.max(1, l1); detail = `${fmt(l1)} và ${fmt(l2)}`;
  } else if (kind === "coplanar") {
    const p = P(), q = P(), r = P(), w = P(); a.done();
    const n = cross3(sub3(q, p), sub3(r, p));
    const val = Math.abs(dot3(n, sub3(w, p))) / Math.max(1, len3(n) * dist3(p, w));
    ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
  } else if (kind === "perpplane" || kind === "parallelplane") {
    // AB vuông góc / song song với mặt phẳng (CDE) hoặc mặt phẳng đã đặt tên
    const p1 = P(), p2 = P(); const pl = planeArg(a); a.done();
    const d = unit(p1, p2);
    const nn = pl.n;
    const val = kind === "perpplane" ? len3(cross3(d, nn)) : Math.abs(dot3(d, nn));
    ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
  } else if (kind === "onplane") {
    // check onplane A P: A thuộc mặt phẳng P (tên hoặc ba điểm)
    const p = P(); const pl = planeArg(a); a.done();
    const val = Math.abs(dot3(pl.n, p) - pl.d);
    ok = val < tol * Math.max(1, len3(p)); detail = `khoảng cách ${fmt(val)}`;
  } else if (kind === "onsphere") {
    const p = P(); const s = sphereArg(a); a.done();
    const dd = dist3(p, s.c);
    ok = Math.abs(dd - s.r) < tol * Math.max(1, s.r); detail = `cách tâm ${fmt(dd)}, bán kính ${fmt(s.r)}`;
  } else if (kind === "angle") {
    // check angle A B C d: góc ABC bằng d độ
    const p = P(), q = P(), r = P(); const deg = a.num("số đo góc (độ)"); a.done();
    const u = unit(q, p), w = unit(q, r);
    const val = (Math.acos(Math.max(-1, Math.min(1, dot3(u, w)))) * 180) / Math.PI;
    ok = Math.abs(val - deg) < 1e-6 * Math.max(1, deg); detail = `${fmt(val)}°`;
  } else if (kind === "equalangle") {
    const ang = (): number => { const p = P(), q = P(), r = P(); return Math.acos(Math.max(-1, Math.min(1, dot3(unit(q, p), unit(q, r))))); };
    const g1 = ang(), g2 = ang(); a.done();
    ok = Math.abs(g1 - g2) < 1e-8; detail = `${fmt((g1 * 180) / Math.PI)}° và ${fmt((g2 * 180) / Math.PI)}°`;
  } else if (kind === "concyclic") {
    // bốn điểm cùng nằm trên một đường tròn (trong mặt phẳng)
    const p = P(), q = P(), r = P(), w = P(); a.done();
    const O = circumcenter3(p, q, r);
    const R = dist3(O, p);
    const val = Math.abs(dist3(O, w) - R) / Math.max(1, R);
    ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
  } else if (kind === "concurrent") {
    // check concurrent A B C D E F: ba đường thẳng AB, CD, EF đồng quy (hình phẳng)
    const ps = [P(), P(), P(), P(), P(), P()]; a.done();
    if (ps.some((q) => Math.abs(q.z) > 1e-12)) a.err('"check concurrent" chỉ dùng cho hình phẳng');
    const q = ps.map((w) => v(w.x, w.y));
    for (let i = 0; i < 6; i += 2) if (dist(q[i], q[i + 1]) < 1e-12) a.err("hai điểm trùng nhau");
    const d1 = sub(q[1], q[0]), d2 = sub(q[3], q[2]), d3 = sub(q[5], q[4]);
    if (Math.abs(cross(norm(d1), norm(d2))) < 1e-9) {
      ok = false; detail = "hai đường thẳng đầu song song";
    } else {
      const X = intersectLines(q[0], d1, q[2], d2);
      const val = Math.abs(cross(norm(d3), sub(X, q[4]))) / Math.max(1, dist(X, q[4]));
      ok = val < tol; detail = `độ lệch ${val.toExponential(2)}`;
    }
  } else if (kind === "congruent" || kind === "similar") {
    // check congruent|similar A B C D E F: tam giác ABC bằng (đồng dạng với) tam giác DEF theo đúng thứ tự đỉnh
    const A = P(), B = P(), C = P(), D = P(), E = P(), F = P(); a.done();
    const s1 = [dist3(A, B), dist3(B, C), dist3(C, A)], s2 = [dist3(D, E), dist3(E, F), dist3(F, D)];
    if (s2.some((x) => x < 1e-12)) a.err("hai điểm trùng nhau");
    const area = (p: Vec3, q: Vec3, r: Vec3): number => len3(cross3(sub3(q, p), sub3(r, p)));
    if (area(A, B, C) < 1e-12 || area(D, E, F) < 1e-12) a.err("ba điểm thẳng hàng, không phải tam giác");
    const ks = s1.map((x, i) => x / s2[i]);
    if (kind === "congruent") {
      const val = Math.max(...s1.map((x, i) => Math.abs(x - s2[i]) / Math.max(1, x)));
      ok = val < tol; detail = `cạnh ${s1.map(fmt).join(", ")} và ${s2.map(fmt).join(", ")}`;
    } else {
      const val = (Math.max(...ks) - Math.min(...ks)) / Math.max(1, ks[0]);
      ok = val < tol; detail = `tỉ số ${ks.map(fmt).join(", ")}`;
    }
  } else if (kind === "tangent") {
    // check tangent A B c: đường thẳng AB tiếp xúc đường tròn c; check tangent c d: hai đường tròn tiếp xúc
    const first = a.peekId();
    if (first && isCircle(first)) {
      const c1 = getCircle(a), c2 = getCircle(a); a.done();
      const d = dist(c1.c, c2.c);
      const val = Math.min(Math.abs(d - (c1.r + c2.r)), Math.abs(d - Math.abs(c1.r - c2.r))) / Math.max(1, c1.r + c2.r);
      ok = val < tol && d > 1e-12;
      detail = ok ? (Math.abs(d - (c1.r + c2.r)) < Math.abs(d - Math.abs(c1.r - c2.r)) ? "tiếp xúc ngoài" : "tiếp xúc trong") : `độ lệch ${val.toExponential(2)}`;
    } else {
      const p = P(), q = P(); const c = getCircle(a); a.done();
      if (Math.abs(p.z) > 1e-12 || Math.abs(q.z) > 1e-12) a.err('"check tangent" chỉ dùng cho hình phẳng');
      const A = v(p.x, p.y), B = v(q.x, q.y);
      if (dist(A, B) < 1e-12) a.err("hai điểm trùng nhau");
      const dd = Math.abs(cross(norm(sub(B, A)), sub(c.c, A)));
      const val = Math.abs(dd - c.r) / Math.max(1, c.r);
      ok = val < tol; detail = `khoảng cách từ tâm ${fmt(dd)}, bán kính ${fmt(c.r)}`;
    }
  } else if (kind === "oncircle") {
    const [, p] = pid(a); const c = getCircle(a); a.done();
    const val = Math.abs(dist(p, c.c) - c.r);
    ok = val < tol * Math.max(1, c.r); detail = `độ lệch ${val.toExponential(2)}`;
  } else a.err(`không có kiểm tra "${kind}"`);
  return { line: a.st.line, text: a.st.text, ok, detail };
}

const fmt = (x: number): string => (Math.round(x * 1e4) / 1e4).toString();

const fmtNum = (x: number): string => {
  const r = Math.round(x * 1000) / 1000;
  return (Object.is(r, -0) ? 0 : r).toString().replace("-", "−");
};

function circumcenter3(A: Vec3, B: Vec3, C: Vec3): Vec3 {
  const a = sub3(A, C), b = sub3(B, C);
  const axb = cross3(a, b);
  const d = 2 * dot3(axb, axb);
  if (d < 1e-18) throw new Error("ba điểm thẳng hàng");
  const t = sub3(mul3(b, dot3(a, a)), mul3(a, dot3(b, b)));
  return add3(C, mul3(cross3(t, axb), 1 / d));
}

function scale3(ps: Vec3[]): number {
  if (ps.length === 0) return 1;
  let lo = v3(Infinity, Infinity, Infinity), hi = v3(-Infinity, -Infinity, -Infinity);
  for (const p of ps) {
    lo = v3(Math.min(lo.x, p.x), Math.min(lo.y, p.y), Math.min(lo.z, p.z));
    hi = v3(Math.max(hi.x, p.x), Math.max(hi.y, p.y), Math.max(hi.z, p.z));
  }
  return Math.max(1, len3(sub3(hi, lo)));
}

/**
 * Tách các nét trong không gian thành đoạn thấy (nét liền) và đoạn khuất (nét đứt).
 * Một điểm bị khuất khi tia từ nó hướng về người nhìn đi xuyên qua phần trong của một khối.
 */
function resolveHidden(
  scene: Scene,
  segs: { pts: Vec3[]; style: LineStyle; closed: boolean }[],
  solids: { cv?: Convex; sphere?: Sphere }[],
  proj: Projection,
  allPts: Vec3[],
): void {
  if (segs.length === 0) return;
  const sc = scale3([...allPts, ...segs.flatMap((s) => s.pts)]);
  const u = towardViewer(proj);
  const eps = 1e-9 * sc, tol = 1e-6 * sc;
  const hidden = (p: Vec3): boolean =>
    solids.some((so) => (so.cv ? insideLengthConvex(so.cv, p, u, eps) : insideLengthSphere(so.sphere!, p, u)) > tol);

  for (const sg of segs) {
    const seq = sg.closed ? [...sg.pts, sg.pts[0]] : sg.pts;
    if (sg.style.dashed || sg.style.solid || solids.length === 0) {
      scene.prims.push({ k: "poly", pts: seq.map((q) => project(proj, q)), closed: false, style: { ...sg.style, dashed: !!sg.style.dashed } });
      continue;
    }
    // Đi dọc đường gấp khúc, ghi các khúc cùng trạng thái
    const runs: { hid: boolean; pts: Vec3[] }[] = [];
    const pushPt = (hid: boolean, p: Vec3): void => {
      const last = runs[runs.length - 1];
      if (last && last.hid === hid) last.pts.push(p);
      else runs.push({ hid, pts: last ? [last.pts[last.pts.length - 1], p] : [p] });
    };
    for (let i = 0; i + 1 < seq.length; i++) {
      const a = seq[i], b = seq[i + 1];
      const L = dist3(a, b);
      if (L < 1e-12) continue;
      const n = Math.min(64, Math.max(1, Math.ceil(L / (sc / 160))));
      const stateAt = (t: number): boolean => hidden(lerp3(a, b, t));
      let prevT = 0;
      let prev = stateAt(0.5 / n);
      if (runs.length === 0) runs.push({ hid: prev, pts: [a] });
      else if (runs[runs.length - 1].hid !== prev) pushPt(prev, a);
      for (let k = 1; k < n; k++) {
        const t = (k + 0.5) / n;
        const cur = stateAt(t);
        if (cur !== prev) {
          // chia đôi để tìm chỗ chuyển trạng thái
          let lo = (k - 0.5) / n, hi = t;
          for (let it = 0; it < 30; it++) { const mid = (lo + hi) / 2; if (stateAt(mid) === prev) lo = mid; else hi = mid; }
          const x = lerp3(a, b, (lo + hi) / 2);
          pushPt(prev, x);
          runs.push({ hid: cur, pts: [x] });
          prev = cur;
        }
        prevT = t;
      }
      void prevT;
      pushPt(prev, b);
    }
    for (const r of runs) {
      if (r.pts.length < 2) continue;
      scene.prims.push({
        k: "poly", pts: r.pts.map((q) => project(proj, q)), closed: false,
        style: { ...sg.style, dashed: r.hid },
      });
    }
  }
}

/** Viết toạ độ điểm không gian, ví dụ (1; −2; 0). */
const fmtCoord3 = (p: Vec3): string => `(${fmtNum(p.x)}; ${fmtNum(p.y)}; ${fmtNum(p.z)})`;

/** Hướng (n, ne, e...) gần nhất với một vectơ trên hình (y hướng lên). */
function dirName(d: Vec): string {
  const names = ["e", "ne", "n", "nw", "w", "sw", "s", "se"];
  const k = Math.round(Math.atan2(d.y, d.x) / (Math.PI / 4));
  return names[((k % 8) + 8) % 8];
}

/** Hộp chữ nhật [lo, hi] dưới dạng khối lồi. */
function boxConvex(lo: Vec3, hi: Vec3): Convex {
  const c = (i: number, j: number, k: number): Vec3 => v3(i ? hi.x : lo.x, j ? hi.y : lo.y, k ? hi.z : lo.z);
  return convexFromFaces([
    [c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0)],
    [c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)],
    [c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)],
    [c(0, 1, 0), c(1, 1, 0), c(1, 1, 1), c(0, 1, 1)],
    [c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1)],
    [c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)],
  ]);
}

// ---------------- Tự kiểm logic hình ----------------
// Hình trong đề là một lời khẳng định: ký hiệu, nhãn và dáng hình không được nói điều đề không nói,
// cũng không được mâu thuẫn với số liệu. Chỉ ghi các lỗi (KHÔNG ĐẠT) vào scene.checks.

type AuditData = {
  equal: { line: number; n: number; segs: [string, string][] }[];
  right: { line: number; names: [string, string, string] }[];
  angle: { line: number; n: number; names: [string, string, string] }[];
  segLabels: { line: number; a: string; b: string; text: string }[];
  angLabels: { line: number; names: [string, string, string]; text: string }[];
  texts: { line: number; text: string }[];
};

const UNIT_M: Record<string, number> = { km: 1000, hm: 100, dam: 10, m: 1, dm: 0.1, cm: 0.01, mm: 0.001 };

/** Đọc nhãn độ dài kiểu "12 cm", "2,5 m", "1.200 m". Trả về giá trị (đổi ra mét nếu có đơn vị) và nhóm đơn vị. */
function parseLength(text: string): { val: number; unit: string; group: string } | null {
  const m = /^\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?\s*(km|hm|dam|dm|cm|mm|m)?\s*$/.exec(text);
  if (!m) return null;
  const val = Number(m[1].replace(/\./g, "") + (m[2] ? "." + m[2] : ""));
  if (!(val > 0)) return null;
  return m[3] ? { val: val * UNIT_M[m[3]], unit: m[3], group: "len" } : { val, unit: "", group: "none" };
}

function runAudit(scene: Scene, au: AuditData, scaleFree: boolean, pts: Map<string, PointInfo>, pts3: Map<string, Vec3>): void {
  const fail = (line: number, text: string, detail: string): void => { scene.checks.push({ line, text: `tự kiểm: ${text}`, ok: false, detail }); };
  const both3 = (ns: string[]): boolean => ns.every((n) => pts3.has(n));
  const P = (n: string): Vec => pts.get(n)!.p;
  const P3 = (n: string): Vec3 => pts3.get(n) ?? v3(P(n).x, P(n).y, 0);
  const segLen = (a: string, b: string): number => (both3([a, b]) ? dist3(P3(a), P3(b)) : dist(P(a), P(b)));
  const angDeg = (a: string, b: string, c: string): number => {
    const use3 = both3([a, b, c]);
    const u = use3 ? sub3(P3(a), P3(b)) : v3(P(a).x - P(b).x, P(a).y - P(b).y, 0);
    const w = use3 ? sub3(P3(c), P3(b)) : v3(P(c).x - P(b).x, P(c).y - P(b).y, 0);
    const cs = dot3(u, w) / Math.max(1e-12, len3(u) * len3(w));
    return (Math.acos(Math.max(-1, Math.min(1, cs))) * 180) / Math.PI;
  };
  const visible = (n: string): boolean => { const i = pts.get(n)!; return i.label || i.dot; };
  const nameAt = (q: Vec): string => {
    let best = "";
    for (const i of pts.values()) if (dist(i.p, q) < 1e-7 && (best === "" || visible(i.name))) best = i.name;
    return best;
  };

  // 1) Cùng số gạch thì phải bằng nhau
  const byN = new Map<number, { line: number; a: string; b: string; L: number }[]>();
  for (const e of au.equal) for (const [a, b] of e.segs) {
    const g = byN.get(e.n) ?? []; g.push({ line: e.line, a, b, L: segLen(a, b) }); byN.set(e.n, g);
  }
  for (const [n, g] of byN) {
    const ref = g[0];
    for (const s of g.slice(1)) {
      if (Math.abs(s.L - ref.L) > 1e-6 * Math.max(1, ref.L)) {
        fail(s.line, `ký hiệu ${n} gạch trên ${s.a}${s.b}`, `${s.a}${s.b} = ${vn(s.L)} nhưng ${ref.a}${ref.b} = ${vn(ref.L)}; các đoạn cùng số gạch phải bằng nhau`);
      }
    }
  }

  // 2) Ký hiệu đặt lên một phần đoạn thẳng mà điểm chia bị ẩn: người đọc sẽ hiểu dấu thuộc cả đoạn nhìn thấy
  const edges: [Vec, Vec][] = [];
  const vertices: Vec[] = [];
  for (const pr of scene.prims) if (pr.k === "poly") {
    vertices.push(...pr.pts);
    const m = pr.pts.length;
    for (let i = 0; i + 1 < m + (pr.closed ? 1 : 0); i++) edges.push([pr.pts[i], pr.pts[(i + 1) % m]]);
  }
  const reported = new Set<string>();
  for (const e of au.equal) for (const [a, b] of e.segs) {
    if (both3([a, b]) || (visible(a) && visible(b))) continue;
    const p = P(a), q = P(b);
    const edge = edges.find(([u, w]) => onSeg(p, u, w) && onSeg(q, u, w));
    if (!edge) continue;
    const [U, W] = edge, d = sub(W, U), L2 = dot(d, d);
    const tOf = (x: Vec): number => dot(sub(x, U), d) / L2;
    const brk = [0, 1];
    for (const i of pts.values()) if (visible(i.name) && onSeg(i.p, U, W)) brk.push(tOf(i.p));
    for (const x of vertices) if (onSeg(x, U, W)) brk.push(tOf(x));
    const t0 = Math.min(tOf(p), tOf(q)), t1 = Math.max(tOf(p), tOf(q));
    const s0 = Math.max(...brk.filter((t) => t <= t0 + 1e-9));
    const s1 = Math.min(...brk.filter((t) => t >= t1 - 1e-9));
    const key = `${e.n}:${vn(U.x)},${vn(U.y)},${vn(W.x)},${vn(W.y)}:${vn(s0)}-${vn(s1)}`;
    if (reported.has(key)) continue;
    // các đoạn cùng số gạch nằm trên cạnh này
    const iv: [number, number][] = [];
    for (const f of au.equal) if (f.n === e.n) for (const [c, dn] of f.segs) {
      if (both3([c, dn]) || !onSeg(P(c), U, W) || !onSeg(P(dn), U, W)) continue;
      const x0 = Math.min(tOf(P(c)), tOf(P(dn))), x1 = Math.max(tOf(P(c)), tOf(P(dn)));
      iv.push([x0, x1]);
    }
    iv.sort((x, y) => x[0] - y[0]);
    let reach = s0;
    for (const [x0, x1] of iv) if (x0 <= reach + 1e-9 && x1 > reach) reach = x1;
    if (reach < s1 - 1e-9) {
      reported.add(key);
      const hid = [a, b].filter((n) => !visible(n)).join(", ");
      let X = nameAt(lerp(U, W, s0)), Y = nameAt(lerp(U, W, s1));
      if (tOf(p) > tOf(q)) [X, Y] = [Y, X];
      const whole = X && Y ? `${X}${Y}` : "chứa nó";
      fail(e.line, `ký hiệu bằng nhau trên ${a}${b}`, `điểm ${hid} không hiện trên hình nên người đọc thấy dấu thuộc cả đoạn ${whole}; đánh dấu đủ các phần của đoạn ${whole} hoặc hiện tên điểm ${hid}`);
    }
  }

  // 3) Ký hiệu góc vuông phải đặt ở góc vuông thật
  for (const r of au.right) {
    const deg = angDeg(...r.names);
    if (Math.abs(deg - 90) > 1e-4) fail(r.line, `ký hiệu góc vuông tại ${r.names[1]}`, `góc ${r.names.join("")} = ${vn(deg, 2)}°, không phải góc vuông`);
  }

  // 4) Cùng số cung thì hai góc phải bằng nhau
  const angN = new Map<number, { line: number; names: string[]; deg: number }[]>();
  for (const r of au.angle) { const g = angN.get(r.n) ?? []; g.push({ line: r.line, names: r.names, deg: angDeg(...r.names) }); angN.set(r.n, g); }
  for (const [n, g] of angN) for (const s of g.slice(1)) {
    if (Math.abs(s.deg - g[0].deg) > 1e-4) fail(s.line, `ký hiệu ${n} cung ở góc ${s.names.join("")}`, `góc ${s.names.join("")} = ${vn(s.deg, 2)}° nhưng góc ${g[0].names.join("")} = ${vn(g[0].deg, 2)}°; các góc cùng số cung phải bằng nhau`);
  }

  // 5) Góc gần vuông mà không vuông: hình nói một điều đề không nói
  const rightAt = (a: string, b: string, c: string): boolean =>
    au.right.some((r) => r.names[1] === b && new Set([r.names[0], r.names[2]]).size === 2 && [a, c].every((x) => r.names[0] === x || r.names[2] === x));
  const seen = new Set<string>();
  for (const pg of scene.polygons) {
    if (pg.names.some((n) => pts3.has(n))) continue;
    const m = pg.names.length;
    for (let i = 0; i < m; i++) {
      const a = pg.names[(i - 1 + m) % m], b = pg.names[i], c = pg.names[(i + 1) % m];
      const key = [b, ...[a, c].sort()].join(" ");
      if (seen.has(key)) continue; seen.add(key);
      const deg = angDeg(a, b, c);
      const off = Math.abs(deg - 90);
      if (off > 0.05 && off < 4 && !rightAt(a, b, c)) {
        fail(pts.get(b)!.line, `góc ${a}${b}${c} = ${vn(deg, 1)}° trông như góc vuông`, "đề không cho góc vuông thì vẽ lệch rõ hơn (cách 90° ít nhất 4°); nếu đúng là góc vuông thì sửa số liệu và đánh dấu góc vuông");
      }
    }
  }

  // 6) Nhãn số đo phải khớp tỉ lệ hình (trừ khi khai báo scale free)
  if (!scaleFree) {
    for (const group of ["len", "none"]) {
      const items = au.segLabels.map((l) => ({ l, v: parseLength(l.text) })).filter((x) => x.v && x.v.group === group)
        .map((x) => ({ ...x, r: x.v!.val / Math.max(1e-12, segLen(x.l.a, x.l.b)) }));
      if (items.length < 2) continue;
      const rs = items.map((x) => x.r).sort((x, y) => x - y);
      const med = items.length === 2 ? items[0].r : rs[Math.floor((rs.length - 1) / 2)];
      for (const x of items) {
        if (Math.abs(x.r / med - 1) <= 0.03) continue;
        const k = x.v!.unit ? UNIT_M[x.v!.unit] : 1;
        const want = (segLen(x.l.a, x.l.b) * med) / k;
        fail(x.l.line, `nhãn ${x.l.a}${x.l.b} "${x.l.text}" không khớp tỉ lệ hình`,
          `theo các nhãn khác, ${x.l.a}${x.l.b} trên hình ứng với khoảng ${vn(want, 2)}${x.v!.unit ? " " + x.v!.unit : ""}; sửa số liệu cho đúng, hoặc thêm "scale free" nếu hình cố ý không theo tỉ lệ`);
      }
    }
    for (const l of au.angLabels) {
      const m = /^\s*(\d+(?:,\d+)?)\s*°\s*$/.exec(l.text);
      if (!m) continue;
      const want = Number(m[1].replace(",", ".")), deg = angDeg(...l.names);
      if (Math.abs(deg - want) > 1.5) fail(l.line, `nhãn góc ${l.names.join("")} "${l.text}"`, `góc vẽ ra bằng ${vn(deg, 1)}°; sửa số liệu, hoặc thêm "scale free" nếu hình cố ý không theo tỉ lệ`);
    }
  }

  // 7) Số thập phân viết dấu phẩy
  for (const t of au.texts) {
    if (/\d\.(\d{1,2}|\d{4,})(?!\d)/.test(t.text)) fail(t.line, `nhãn "${t.text}" dùng dấu chấm thập phân`, "sách Việt Nam viết dấu phẩy, ví dụ 2,5 cm");
  }
}
