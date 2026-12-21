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

test("trung trực, phân giác trong và ngoài dạng đường", () => {
  const base = "A = (0, 0); B = (6, 0); C = (1, 4)\n";
  const E = pt(base + "E = perpbisector A B meet A C", "E");
  near(Math.hypot(E.x - 0, E.y), Math.hypot(E.x - 6, E.y), 1e-9);
  const D = pt(base + "D = anglebisector B A C meet B C", "D");
  // tính chất đường phân giác: DB/DC = AB/AC
  near(Math.hypot(D.x - 6, D.y) / Math.hypot(D.x - 1, D.y - 4), 6 / Math.hypot(1, 4), 1e-9);
  const ch = run(base + "D = anglebisector B A C meet B C\nX = anglebisector A B C outer meet A C\ncheck angle B A D " +
    ((Math.atan2(4, 1) * 90) / Math.PI).toString()).checks;
  assert.ok(ch.every((x) => x.ok));
  const s = run(base + "perpbisector A B dashed\nanglebisector B A C\nanglebisector B A C outer");
  assert.deepEqual(s.prims.slice(-3).map((p) => p.k), ["line", "ray", "line"]);
  assert.throws(() => run(base + "O = (20, 20)\nc = circle center O radius 1\nX = anglebisector B A C meet circle c"), /tia không cắt/);
});

test("đa giác đều: từ độ dài cạnh và dựng trên cạnh có sẵn", () => {
  const sc = run("regular A B C D E F side 2\ncheck equal A B C D\ncheck equal B C F A\ncheck angle A B C 120");
  assert.ok(sc.checks.every((x) => x.ok));
  // tam giác đều dựng ra ngoài hình vuông: AE = AD, góc ADE = 15°
  const sq = run("regular D C B A side 4\nregular A B E\ncheck angle A D E 15\ncheck equal A E A D");
  assert.ok(sq.checks.every((x) => x.ok));
  const fl = pt("A = (0, 0); B = (2, 0)\nregular A B C flip", "C");
  assert.ok(fl.y < 0);
});

test("điểm theo góc và độ dài, tia cắt đường thẳng", () => {
  const C = pt("A = (0, 0); B = (5, 0)\nC = from A B angle 60 length 2", "C");
  near(C.x, 1); near(C.y, Math.sqrt(3));
  const D = pt("A = (1, 1)\nD = from A angle 90 length 3", "D");
  near(D.x, 1); near(D.y, 4);
  const M = pt("O = (0, 0); X = (4, 0); P = (4, 0); Q = (0, 4)\nM = from O X angle 45 meet P Q", "M");
  near(M.x, 2); near(M.y, 2);
  assert.throws(() => run("O = (0, 0); X = (4, 0); P = (4, 0); Q = (0, 4)\nM = from O X angle 225 meet P Q"), /tia không cắt/);
});

test("vị tự, tịnh tiến, biến hình cả tam giác", () => {
  const P = pt("O = (1, 1); A = (3, 2)\nP = dilate A from O ratio -1/2", "P");
  near(P.x, 0); near(P.y, 0.5);
  const T = pt("A = (1, 2); M = (0, 0); N = (3, -1)\nT = translate A by M N", "T");
  near(T.x, 4); near(T.y, 1);
  const src = "A = (0, 0); B = (3, 0); C = (1, 2); O = (5, 1); P = (0, 4); Q = (2, 6)\n";
  const sc = run(src +
    "map A B C to A1 B1 C1 rotate around O angle 70\ncheck congruent A B C A1 B1 C1\n" +
    "map A B C to A2 B2 C2 dilate from O ratio 3\ncheck similar A B C A2 B2 C2\ncheck parallel A B A2 B2\n" +
    "map A B C to A3 B3 C3 reflect over P Q nodraw\ncheck congruent A B C A3 B3 C3\n" +
    "map A B to A4 B4 translate by P Q");
  assert.ok(sc.checks.every((x) => x.ok));
  // ảnh qua vị tự 3 không bằng tam giác ban đầu
  assert.ok(!run(src + "map A B C to A2 B2 C2 dilate from O ratio 3\ncheck congruent A B C A2 B2 C2").checks[0].ok);
  // vị tự trong không gian
  const Z = pt("O = (0, 0, 0); A = (1, 2, 3)\nZ = dilate A from O ratio 2", "Z");
  assert.ok(Number.isFinite(Z.x));
  assert.throws(() => run("O = (0, 0, 0); A = (1, 2, 3)\nZ = rotate A around O angle 30"), /hình phẳng/);
});

