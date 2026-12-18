// Đọc phương trình mặt phẳng và mặt cầu viết theo thói quen sách giáo khoa:
//   "2x - y + 3z - 6 = 0", "x + y = 2", "z = 3",
//   "(x - 1)^2 + (y + 2)^2 + z^2 = 9", "x² + y² + z² - 2x + 4y - 4 = 0".
// Dấu phẩy thập phân (1,5) và dấu trừ dài (−) đều được.

export type Quadric = { q: number; x: number; y: number; z: number; c: number };

const NUM = String.raw`(?:\d+(?:\.\d+)?|\.\d+)(?:\/(?:\d+(?:\.\d+)?))?`;
const toNum = (s: string): number => {
  const [a, b] = s.split("/");
  return b === undefined ? Number(a) : Number(a) / Number(b);
};

/** Tách vế thành các hạng tử có dấu, không tách bên trong ngoặc. */
function terms(side: string): string[] {
  const out: string[] = [];
  let cur = "", depth = 0;
  for (let i = 0; i < side.length; i++) {
    const ch = side[i];
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if ((ch === "+" || ch === "-") && depth === 0 && cur !== "" && !/[*\/^]$/.test(cur)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  if (cur !== "") out.push(cur);
  return out;
}

function addTerm(acc: Quadric & { qx: number; qy: number; qz: number }, raw: string): void {
  let t = raw, sign = 1;
  while (t.startsWith("+") || t.startsWith("-")) { if (t[0] === "-") sign = -sign; t = t.slice(1); }
  let coef = 1;
  const m = new RegExp(`^(${NUM})\\*?`).exec(t);
  if (m) { coef = toNum(m[1]); t = t.slice(m[0].length); }
  coef *= sign;
  if (t === "") { acc.c += coef; return; }
  let mm = /^([xyz])(?:\^2)$/.exec(t);
  if (mm) { (acc as Record<string, number>)["q" + mm[1]] += coef; return; }
  mm = new RegExp(`^([xyz])\\/(${NUM})$`).exec(t);
  if (mm) { (acc as Record<string, number>)[mm[1]] += coef / toNum(mm[2]); return; }
  mm = /^([xyz])$/.exec(t);
  if (mm) { (acc as Record<string, number>)[mm[1]] += coef; return; }
  mm = new RegExp(`^\\(([xyz])([+-])(${NUM})\\)\\^2$`).exec(t);
  if (mm) {
    const v = mm[1], k = (mm[2] === "-" ? -1 : 1) * toNum(mm[3]);
    (acc as Record<string, number>)["q" + v] += coef;
    (acc as Record<string, number>)[v] += 2 * k * coef;
    acc.c += k * k * coef;
    return;
  }
  throw new Error(`không hiểu hạng tử "${raw}"`);
}

/** Đưa phương trình về dạng q(x² + y² + z²) + ax + by + cz + d = 0. */
export function parseEquation(src: string): Quadric {
  const s = src.replace(/\s+/g, "").replace(/[−–]/g, "-").replace(/²/g, "^2").replace(/(\d),(\d)/g, "$1.$2").toLowerCase();
  const parts = s.split("=");
  if (parts.length !== 2 || parts[0] === "" || parts[1] === "") throw new Error("phương trình phải có đúng một dấu =");
  const acc = { q: 0, x: 0, y: 0, z: 0, c: 0, qx: 0, qy: 0, qz: 0 };
  parts.forEach((side, i) => {
    const before = { ...acc };
    for (const t of terms(side)) addTerm(acc, t);
    if (i === 1) for (const k of ["x", "y", "z", "c", "qx", "qy", "qz"] as const) acc[k] = before[k] - (acc[k] - before[k]);
  });
  const eps = 1e-12;
  if (Math.abs(acc.qx - acc.qy) > eps || Math.abs(acc.qx - acc.qz) > eps) throw new Error("hệ số của x², y², z² phải bằng nhau (mặt cầu)");
  return { q: acc.qx, x: acc.x, y: acc.y, z: acc.z, c: acc.c };
}
