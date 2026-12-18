import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, run, renderSource, toPng, GeoError } from "../src/index.ts";
import { foot, intersectLines, intersectLineCircle, v } from "../src/geom.ts";

const here = dirname(fileURLToPath(import.meta.url));
const examplesDir = join(here, "..", "examples");
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const pt = (src: string, name: string) => {
  const p = run(src).points.find((q) => q.name === name);
  assert.ok(p, `không có điểm ${name}`);
  return p.p;
};

test("parser: tách lệnh theo dòng, dấu ; và bỏ chú thích", () => {
  const plan = parse("A = (0, 0) # gốc\nB = (4, 0); C = (0, 3)\n\n# chỉ chú thích");
  assert.equal(plan.version, 1);
  assert.deepEqual(plan.statements.map((s) => [s.line, s.name, s.cmd]), [
    [1, "A", "point"], [2, "B", "point"], [2, "C", "point"],
  ]);
});

test("parser: dấu # trong chuỗi không bị coi là chú thích", () => {
  const plan = parse('A = (0,0); B = (1,0)\nlabel A B "#1"');
  const st = plan.statements.at(-1)!;
  assert.equal(st.cmd, "label");
  assert.deepEqual(st.args.at(-1), { t: "str", v: "#1" });
});

test("parser: nhận phân số", () => {
  const st = parse("M = on A B 1/3").statements[0];
  const num = st.args.find((t) => t.t === "num");
  assert.ok(num && num.t === "num");
  near(num.v, 1 / 3);
});

test("lỗi báo đúng số dòng", () => {
  assert.throws(() => run("A = (0,0)\nB = (1,0)\nseg A Z"), (e: unknown) => e instanceof GeoError && e.line === 3);
  assert.throws(() => parse('label A B "chưa đóng'), (e: unknown) => e instanceof GeoError && e.line === 1);
});

test("không cho định nghĩa lại một tên", () => {
  assert.throws(() => run("A = (0,0)\nA = (1,1)"), GeoError);
});

test("hình học cơ bản: chân đường vuông góc, giao điểm", () => {
  const h = foot(v(2, 5), v(0, 0), v(4, 0));
  near(h.x, 2); near(h.y, 0);
  const x = intersectLines(v(0, 0), v(1, 1), v(0, 4), v(1, -1));
  near(x.x, 2); near(x.y, 2);
  assert.throws(() => intersectLines(v(0, 0), v(1, 0), v(0, 1), v(2, 0)));
  const hits = intersectLineCircle(v(-5, 0), v(1, 0), v(0, 0), 3);
  assert.equal(hits.length, 2);
  near(Math.abs(hits[0].x), 3);
});

test("rect: A trên trái, đi theo chiều kim đồng hồ, đúng kích thước", () => {
  const src = "rect A B C D size 12 8";
  const [A, B, C, D] = ["A", "B", "C", "D"].map((n) => pt(src, n));
  near(B.x - A.x, 12); near(A.y - D.y, 8);
  near(C.x, B.x); near(C.y, D.y);
});

test("midpoint, foot, intersect", () => {
  const src = "rect A B C D size 12 8\nM = midpoint B C\nH = foot A D C\nO = intersect A C B D";
  const [A, B, C, M, H, O] = ["A", "B", "C", "M", "H", "O"].map((n) => pt(src, n));
  near(M.x, (B.x + C.x) / 2); near(M.y, (B.y + C.y) / 2);
  near(H.x, A.x);
  near(O.x, (A.x + C.x) / 2); near(O.y, (A.y + C.y) / 2);
});

test("check: đạt và không đạt", () => {
  const ok = run("triangle A B C base 10 height 7\nM = midpoint A B\nN = midpoint A C\ncheck parallel M N B C");
  assert.ok(ok.checks.every((c) => c.ok));
  const bad = run("triangle A B C base 10 height 7\nM = midpoint A B\nN = midpoint A C\ncheck equal M N B C");
  assert.equal(bad.checks[0].ok, false);
  assert.equal(bad.checks[0].line, 4);
});

test("SVG: có kích thước cm, có nhãn điểm và nhãn độ dài", () => {
  const r = renderSource('rect A B C D size 12 8\nlabel A B "12 cm"');
  assert.match(r.svg, /^<svg[^>]*width="[\d.]+cm"[^>]*height="[\d.]+cm"/);
  assert.match(r.svg, />A</);
  assert.match(r.svg, />12 cm</);
  assert.ok(r.widthCm > 0 && r.heightCm > 0);
});

