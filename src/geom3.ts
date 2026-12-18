// Hình học không gian: vectơ 3 chiều, phép chiếu song song kiểu SGK, khối lồi và phép thử nét khuất.
// Quy ước trục: x sang phải, y hướng vào trong trang (ra sau), z hướng lên.

import { type Vec, v } from "./geom.ts";

export type Vec3 = { x: number; y: number; z: number };

export const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const add3 = (a: Vec3, b: Vec3): Vec3 => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub3 = (a: Vec3, b: Vec3): Vec3 => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul3 = (a: Vec3, k: number): Vec3 => v3(a.x * k, a.y * k, a.z * k);
export const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross3 = (a: Vec3, b: Vec3): Vec3 =>
  v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len3 = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const dist3 = (a: Vec3, b: Vec3): number => len3(sub3(a, b));
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => add3(a, mul3(sub3(b, a), t));
export const norm3 = (a: Vec3): Vec3 => {
  const l = len3(a);
  if (l < 1e-12) throw new Error("vectơ không");
  return mul3(a, 1 / l);
};
export const centroid3 = (ps: Vec3[]): Vec3 => mul3(ps.reduce(add3, v3(0, 0, 0)), 1 / ps.length);

/** Phép chiếu song song (chiếu xiên) như hình biểu diễn trong SGK. */
/**
 * Phép chiếu song song kiểu sách giáo khoa.
 * Mặc định: trục x sang phải, trục y hướng vào trong trang, trục z hướng lên.
 * oxyz: quy ước hệ toạ độ Oxyz lớp 12, trục x hướng ra phía người nhìn (chéo xuống bên trái), trục y sang phải, trục z hướng lên.
 */
export type Projection = { kind: "oblique"; angleDeg: number; ratio: number; oxyz?: boolean };

export const defaultProjection = (): Projection => ({ kind: "oblique", angleDeg: 45, ratio: 0.5 });

/** Đổi toạ độ Oxyz sang hệ dựng hình mặc định (phải, vào trong, lên). */
const toStd = (pr: Projection, p: Vec3): Vec3 => (pr.oxyz ? v3(p.y, -p.x, p.z) : p);

export function project(pr: Projection, p: Vec3): Vec {
  const a = (pr.angleDeg * Math.PI) / 180;
  const q = toStd(pr, p);
  return v(q.x + pr.ratio * q.y * Math.cos(a), q.z + pr.ratio * q.y * Math.sin(a));
}

/** Hướng từ một điểm về phía người nhìn (mọi điểm trên tia này chiếu về cùng một điểm). */
export function towardViewer(pr: Projection): Vec3 {
  const a = (pr.angleDeg * Math.PI) / 180;
  const u = norm3(v3(pr.ratio * Math.cos(a), -1, pr.ratio * Math.sin(a)));
  return pr.oxyz ? v3(-u.y, u.x, u.z) : u;
}

/** Mặt phẳng n·x = d. */
export type Plane = { n: Vec3; d: number };

export function planeOf(a: Vec3, b: Vec3, c: Vec3): Plane {
  const n = cross3(sub3(b, a), sub3(c, a));
  if (len3(n) < 1e-12) throw new Error("ba điểm thẳng hàng, không xác định mặt phẳng");
  const u = norm3(n);
  return { n: u, d: dot3(u, a) };
}

export function footOnPlane(p: Vec3, pl: Plane): Vec3 {
  return sub3(p, mul3(pl.n, dot3(pl.n, p) - pl.d));
}

export function meetLinePlane(p: Vec3, q: Vec3, pl: Plane): Vec3 {
  const u = sub3(q, p);
  const den = dot3(pl.n, u);
  if (Math.abs(den) < 1e-12 * Math.max(1, len3(u))) throw new Error("đường thẳng song song với mặt phẳng");
  return add3(p, mul3(u, (pl.d - dot3(pl.n, p)) / den));
}

export function footOnLine3(p: Vec3, a: Vec3, b: Vec3): Vec3 {
  const u = sub3(b, a);
  const L2 = dot3(u, u);
  if (L2 < 1e-18) throw new Error("hai điểm trùng nhau");
  return add3(a, mul3(u, dot3(sub3(p, a), u) / L2));
}

/** Giao điểm hai đường thẳng AB và CD trong không gian (phải cắt nhau). */
export function intersectLines3(a: Vec3, b: Vec3, c: Vec3, d: Vec3): Vec3 {
  const u = sub3(b, a), w = sub3(d, c), r = sub3(c, a);
  const n = cross3(u, w);
  const nn = dot3(n, n);
  if (nn < 1e-18 * Math.max(1, dot3(u, u) * dot3(w, w))) throw new Error("hai đường thẳng song song, không có giao điểm");
  const scale = Math.max(1, len3(u), len3(w), len3(r));
  if (Math.abs(dot3(r, n)) / Math.sqrt(nn) > 1e-7 * scale) throw new Error("hai đường thẳng chéo nhau, không cắt nhau");
  const t = dot3(cross3(r, w), n) / nn;
  return add3(a, mul3(u, t));
}