test("kiểm tra đồng quy, đồng dạng, tiếp xúc", () => {
  const tri = "A = (0, 0); B = (6, 0); C = (2, 4)\n";
  const ok = run(tri + "M = midpoint B C; N = midpoint C A; P = midpoint A B\ncheck concurrent A M B N C P").checks;
  assert.ok(ok[0].ok);
  const bad = run(tri + "M = midpoint B C; N = midpoint C A\ncheck concurrent A M B N C A").checks;
  assert.ok(!bad[0].ok);
  const tg = run("O = (0, 0); P = (5, 0)\nc = circle center O radius 3\nd = circle center P radius 2\nA = (3, -1); B = (3, 1)\ncheck tangent c d\ncheck tangent A B c").checks;
  assert.ok(tg.every((x) => x.ok));
  assert.match(tg[0].detail, /ngoài/);
  assert.ok(!run("O = (0, 0); P = (4, 0)\nc = circle center O radius 3\nd = circle center P radius 2\ncheck tangent c d").checks[0].ok);
});

test("tâm và đường tròn bàng tiếp, cung qua ba điểm", () => {
  const src = "triangle A B C sides 5 6 7\nJ = excenter A B C\nk = excircle A B C\ncheck oncircle J J\n";
  assert.throws(() => run(src), /đường tròn/); // J là điểm, không phải đường tròn
  const sc = run("triangle A B C sides 5 6 7\nJ = excenter A B C\nk = excircle A B C\nD = anglebisector B A C meet B C\ncheck collinear A D J\ncheck tangent B C k\ncheck tangent A B k\ncheck tangent A C k");
  assert.ok(sc.checks.every((x) => x.ok));
  const arc = run("A = (-2, 0); B = (0, -2); C = (2, 0)\narcthrough A B C").prims.at(-1)!;
  assert.equal(arc.k, "arc");
  if (arc.k === "arc") { near(arc.span, Math.PI, 1e-9); near(Math.sin(arc.a0 + arc.span / 2), -1, 1e-9); }
});

test("ghi số đo tự động bằng dấu phẩy thập phân", () => {
  const sc = run('A = (0, 0); B = (0, 3); C = (4, 0)\npolygon A B C\nmeasure B C unit "cm"\nmeasure angle A B C digits 1\nmeasure area A B C unit "cm" prefix "S = "\nmeasure perimeter A B C\nmeasure A B digits 3');
  assert.deepEqual(sc.texts.map((t) => t.text), ["5 cm", "53,1°", "S = 6 cm²", "12", "3"]);
  const { svg } = renderSource('A = (0, 0); B = (1, 0); C = (0, 1)\npolygon A B C\nmeasure B C');
  assert.match(svg, />1,41</);
});

test("hai góc kề được đánh dấu có khe ở cạnh chung", () => {
  const src = "O = (0, 0); x = (5, 0); y = (0, 5); z = (3, 3)\nseg O x; seg O y; seg O z\nmark angle x O z\n";
  const one = renderSource(src).svg, two = renderSource(src + "mark angle z O y").svg;
  const arcs = (s: string) => [...s.matchAll(/M([\d.]+),([\d.]+)A[\d.]+,[\d.]+ 0 0 \d ([\d.]+),([\d.]+)/g)].map((m) => m.slice(1).map(Number));
  const [a1] = arcs(one), b = arcs(two);
  assert.equal(b.length, 2);
  // cung đầu: điểm cuối (trên tia Oz) bị lùi lại khi có cung kề
  assert.ok(Math.hypot(a1[2] - b[0][2], a1[3] - b[0][3]) > 0.5);
});