test("SVG: cùng đầu vào cho cùng đầu ra", () => {
  const src = readFileSync(join(examplesDir, "05-hinh-vuong-quat.geo"), "utf8");
  assert.equal(renderSource(src).svg, renderSource(src).svg);
});

test("mọi hình mẫu đều vẽ được và qua hết các phép kiểm tra", () => {
  const files = readdirSync(examplesDir).filter((f) => f.endsWith(".geo"));
  assert.ok(files.length >= 10);
  for (const f of files) {
    const src = readFileSync(join(examplesDir, f), "utf8");
    const scene = run(src);
    for (const c of scene.checks) assert.ok(c.ok, `${f}: ${c.text} (${c.detail})`);
    const { svg } = renderSource(src);
    assert.ok(svg.includes("</svg>"), f);
    assert.ok(!svg.includes("NaN"), `${f} có toạ độ NaN`);
  }
});

test("PNG: đúng chữ ký, đúng số điểm ảnh và ghi 300 dpi", () => {
  const r = renderSource("rect A B C D size 12 8");
  const png = toPng(r, { dpi: 300 });
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const widthPx = png.readUInt32BE(16);
  near(widthPx, Math.round((r.widthCm / 2.54) * 300), 1);
  const i = png.indexOf("pHYs");
  assert.ok(i > 0, "thiếu khối pHYs");
  assert.equal(png.readUInt32BE(i + 4), Math.round(300 / 0.0254));
  assert.equal(png[i + 12], 1);
});

// ---------- THPT: hình phẳng ----------

test("trực tâm, trọng tâm, tâm ngoại tiếp, tâm nội tiếp", () => {
  const src = "A = (1, 6); B = (0, 0); C = (8, 0)\nH = orthocenter A B C\nO = circumcenter A B C\nG = centroid A B C";
  const H = pt(src, "H");
  near(H.x, 1); near(H.y, 7 / 6);
  const O = pt(src, "O");
  near(O.x, 4); near(O.y, (36 + 1 - 8) / 12);
  const I = pt("A = (0, 3); B = (0, 0); C = (4, 0)\nI = incenter A B C", "I");
  near(I.x, 1); near(I.y, 1);
  assert.ok(run(src + "\ncheck collinear H G O").checks.every((c) => c.ok));
});

test("tiếp tuyến từ điểm ngoài đường tròn vuông góc với bán kính", () => {
  const src = "O = (0, 0)\nc = circle center O radius 3\nM = (7, 1)\nA = tangent M c 1\nB = tangent M c 2";
  for (const n of ["A", "B"]) {
    const T = pt(src, n);
    near(Math.hypot(T.x, T.y), 3);
    near(T.x * (7 - T.x) + T.y * (1 - T.y), 0); // OT · TM = 0
  }
});

test("nhãn F1 được viết chỉ số dưới", () => {
  const { svg } = renderSource("axes -5 5 -4 4\nellipse 4 3 foci F1 F2\ndot F1 F2");
  assert.match(svg, />F<tspan[^>]*>1<\/tspan>/);
});

// ---------- Hình không gian ----------

const dashedNear = (svgScene: ReturnType<typeof run>, p: { x: number; y: number }) =>
  svgScene.prims.filter((q) => q.k === "poly" && q.pts.some((r) => Math.hypot(r.x - p.x, r.y - p.y) < 1e-6)).map((q) => (q as { style: { dashed: boolean } }).style.dashed);

test("hình chóp tứ giác: cạnh khuất tự nét đứt, cạnh thấy nét liền", () => {
  const sc = run("base A B C D square 6\npyramid S A B C D height 8");
  const at = (n: string) => sc.points.find((q) => q.name === n)!.p;
  const dD = dashedNear(sc, at("D"));
  assert.ok(dD.length >= 3 && dD.every((d) => d), "mọi cạnh qua D phải nét đứt");
  const dB = dashedNear(sc, at("B"));
  assert.ok(dB.length >= 3 && dB.every((d) => !d), "mọi cạnh qua B phải nét liền");
});

test("thiết diện của hình hộp qua ba trung điểm cạnh chung đỉnh B là tam giác", () => {
  const sc = run("box A B C D A' B' C' D' size 2 2 2\nM = midpoint A B\nN = midpoint B C\nP = midpoint B B'\nsection M N P");
  assert.equal(sc.fills.at(-1)!.rings[0].length, 3);
});

