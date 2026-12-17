#!/usr/bin/env node
// Dòng lệnh: geometry-lite <file.geo | thư mục> [-o thư_mục_ra] [--png [--dpi N]] [--plan]
//   Vẽ từng file .geo thành file .svg cùng tên. --png xuất thêm file .png (mặc định 300 dpi).
//   --plan in kế hoạch JSON thay vì vẽ.

import { readFileSync, writeFileSync, mkdirSync, statSync, readdirSync } from "node:fs";
import { join, basename, extname, dirname } from "node:path";
import { parse, GeoError } from "./parser.ts";
import { evaluate } from "./engine.ts";
import { render } from "./svg.ts";
import { toPng } from "./png.ts";

function usage(): never {
  console.error("Cách dùng: geometry-lite <file.geo | thư mục> [-o thư_mục_ra] [--png [--dpi N]] [--plan]");
  process.exit(2);
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("-h") || args.includes("--help")) usage();
let outDir: string | undefined;
let planOnly = false;
let png = false;
let dpi = 300;
const inputs: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "-o") { outDir = args[++i]; if (!outDir) usage(); }
  else if (args[i] === "--plan") planOnly = true;
  else if (args[i] === "--png") png = true;
  else if (args[i] === "--dpi") {
    dpi = Number(args[++i]);
    if (!Number.isFinite(dpi) || dpi < 72 || dpi > 1200) { console.error("--dpi cần một số từ 72 đến 1200"); process.exit(2); }
  }
  else inputs.push(args[i]);
}

const files: string[] = [];
for (const inp of inputs) {
  if (statSync(inp).isDirectory()) {
    for (const f of readdirSync(inp).sort()) if (extname(f) === ".geo") files.push(join(inp, f));
  } else files.push(inp);
}

let failed = 0;
for (const file of files) {
  const src = readFileSync(file, "utf8");
  try {
    const plan = parse(src);
    if (planOnly) { console.log(JSON.stringify(plan, null, 2)); continue; }
    const scene = evaluate(plan);
    const result = render(scene);
    const { svg, widthCm, heightCm } = result;
    const dir = outDir ?? dirname(file);
    mkdirSync(dir, { recursive: true });
    const out = join(dir, basename(file, ".geo") + ".svg");
    writeFileSync(out, svg);
    console.log(`${file} -> ${out} (${widthCm.toFixed(1)} x ${heightCm.toFixed(1)} cm)`);
    if (png) {
      const outPng = join(dir, basename(file, ".geo") + ".png");
      writeFileSync(outPng, toPng(result, { dpi }));
      console.log(`${file} -> ${outPng} (${dpi} dpi)`);
    }
    for (const c of scene.checks) {
      console.log(`  ${c.ok ? "đạt " : "KHÔNG ĐẠT"} dòng ${c.line}: ${c.text} (${c.detail})`);
      if (!c.ok) failed++;
    }
  } catch (e) {
    failed++;
    console.error(`${file}: ${e instanceof GeoError ? e.message : (e as Error).stack}`);
  }
}
process.exit(failed ? 1 : 0);