test("đọc phương trình mặt phẳng và mặt cầu", async () => {
  const { parseEquation } = await import("../src/equation.ts");
  assert.deepEqual(parseEquation("2x - y + 3z - 6 = 0"), { q: 0, x: 2, y: -1, z: 3, c: -6 });
  assert.deepEqual(parseEquation("(x-1)^2+(y+2)^2+z^2=9"), { q: 1, x: -2, y: 4, z: 0, c: -4 });
  assert.deepEqual(parseEquation("x² + y² + z² − 2x + 4y − 4 = 0"), { q: 1, x: -2, y: 4, z: 0, c: -4 });
  assert.deepEqual(parseEquation("z = 1,5"), { q: 0, x: 0, y: 0, z: 1, c: -1.5 });
  assert.throws(() => parseEquation("x + y"), /=/);
  assert.throws(() => parseEquation("x^2 + 2y^2 + z^2 = 1"));
});

test("hệ trục Oxyz: trục x hướng chéo xuống bên trái, y sang phải, z lên", () => {
  const src = "axes3 3 4 3\nM = (2, 0, 0); N = (0, 2, 0); K = (0, 0, 2)\n";
  const O = pt(src, "O"), M = pt(src, "M"), N = pt(src, "N"), K = pt(src, "K");
  near(O.x, 0); near(O.y, 0);
  assert.ok(M.x < 0 && M.y < 0);
  near(N.x, 2); near(N.y, 0);
  near(K.x, 0); near(K.y, 2);
  assert.throws(() => run("A = (1, 2, 3)\naxes3 3 3 3"), /phải đứng trước/);
  assert.throws(() => run("coordlines O"), /Oxyz/);
});

test("mặt phẳng, mặt cầu theo phương trình và các phép kiểm tra", () => {
  const sc = run('axes3 3 4 3\nP = plane "x/2 + y/3 + z/2 = 1"\nA = (2, 0, 0); B = (0, 3, 0)\nH = projplane O P\ncheck onplane A P\ncheck onplane B P\ncheck perpplane O H P\ns = sphere "x^2 + y^2 + z^2 - 2x - 4y - 4z + 5 = 0" center I\nT = (1, 2, 4)\ncheck onsphere T s\nX = meetplane I T plane P');
  assert.ok(sc.checks.every((x) => x.ok));
  assert.equal(sc.texts.find((t) => t.k === "center")?.text, "(P)");
  const I = pt('axes3 3 4 3\ns = sphere "(x-1)^2 + (y-2)^2 + (z-2)^2 = 4" center I', "I");
  const ref = pt("axes3 3 4 3\nI = (1, 2, 2)", "I");
  near(I.x, ref.x); near(I.y, ref.y);
  assert.throws(() => run('axes3 3 3 3\ns = sphere "x^2 + y^2 + z^2 + 1 = 0"'), /không phải mặt cầu/);
  assert.throws(() => run('P = plane "x + y + z = 1"'), /axes3/);
  assert.throws(() => run('axes3 3 3 3\nP = plane "x + y + z = 20"'), /không cắt hộp/);
  const bad = run('axes3 3 3 3\nP = plane "x + y + z = 1"\nA = (1, 1, 1)\ncheck onplane A P');
  assert.equal(bad.checks[0].ok, false);
});

test("biểu đồ cột, cột kép: chiều cao cột theo số liệu, có chú giải", () => {
  const sc = run('chart bar values\ncategories "6A" "6B"\nseries 10 20\nyaxis max 20 step 5');
  const bars = sc.fills.filter((f) => f.rings[0].length === 4);
  assert.equal(bars.length, 2);
  const h = bars.map((b) => Math.max(...b.rings[0].map((p) => p.y)));
  near(h[1], 2 * h[0]);
  assert.ok(sc.texts.some((t) => t.text === "20"));
  const kep = run('chart bar\ncategories "6A" "6B"\nseries "Nam" 3 4\nseries "Nữ" 5 2 hatch');
  assert.ok(kep.texts.some((t) => t.text === "Nữ"));
  assert.ok(kep.fills.some((f) => f.style === "hatch"));
  assert.throws(() => run('chart bar\ncategories "A" "B"\nseries 1 2 3'), /đúng 2 số liệu/);
  assert.throws(() => run('chart bar\ncategories "A"\nseries 5\nyaxis max 3'), /nhỏ hơn số liệu lớn nhất/);
  assert.throws(() => run('series 1 2'), /chart/);
  assert.throws(() => run('chart bar\ncategories "A"\nseries -1'), /không được âm/);
});