test("mặt cầu: nửa trước đường xích đạo nét liền, nửa sau nét đứt", () => {
  const sc = run("s = sphere center O radius 4");
  const styles = sc.prims.filter((q) => q.k === "poly").map((q) => (q as { style: { dashed: boolean } }).style.dashed);
  assert.ok(styles.includes(true) && styles.includes(false));
});

test("kiểm tra đồng phẳng, vuông góc và song song với mặt phẳng", () => {
  const ok = run(`base A B C regular 6
pyramid S A B C height 7 over A
M = midpoint S B
N = midpoint S C
check coplanar M N B C
check perpplane S A A B C
check parallelplane M N A B C`).checks;
  assert.equal(ok.length, 3);
  assert.ok(ok.every((c) => c.ok));
  const bad = run("base A B C D square 4\npyramid S A B C D height 5\ncheck perpplane S A A B C\ncheck coplanar S A B C").checks;
  assert.ok(bad.every((c) => !c.ok));
});

test("giao điểm đường thẳng với mặt phẳng và hình chiếu lên mặt phẳng", () => {
  const src = "box A B C D A' B' C' D' size 4 4 4\nX = meetplane A C' plane A' B D\nH = projplane C' A' B D\ncheck coplanar A' B D X\ncheck collinear A X C'\ncheck coplanar A' B D H";
  assert.ok(run(src).checks.every((c) => c.ok));
});

// ---------- Lớp 6 đến 9 ----------

test("điểm trên đường tròn theo góc, giao hai đường tròn", () => {
  const P = pt("O = (0, 0)\nc = circle center O radius 2\nP = on c angle 90", "P");
  near(P.x, 0); near(P.y, 2);
  const two = "O = (0, 0); Q = (3, 0)\nc = circle center O radius 2\nd = circle center Q radius 2\nA = meet circle c circle d 1\nB = meet circle c circle d 2";
  const A = pt(two, "A"), B = pt(two, "B");
  near(A.x, 1.5); near(A.y, Math.sqrt(4 - 2.25));
  near(B.x, 1.5); near(B.y, -Math.sqrt(4 - 2.25));
  assert.throws(() => run("O = (0, 0); Q = (9, 0)\nc = circle center O radius 2\nd = circle center Q radius 2\nA = meet circle c circle d"), /không cắt nhau/);
});

test("đối xứng tâm, đối xứng trục, phép quay", () => {
  const base = "A = (1, 2); O = (3, 3); B = (0, 0); C = (4, 0)\n";
  const D = pt(base + "D = reflect A over O", "D");
  near(D.x, 5); near(D.y, 4);
  const E = pt(base + "E = reflect A over B C", "E");
  near(E.x, 1); near(E.y, -2);
  const R = pt(base + "R = rotate C around B angle 90", "R");
  near(R.x, 0); near(R.y, 4);
});

test("tiếp tuyến chung ngoài và trong vuông góc với hai bán kính", () => {
  for (const kind of ["outer", "inner"]) {
    for (const side of [1, 2]) {
      const src = `O = (0, 0); P = (7, 1)\nc = circle center O radius 3\nd = circle center P radius 2\ncommontangent c d ${kind} ${side} T U\ncheck perp O T T U\ncheck perp P U T U\ncheck oncircle T c\ncheck oncircle U d`;
      assert.ok(run(src).checks.every((x) => x.ok), `${kind} ${side}`);
    }
  }
  assert.throws(() => run("O = (0, 0); P = (3, 0)\nc = circle center O radius 3\nd = circle center P radius 2\ncommontangent c d inner 1 T U"), /cắt nhau/);
});

test("kiểm tra số đo góc, hai góc bằng nhau, bốn điểm cùng thuộc đường tròn", () => {
  const ok = run("O = (0, 0)\nc = circle center O radius 3\nA = on c angle 110; B = on c angle 215; C = on c angle 325; D = on c angle 30\ncheck angle B A C 55\ncheck angle B O C 110\ncheck concyclic A B C D\ncheck equalangle B A C B D C").checks;
  assert.ok(ok.every((x) => x.ok));
  const bad = run("A = (0, 0); B = (4, 0); C = (1, 3); D = (5, 5)\ncheck angle C A B 60\ncheck concyclic A B C D").checks;
  assert.ok(bad.every((x) => !x.ok));
});

test("ghi số đo góc vào trong góc", () => {
  const { svg } = renderSource('O = (0, 0); A = (5, 0); B = (0, 5)\nseg O A; seg O B\nlabel angle A O B "90°"');
  const m = /<text x="([\d.-]+)" y="([\d.-]+)"[^>]*>90°<\/text>/.exec(svg);
  assert.ok(m, "có nhãn 90°");
});
