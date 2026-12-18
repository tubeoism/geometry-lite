// Phép toán vector 2D dùng chung. Toạ độ toán học: trục y hướng lên.

export type Vec = { x: number; y: number };

export const EPS = 1e-9;

export const v = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => v(a.x + b.x, a.y + b.y);
export const sub = (a: Vec, b: Vec): Vec => v(a.x - b.x, a.y - b.y);
export const mul = (a: Vec, k: number): Vec => v(a.x * k, a.y * k);
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;
export const len = (a: Vec): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec): number => len(sub(a, b));
export const lerp = (a: Vec, b: Vec, t: number): Vec => add(a, mul(sub(b, a), t));
export const norm = (a: Vec): Vec => {
  const l = len(a);
  return l < EPS ? v(0, 0) : mul(a, 1 / l);
};
export const perpL = (a: Vec): Vec => v(-a.y, a.x);
export const angleOf = (a: Vec): number => Math.atan2(a.y, a.x);
export const fromAngle = (t: number, r = 1): Vec => v(Math.cos(t) * r, Math.sin(t) * r);

/** Chân đường vuông góc hạ từ P xuống đường thẳng AB. */
export function foot(p: Vec, a: Vec, b: Vec): Vec {
  const d = sub(b, a);
  const dd = dot(d, d);
  if (dd < EPS) throw new Error("hai điểm xác định đường thẳng trùng nhau");
  return add(a, mul(d, dot(sub(p, a), d) / dd));
}

/** Giao điểm hai đường thẳng (p1 + t·d1) và (p2 + s·d2). */
export function intersectLines(p1: Vec, d1: Vec, p2: Vec, d2: Vec): Vec {
  const den = cross(d1, d2);
  if (Math.abs(den) < EPS * Math.max(1, len(d1) * len(d2))) {
    throw new Error("hai đường thẳng song song hoặc trùng nhau, không có giao điểm");
  }
  const t = cross(sub(p2, p1), d2) / den;
  return add(p1, mul(d1, t));
}

/** Giao điểm đường thẳng (p + t·d) với đường tròn (c, r), sắp theo t tăng dần. */
export function intersectLineCircle(p: Vec, d: Vec, c: Vec, r: number): Vec[] {
  const f = sub(p, c);
  const A = dot(d, d);
  const B = 2 * dot(f, d);
  const C = dot(f, f) - r * r;
  const disc = B * B - 4 * A * C;
  if (disc < -EPS) return [];
  const s = Math.sqrt(Math.max(0, disc));
  const t1 = (-B - s) / (2 * A);
  const t2 = (-B + s) / (2 * A);
  return disc < EPS ? [add(p, mul(d, t1))] : [add(p, mul(d, t1)), add(p, mul(d, t2))];
}

/** Góc ngược chiều kim đồng hồ đi từ a0 tới a1, trong [0, 2π). */
export function ccwSpan(a0: number, a1: number): number {
  let s = a1 - a0;
  while (s < 0) s += 2 * Math.PI;
  while (s >= 2 * Math.PI) s -= 2 * Math.PI;
  return s;
}

/** Lấy mẫu cung tròn tâm c, bán kính r, từ góc a0 quay ngược chiều kim đồng hồ một góc span. */
export function sampleArc(c: Vec, r: number, a0: number, span: number, step = Math.PI / 90): Vec[] {
  const n = Math.max(2, Math.ceil(span / step));
  const pts: Vec[] = [];
  for (let i = 0; i <= n; i++) pts.push(add(c, fromAngle(a0 + (span * i) / n, r)));
  return pts;
}

export function centroid(pts: Vec[]): Vec {
  if (pts.length === 0) return v(0, 0);
  let x = 0, y = 0;
  for (const p of pts) { x += p.x; y += p.y; }
  return v(x / pts.length, y / pts.length);
}

/** Diện tích có dấu (dương nếu các đỉnh đi ngược chiều kim đồng hồ). */
export function signedArea(pts: Vec[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) s += cross(pts[i], pts[(i + 1) % pts.length]);
  return s / 2;
}

/** Giao hai đường tròn. Điểm thứ nhất nằm bên trái hướng c1 → c2, điểm thứ hai bên phải. */
export function intersectCircles(c1: Vec, r1: number, c2: Vec, r2: number): Vec[] {
  const d = dist(c1, c2);
  if (d < EPS) return [];
  if (d > r1 + r2 + EPS * Math.max(1, d) || d < Math.abs(r1 - r2) - EPS * Math.max(1, d)) return [];
  const e = mul(sub(c2, c1), 1 / d);
  const x = (d * d + r1 * r1 - r2 * r2) / (2 * d);
  const h = Math.sqrt(Math.max(0, r1 * r1 - x * x));
  const m = add(c1, mul(e, x));
  return h < EPS ? [m] : [add(m, mul(perpL(e), h)), sub(m, mul(perpL(e), h))];
}

/** Xoay p quanh o một góc t (radian, ngược chiều kim đồng hồ). */
export function rotateAround(p: Vec, o: Vec, t: number): Vec {
  const q = sub(p, o), c = Math.cos(t), s = Math.sin(t);
  return add(o, v(q.x * c - q.y * s, q.x * s + q.y * c));
}

/**
 * Tiếp tuyến chung của hai đường tròn. Trả về hai tiếp điểm [T trên đường tròn 1, U trên đường tròn 2].
 * side = 1: phía bên trái hướng c1 → c2, side = 2: bên phải.
 */
export function commonTangent(c1: Vec, r1: number, c2: Vec, r2: number, inner: boolean, side: 1 | 2): [Vec, Vec] {
  const d = dist(c1, c2);
  if (d < EPS) throw new Error("hai đường tròn đồng tâm, không có tiếp tuyến chung");
  const k = (inner ? r1 + r2 : r1 - r2) / d;
  if (Math.abs(k) > 1 + 1e-9) {
    throw new Error(inner ? "hai đường tròn cắt nhau hoặc lồng nhau, không có tiếp tuyến chung trong" : "đường tròn này nằm trong đường tròn kia, không có tiếp tuyến chung ngoài");
  }
  const phi = Math.acos(Math.max(-1, Math.min(1, k)));
  const e = norm(sub(c2, c1));
  const n = rotateAround(e, v(0, 0), side === 1 ? phi : -phi);
  return [add(c1, mul(n, r1)), inner ? sub(c2, mul(n, r2)) : add(c2, mul(n, r2))];
}