test("biểu đồ hình quạt tròn: phần trăm dấu phẩy, đủ 360 độ", () => {
  const sc = run('chart pie\ncategories "A" "B" "C"\nseries 1 1 1');
  assert.deepEqual(sc.texts.filter((t) => t.text.endsWith("%")).map((t) => t.text), ["33,3%", "33,3%", "33,3%"]);
  assert.equal(sc.texts.filter((t) => ["A", "B", "C"].includes(t.text)).length, 3);
  const v = run('chart pie values\ncategories "A" "B"\nseries 3 5');
  assert.ok(v.texts.some((t) => t.text === "5") && !v.texts.some((t) => t.text.endsWith("%")));
});

test("biểu đồ bw: chỉ dùng mẫu tô in đen trắng", () => {
  const SOLID_GRAY = new Set(["gray", "light", "dark", "cross"]);
  const pie = run('chart pie bw\ncategories "A" "B" "C" "D" "E" "F"\nseries 1 2 3 4 5 6');
  assert.ok(pie.fills.length >= 6 && pie.fills.every((f) => !SOLID_GRAY.has(f.style)));
  assert.throws(() => run('chart pie bw\ncategories "A" "B" "C" "D" "E" "F" "G"\nseries 1 1 1 1 1 1 1'), /đen trắng có nhiều nhất 6/);
  const bar = run('chart bar bw\ncategories "6A" "6B"\nseries "Nam" 3 4\nseries "Nữ" 5 2');
  assert.ok(bar.fills.every((f) => !SOLID_GRAY.has(f.style)));
  const his = run('chart histogram bw\nclasses 0 10 20\nseries 3 5');
  assert.ok(his.fills.every((f) => !SOLID_GRAY.has(f.style)));
});

test("biểu đồ đoạn thẳng và tần số ghép nhóm", () => {
  const ln = run('chart line values\ncategories "1" "2" "3"\nseries 1 3 2\nseries "B" 2 2 2');
  assert.equal(ln.points.filter((p) => p.dot).length, 6);
  const hi = run('chart histogram polygon\nclasses 150 155 160 165\nseries 2 5 3');
  assert.ok(hi.texts.some((t) => t.text === "165"));
  assert.ok(hi.prims.some((p) => p.k === "poly" && p.pts.length === 6)); // trục hoành có dấu cắt
  assert.throws(() => run('chart histogram\nclasses 1 3 2\nseries 1 1'), /tăng dần/);
  assert.throws(() => run('chart bar polygon'), /histogram/);
});

test("các mẫu tô đen trắng mới có trong SVG", () => {
  const { svg } = renderSource("A = (0,0); B = (2,0); C = (2,2); D = (0,2)\nfill A B C dots\nfill A C D cross\nfill A B D rhatch");
  for (const id of ["dots", "cross", "rhatch"]) assert.match(svg, new RegExp(`<pattern id="${id}"`));
});

test("độ rộng ra đúng bằng width, kể cả hình cao và hình có nhãn dài", () => {
  const cases = [
    "width 7 cm\nfont 9.5 pt\ntriangle A B C base 12 height 6 apex 0.38\nM = on B C 1/3\nseg A M",
    "width 8 cm\nfont 9.5 pt\nA = (0, 18); B = (16, 18); C = (16, 11); D = (28, 11); E = (28, 0); F = (0, 0)\npolygon A B C D E F\nlabel A B \"16 m\"; label F A \"18 m\"; label D E \"11 m\"",
    "width 5 cm\nrect A B C D size 2 12",
  ];
  for (const src of cases) {
    const want = Number(/width (\S+) cm/.exec(src)![1]);
    const r = renderSource(src);
    near(r.widthCm, want, 0.01);
    assert.match(r.svg, new RegExp(`width="${want}cm"`));
  }
});

test("nhãn nằm trên vùng gạch sọc có nền trắng, nhãn ngoài vùng tô thì không", () => {
  const hatched = renderSource('rect A B C D size 12 8\nM = midpoint B C\nfill A M D hatch\nmeasure area A M D unit "cm"').svg;
  assert.equal((hatched.match(/<rect [^>]*fill="#fff"/g) ?? []).length, 1);
  const plain = renderSource('rect A B C D size 12 8\nlabel A B "12 cm"').svg;
  assert.equal((plain.match(/<rect [^>]*fill="#fff"/g) ?? []).length, 0);
});

