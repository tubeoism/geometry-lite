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