/** Khối đa diện lồi: tập nửa không gian n·x <= d (n hướng ra ngoài) cùng danh sách cạnh. */
export type Convex = { planes: Plane[]; edges: [Vec3, Vec3][]; vertices: Vec3[] };

/** Dựng khối lồi từ các mặt (mỗi mặt là danh sách đỉnh), pháp tuyến tự quay ra ngoài. */
export function convexFromFaces(faces: Vec3[][]): Convex {
  const vertices: Vec3[] = [];
  for (const f of faces) for (const p of f) if (!vertices.some((q) => dist3(p, q) < 1e-9)) vertices.push(p);
  const c = centroid3(vertices);
  const planes: Plane[] = [];
  for (const f of faces) {
    let pl = planeOf(f[0], f[1], f[2]);
    if (dot3(pl.n, c) > pl.d) pl = { n: mul3(pl.n, -1), d: -pl.d };
    planes.push(pl);
  }
  const edges: [Vec3, Vec3][] = [];
  for (const f of faces) {
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      if (!edges.some(([p, q]) => (dist3(p, a) < 1e-9 && dist3(q, b) < 1e-9) || (dist3(p, b) < 1e-9 && dist3(q, a) < 1e-9))) {
        edges.push([a, b]);
      }
    }
  }
  return { planes, edges, vertices };
}

/** Độ dài đoạn tia p + t·u (t >= 0) nằm trong khối lồi. */
export function insideLengthConvex(cv: Convex, p: Vec3, u: Vec3, eps: number): number {
  let t0 = 0, t1 = Infinity;
  for (const pl of cv.planes) {
    const num = pl.d - dot3(pl.n, p);
    const den = dot3(pl.n, u);
    if (Math.abs(den) < 1e-12) { if (num < -eps) return 0; continue; }
    const t = num / den;
    if (den > 0) t1 = Math.min(t1, t); else t0 = Math.max(t0, t);
    if (t1 < t0) return 0;
  }
  return Number.isFinite(t1) ? Math.max(0, t1 - t0) : Infinity;
}

export type Sphere = { c: Vec3; r: number };

export function insideLengthSphere(s: Sphere, p: Vec3, u: Vec3): number {
  let m = sub3(p, s.c);
  // Điểm nằm sát mặt cầu (ví dụ trên đa giác xấp xỉ đường tròn lớn) được đưa hẳn lên mặt cầu,
  // để nửa trước không bị coi là khuất do sai số dây cung.
  const lm = len3(m);
  if (lm > 0 && Math.abs(lm - s.r) < 2e-3 * s.r) m = mul3(m, s.r / lm);
  const b = dot3(m, u), c = dot3(m, m) - s.r * s.r;
  const disc = b * b - c;
  if (disc <= 0) return 0;
  const sq = Math.sqrt(disc);
  const t0 = Math.max(0, -b - sq), t1 = -b + sq;
  return Math.max(0, t1 - t0);
}

/** Đường tròn nằm ngang (song song mặt đáy) tâm c bán kính r, lấy mẫu n điểm. */
export function horizontalCircle(c: Vec3, r: number, n = 96): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n;
    out.push(v3(c.x + r * Math.cos(t), c.y + r * Math.sin(t), c.z));
  }
  return out;
}

/** Giao của mặt phẳng với khối lồi: đa giác thiết diện (đỉnh theo thứ tự vòng). */
export function sectionPolygon(cv: Convex, pl: Plane, eps: number): Vec3[] {
  const pts: Vec3[] = [];
  const push = (p: Vec3): void => { if (!pts.some((q) => dist3(p, q) < eps * 10)) pts.push(p); };
  for (const [a, b] of cv.edges) {
    const da = dot3(pl.n, a) - pl.d, db = dot3(pl.n, b) - pl.d;
    if (Math.abs(da) <= eps) push(a);
    if (Math.abs(db) <= eps) push(b);
    if ((da < -eps && db > eps) || (da > eps && db < -eps)) push(lerp3(a, b, da / (da - db)));
  }
  if (pts.length < 3) return [];
  const c = centroid3(pts);
  const e1 = norm3(sub3(pts[0], c));
  const e2 = cross3(pl.n, e1);
  return pts
    .map((p) => ({ p, a: Math.atan2(dot3(sub3(p, c), e2), dot3(sub3(p, c), e1)) }))
    .sort((x, y) => x.a - y.a)
    .map((x) => x.p);
}

export function containsPoint(cv: Convex, p: Vec3, eps: number): boolean {
  return cv.planes.every((pl) => dot3(pl.n, p) - pl.d <= eps);
}