const fails = (src: string) => run(src).checks.filter((c) => !c.ok && c.text.startsWith("tự kiểm")).map((c) => c.text);

test("tự kiểm: dấu bằng nhau trên một phần đoạn có điểm chia bị ẩn thì báo lỗi", () => {
  const base = "triangle A B C base 12 height 7 apex 0.38\nN = on A C 1/4\nseg B N\n";
  const bad = base + "Q = midpoint A C\nhide Q\nmark equal A N, N Q 2";
  assert.equal(fails(bad).length, 1);
  assert.match(fails(bad)[0], /NQ/);
  const good = base + "Q = on A C 2/4\nR = on A C 3/4\nhide Q R\nmark equal A N, N Q, Q R, R C 2";
  assert.deepEqual(fails(good), []);
  // hiện tên điểm chia thì không còn hiểu nhầm
  assert.deepEqual(fails(base + "Q = midpoint A C\nmark equal A N, N Q 2"), []);
});

test("tự kiểm: cùng số gạch, cùng số cung phải bằng nhau; ký hiệu vuông phải đặt ở góc vuông", () => {
  const src = "A = (0, 0); B = (4, 0); C = (1, 3)\npolygon A B C\n";
  assert.equal(fails(src + "mark equal A B, A C").length, 1);
  assert.equal(fails(src + "mark angle B A C\nmark angle A B C").length, 1);
  assert.equal(fails(src + "mark right B A C").length, 1);
  assert.deepEqual(fails("rect A B C D size 4 3\nmark right A\nmark equal A B, D C"), []);
});

test("tự kiểm: góc gần vuông mà không đánh dấu thì báo, góc vuông thật hay lệch rõ thì không", () => {
  assert.equal(fails("triangle A B C base 12 height 6 apex 0.38").length, 1);
  assert.deepEqual(fails("triangle A B C base 12 height 7 apex 0.38"), []);
  assert.deepEqual(fails("rect A B C D size 5 3"), []);
});

test("tự kiểm: nhãn độ dài, nhãn góc phải khớp tỉ lệ hình, trừ khi scale free", () => {
  const l = "rect A B C D size 16 10\nlabel A B \"16 m\"\nlabel B C \"1.000 cm\"\n";
  assert.deepEqual(fails(l), []);
  const bad = "rect A B C D size 16 10\nlabel A B \"16 m\"\nlabel B C \"12 m\"\nlabel D C \"16 m\"";
  assert.equal(fails(bad).length, 1);
  assert.match(fails(bad)[0], /BC/);
  assert.deepEqual(fails("scale free\n" + bad), []);
  const ang = "A = (0, 0); B = (4, 0); C = (2, 3)\npolygon A B C\nlabel angle B A C \"60°\"";
  assert.equal(fails(ang).length, 1);
});

test("tự kiểm: số thập phân phải viết dấu phẩy", () => {
  assert.equal(fails("A = (0, 0); B = (2.5, 0)\nseg A B\nlabel A B \"2.5 cm\"").length, 1);
  assert.deepEqual(fails("A = (0, 0); B = (2.5, 0)\nseg A B\nlabel A B \"2,5 cm\""), []);
});

test("mọi hình mẫu qua được bước tự kiểm", () => {
  for (const f of readdirSync(examplesDir).filter((x) => x.endsWith(".geo"))) {
    assert.deepEqual(fails(readFileSync(join(examplesDir, f), "utf8")), [], f);
  }
});

// ---------- Sơ đồ Tiểu học ----------

