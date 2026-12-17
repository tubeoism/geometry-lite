// Trình phân tích: biến văn bản mô tả hình thành kế hoạch JSON (danh sách lệnh có số dòng).
// Cú pháp: mỗi lệnh một dòng (hoặc tách bằng dấu ;), # mở đầu chú thích.
//   TÊN = lệnh tham_số...      lệnh tạo đối tượng có tên
//   TÊN = (x, y)               điểm tự do
//   lệnh tham_số...            lệnh vẽ, ký hiệu, cài đặt

export type Token =
  | { t: "id"; v: string }
  | { t: "num"; v: number; raw: string }
  | { t: "str"; v: string }
  | { t: "comma" }
  | { t: "lparen" }
  | { t: "rparen" };

export type Statement = {
  line: number;
  name?: string; // tên đối tượng được tạo (vế trái dấu =)
  cmd: string; // tên lệnh; "point" cho dạng TÊN = (x, y)
  args: Token[];
  text: string; // nguyên văn câu lệnh, để báo lỗi
};

export type Plan = { version: 1; statements: Statement[] };

export class GeoError extends Error {
  line: number;
  constructor(line: number, message: string) {
    super(line > 0 ? `Dòng ${line}: ${message}` : message);
    this.line = line;
  }
}

const ID_RE = /^[A-Za-z_\u00C0-\u1EF9][A-Za-z0-9_'\u00C0-\u1EF9]*/;
const NUM_RE = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:\/\d+(?:\.\d+)?)?/;

export function tokenize(src: string, line: number): Token[] {
  const out: Token[] = [];
  let s = src;
  while (s.length > 0) {
    const ws = /^\s+/.exec(s);
    if (ws) { s = s.slice(ws[0].length); continue; }
    const c = s[0];
    if (c === ",") { out.push({ t: "comma" }); s = s.slice(1); continue; }
    if (c === "(") { out.push({ t: "lparen" }); s = s.slice(1); continue; }
    if (c === ")") { out.push({ t: "rparen" }); s = s.slice(1); continue; }
    if (c === '"') {
      const end = s.indexOf('"', 1);
      if (end < 0) throw new GeoError(line, "thiếu dấu \" đóng chuỗi");
      out.push({ t: "str", v: s.slice(1, end) });
      s = s.slice(end + 1);
      continue;
    }
    const num = NUM_RE.exec(s);
    // số chỉ hợp lệ khi không dính liền chữ phía sau (tránh "2cm")
    if (num && !/^[A-Za-z_]/.test(s.slice(num[0].length))) {
      const raw = num[0];
      let val: number;
      if (raw.includes("/")) {
        const [a, b] = raw.split("/").map(Number);
        if (b === 0) throw new GeoError(line, `phân số ${raw} có mẫu bằng 0`);
        val = a / b;
      } else val = Number(raw);
      out.push({ t: "num", v: val, raw });
      s = s.slice(raw.length);
      continue;
    }
    const id = ID_RE.exec(s);
    if (id) { out.push({ t: "id", v: id[0] }); s = s.slice(id[0].length); continue; }
    throw new GeoError(line, `ký tự không hợp lệ "${c}"`);
  }
  return out;
}

/** Tách dòng thành các câu lệnh theo dấu ; nằm ngoài chuỗi. */
function splitStatements(line: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let inStr = false;
  for (const ch of line) {
    if (ch === '"') inStr = !inStr;
    if (ch === ";" && !inStr) { parts.push(cur); cur = ""; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts;
}

function stripComment(line: string): string {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inStr = !inStr;
    if (line[i] === "#" && !inStr) return line.slice(0, i);
  }
  return line;
}

export function parse(source: string): Plan {
  const statements: Statement[] = [];
  const lines = source.split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    for (const part of splitStatements(stripComment(raw))) {
      const text = part.trim();
      if (!text) continue;
      // Dạng gán: TÊN = ...
      const eq = /^([A-Za-z_\u00C0-\u1EF9][A-Za-z0-9_'\u00C0-\u1EF9]*)\s*=\s*(.*)$/.exec(text);
      if (eq) {
        const name = eq[1];
        const rhs = tokenize(eq[2], lineNo);
        if (rhs.length === 0) throw new GeoError(lineNo, `thiếu vế phải sau "${name} ="`);
        if (rhs[0].t === "lparen") {
          statements.push({ line: lineNo, name, cmd: "point", args: rhs, text });
        } else if (rhs[0].t === "id") {
          statements.push({ line: lineNo, name, cmd: rhs[0].v.toLowerCase(), args: rhs.slice(1), text });
        } else {
          throw new GeoError(lineNo, `vế phải của "${name} =" phải là toạ độ (x, y) hoặc một lệnh dựng`);
        }
        continue;
      }
      const toks = tokenize(text, lineNo);
      if (toks[0].t !== "id") throw new GeoError(lineNo, "câu lệnh phải bắt đầu bằng tên lệnh");
      statements.push({ line: lineNo, cmd: toks[0].v.toLowerCase(), args: toks.slice(1), text });
    }
  });
  return { version: 1, statements };
}