test("sơ đồ đoạn thẳng: số ô, phần thêm gạch sọc, ngoặc tổng, mũi tên phần hơn", () => {
  const sc = run('tape\nrow "Số bé:" 3\nrow "Số lớn:" 5 extra 0.6 "6"\ntotal "240"\ndiff "?"');
  const boxes = sc.prims.filter((p) => p.k === "poly" && p.closed);
  assert.equal(boxes.length, 3 + 5 + 1);
  assert.equal(sc.fills.filter((f) => f.style === "hatch").length, 1);
  const texts = sc.texts.map((t) => t.text);
  for (const t of ["Số bé:", "Số lớn:", "6", "240", "?"]) assert.ok(texts.includes(t), t);
  assert.equal(sc.prims.filter((p) => p.k === "poly" && p.style.arrow).length, 2);
  // hàng cao khoảng 0,5 cm khi in, dù sơ đồ có ít hay nhiều phần
  for (const src of ['tape\nrow "A:" 2', 'tape\nrow "A:" 12']) {
    const r = renderSource(src);
    assert.ok(r.heightCm > 0.4 && r.heightCm < 1.2, `${src}: cao ${r.heightCm}`);
  }
});

test("sơ đồ đoạn thẳng: báo lỗi theo dòng", () => {
  assert.throws(() => run('row "A:" 3'), /Dòng 1: .*"tape"/);
  assert.throws(() => run('tape\nrow "A:" 2.5'), /Dòng 2: số phần/);
  assert.throws(() => run('tape\nrow "A:" 3\ndiff "5"'), /hai hàng/);
  assert.throws(() => run('tape\nchart bar'), /Dòng 2: mỗi hình chỉ có một/);
});

test("sơ đồ chuyển động: quãng đường, mốc, mũi tên xe đen trắng, quãng giữa hai mốc", () => {
  const src = 'motion\nstop A 0\nstop B 1\nstop C 0.4\nmover "Xe máy" from 0 right "40 km/giờ"\nmover "Ô tô" from 1 left "60 km/giờ"\ndistance A B "120 km"';
  const sc = run(src);
  const texts = sc.texts.map((t) => t.text);
  for (const t of ["A", "B", "C", "Xe máy: 40 km/giờ", "Ô tô: 60 km/giờ", "120 km"]) assert.ok(texts.includes(t), t);
  const arrows = sc.prims.filter((p) => p.k === "poly" && p.style.arrow);
  assert.equal(arrows.length, 2 + 2);
  const svg = renderSource(src).svg;
  assert.ok(!/#(c0392b|1f6fb4)/i.test(svg), "không dùng màu");
  assert.throws(() => run('motion\nstop A 0\nstop B 1\ndistance A D "5 km"'), /Dòng 4: chưa có mốc "D"/);
  assert.throws(() => run('motion\nstop A 0\nstop B 1\nmover "X" from 0 up'), /left.*right/);
});

test("nhãn độ dài của cạnh ngắn kẹp giữa hai nét không bị nét đè lên", () => {
  // lối đi rộng 1 m giữa hai đường tròn bán kính 5 m và 6 m (đề 45 kho đề lớp 5)
  const src = "width 8.5 cm\nfont 9.5 pt\nrect A B C D size 30 20\nO = center A B C D\nc1 = circle center O radius 5\n" +
    "c2 = circle center O radius 6\nfill circle c2 minus circle c1 hatch\nP = on c1 angle 0\nQ = on c2 angle 0\nseg O P\nseg P Q\n" +
    "dot O\nhide A; hide B; hide C; hide D; hide P; hide Q\nlabelpos O sw\nlabel O P \"5 m\"\nlabel P Q \"1 m\"\n" +
    "label D C \"30 m\"; label A D \"20 m\"";
  const svg = renderSource(src).svg;
  const circles = [...svg.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)" stroke/g)].map((m) => m.slice(1).map(Number));
  assert.equal(circles.length, 2);
  const tm = /<text x="([\d.-]+)" y="([\d.-]+)" font-family="[^"]*" font-size="([\d.]+)"[^>]*>1 m<\/text>/.exec(svg);
  assert.ok(tm, "có nhãn 1 m");
  const [x, yb, fs] = tm.slice(1).map(Number);
  const y = yb - 0.34 * fs, hw = 0.85 * fs, hh = 0.5 * fs;
  for (const [cx, cy, r] of circles) {
    const inside = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([dx, dy]) => Math.hypot(x + dx - cx, y + dy - cy) < r);
    assert.ok(inside.every((b) => b === inside[0]), `nhãn 1 m cắt đường tròn bán kính ${r}`);
  }
});
