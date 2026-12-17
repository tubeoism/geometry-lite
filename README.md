# geometry-lite

Thư viện vẽ hình học phẳng phục vụ ra đề Toán. Anh mô tả hình bằng vài dòng chữ, thư viện tính toạ độ và xuất ra hình SVG đúng kích thước in (đơn vị cm), nét đen trắng, chữ Times, sẵn sàng chèn vào đề.

Bản 0.1 tập trung vào hình lớp 5: hình chữ nhật, hình vuông, tam giác, hình thang, hình bình hành, hình tròn, nửa hình tròn, quạt tròn, lưới ô vuông, phần tô và phần gạch chéo.

| | | |
|:-:|:-:|:-:|
| ![](docs/samples/01-hcn-trung-diem.svg) | ![](docs/samples/03-hinh-thang-vuong.svg) | ![](docs/samples/05-hinh-vuong-quat.svg) |
| ![](docs/samples/06-hinh-tron-hinh-vuong-noi-tiep.svg) | ![](docs/samples/07-luoi-o-vuong.svg) | ![](docs/samples/10-duong-trung-binh.svg) |

## Đặc điểm

- **Mô tả bằng văn bản, vẽ theo quan hệ.** Điểm M là trung điểm BC thì luôn nằm giữa BC; đổi kích thước hình chữ nhật, mọi điểm dựng theo nó tự đi theo.
- **Kiểm tra số liệu.** Lệnh `check` xác nhận ba điểm thẳng hàng, hai đường song song, vuông góc, hai đoạn bằng nhau, điểm nằm trên đường tròn. Đề sai số liệu sẽ bị phát hiện trước khi in.
- **Báo lỗi theo dòng, bằng tiếng Việt.** Ví dụ: `Dòng 3: không có điểm "Z"`.
- **Tự đặt nhãn.** Tên điểm và nhãn độ dài được đặt tránh nét vẽ và tránh nhau.
- **Xuất SVG và PNG 300 dpi.** PNG ghi sẵn độ phân giải nên Word chèn vào đúng kích thước cm.
- **Gọn nhẹ.** Chỉ cần Node.js 22.18 trở lên; mã TypeScript chạy trực tiếp, không cần biên dịch. Gói ngoài duy nhất là `@resvg/resvg-js`, chỉ dùng khi xuất PNG.
- **Cùng đầu vào cho cùng đầu ra**, nên lưu được file `.geo` cùng đề và vẽ lại bất cứ lúc nào.

## Cài đặt

```bash
git clone https://github.com/tubeoism/geometry-lite.git
cd geometry-lite
node --version   # cần >= 22.18
```

```bash
npm install      # cài @resvg/resvg-js trong thư mục dự án, cần cho xuất PNG
```

Nếu chỉ cần SVG thì bỏ qua bước này được. Xem thêm [prerequisites.md](prerequisites.md).

## Dùng nhanh

Tạo file `hcn.geo`:

```
# Hình chữ nhật ABCD, M là trung điểm BC. Tính diện tích tam giác AMD (phần tô).
rect A B C D size 12 8
M = midpoint B C
seg A M; seg D M
fill A M D gray
label A B "12 cm"; label B C "8 cm"
mark right D
mark equal B M, M C
```

Vẽ:

```bash
node src/cli.ts hcn.geo -o out/          # một file
node src/cli.ts examples -o out/         # cả thư mục
node src/cli.ts hcn.geo -o out/ --png     # thêm file PNG 300 dpi
node src/cli.ts hcn.geo -o out/ --png --dpi 600
node src/cli.ts hcn.geo --plan           # in kế hoạch JSON đã phân tích
```

CLI in kết quả từng lệnh `check` và trả mã thoát 1 nếu có kiểm tra không đạt.

Dùng như thư viện:

```ts
import { renderSource, run, toPng } from "./src/index.ts";

const result = renderSource(source);       // { svg, widthCm, heightCm }
const png = toPng(result, { dpi: 300 });  // Buffer PNG
const scene = run(source);                 // toạ độ, kết quả check
```

## Ngôn ngữ mô tả hình

Mỗi lệnh một dòng, hoặc nhiều lệnh trên một dòng cách nhau bằng `;`. Dấu `#` mở đầu chú thích. Số có thể viết dạng phân số như `1/3`. Đơn vị độ dài là tuỳ ý (thường hiểu là cm); hình được co giãn cho vừa bề rộng in.

### Điểm và hình cơ bản

| Lệnh | Ý nghĩa |
| --- | --- |
| `A = (x, y)` | Điểm tự do tại toạ độ (x, y), trục y hướng lên |
| `rect A B C D size W H [at x y]` | Hình chữ nhật dài W, rộng H. A ở góc trên trái, đi theo chiều kim đồng hồ, DC là cạnh đáy |
| `square A B C D side S [at x y]` | Hình vuông cạnh S, quy ước như trên |
| `triangle A B C base W height H [apex t]` | Tam giác đáy BC = W, chiều cao H; `apex` là vị trí chân đường cao trên BC (0 đến 1, mặc định 0.35) |
| `triangle A B C sides a b c` | Tam giác biết ba cạnh BC = a, CA = b, AB = c |
| `trapezoid A B C D bottom L top T height H [right \| offset o]` | Hình thang đáy lớn DC, đáy bé AB; `right` cho hình thang vuông tại A và D |
| `parallelogram A B C D base L height H [slant s]` | Hình bình hành đáy DC |
| `polygon A B C ... [thick \| dashed]` | Đa giác nối các điểm đã có |

### Đường tròn

| Lệnh | Ý nghĩa |
| --- | --- |
| `c = circle center O radius r` | Đường tròn tâm O bán kính r |
| `c = circle center O through A` | Đường tròn tâm O đi qua A |
| `c = circle diameter A B` | Đường tròn đường kính AB |
| `semicircle A B [flip]` | Nửa đường tròn đường kính AB, mặc định nằm bên trái hướng A→B; `flip` lật sang bên kia |
| `arc O A B` | Cung tròn tâm O từ A đến B (ngược chiều kim đồng hồ) |
| `sector O A B` | Hình quạt tâm O từ A đến B |

### Dựng điểm theo quan hệ

| Lệnh | Ý nghĩa |
| --- | --- |
| `M = midpoint A B` | Trung điểm AB |
| `M = on A B t` | Điểm trên AB với AM = t × AB, ví dụ `on B C 1/3` |
| `H = foot P A B` | Chân đường vuông góc hạ từ P xuống đường thẳng AB |
| `O = intersect A B C D` | Giao điểm hai đường thẳng AB và CD |
| `E = through P parallel A B meet C D` | Qua P kẻ song song với AB, cắt CD tại E |
| `E = through P perp A B meet C D` | Qua P kẻ vuông góc với AB, cắt CD tại E |
| `E = meet A B circle c [1 \| 2]` | Giao điểm đường thẳng AB với đường tròn c |
| `O = center A B C D` | Trọng tâm (tâm) của các điểm, ví dụ tâm hình vuông |

### Nét vẽ, tô màu

| Lệnh | Ý nghĩa |
| --- | --- |
| `seg A B [dashed \| thick]` | Đoạn thẳng |
| `path A B C ...` | Đường gấp khúc |
| `line A B`, `ray A B` | Đường thẳng, tia |
| `grid W H [step s] [at x y]` | Lưới ô vuông W × H ô |
| `fill VÙNG [minus VÙNG]... [gray \| light \| dark \| hatch \| white]` | Tô vùng, có thể trừ bớt vùng khác |

`VÙNG` là một trong: danh sách điểm `A B C`, `poly A B C`, `circle c`, `sector O A B`, `semicircle A B [flip]`. Ví dụ phần hình vuông nằm ngoài hình tròn nội tiếp: `fill A B C D minus circle c gray`.

### Nhãn và ký hiệu

| Lệnh | Ý nghĩa |
| --- | --- |
| `label A B "12 cm"` | Ghi độ dài bên cạnh đoạn AB, tự chọn phía ngoài hình |
| `label A "text"` | Ghi chữ cạnh điểm A |
| `mark right A B C` | Ký hiệu góc vuông tại B |
| `mark right B` | Ký hiệu góc vuông tại đỉnh B của đa giác đã vẽ |
| `mark equal A B, C D [n]` | Gạch bằng nhau (n = 1 đến 4 gạch) |
| `mark angle A B C [n]` | Cung đánh dấu góc tại B (n = 1 đến 3 cung) |
| `dot A`, `hide A`, `show A` | Chấm đậm tại điểm, ẩn tên, hiện tên |
| `labelpos A ne` | Đặt tên điểm theo hướng n, ne, e, se, s, sw, w, nw |

### Cài đặt

| Lệnh | Ý nghĩa |
| --- | --- |
| `width 8 cm` | Bề rộng hình khi in (mặc định 8 cm) |
| `font 12 pt` | Cỡ chữ (mặc định 12 pt) |

### Kiểm tra

| Lệnh | Đạt khi |
| --- | --- |
| `check collinear A B C` | A, B, C thẳng hàng |
| `check parallel A B C D` | AB song song CD |
| `check perp A B C D` | AB vuông góc CD |
| `check equal A B C D` | AB = CD |
| `check oncircle A c` | A nằm trên đường tròn c |

## Hình mẫu

Thư mục [examples](examples) có 10 bài lớp 5, hình đã vẽ nằm ở [docs/samples](docs/samples):

| File | Nội dung |
| --- | --- |
| `01-hcn-trung-diem` | Hình chữ nhật, trung điểm, tam giác tô |
| `02-tam-giac-ti-so` | Tam giác, điểm chia cạnh theo tỉ số, đường cao |
| `03-hinh-thang-vuong` | Hình thang vuông, giao điểm hai đường chéo |
| `04-hinh-vuong-hinh-tron-noi-tiep` | Phần hình vuông ngoài hình tròn nội tiếp |
| `05-hinh-vuong-quat` | Hình vuông trừ một phần tư hình tròn |
| `06-hinh-tron-hinh-vuong-noi-tiep` | Phần hình tròn ngoài hình vuông nội tiếp |
| `07-luoi-o-vuong` | Hình ghép trên lưới ô vuông |
| `08-hinh-binh-hanh` | Hình bình hành và chiều cao |
| `09-cua-so` | Hình chữ nhật ghép nửa hình tròn |
| `10-duong-trung-binh` | Đường trung bình của tam giác |

## Kiểm thử

```bash
npm test
# hoặc
node --test "test/*.test.ts"
```

Bộ kiểm thử phủ trình phân tích, báo lỗi theo dòng, các phép dựng hình, lệnh `check`, đầu ra SVG và PNG, và vẽ lại toàn bộ hình mẫu.

## Đưa hình vào Word

Word 365 chèn SVG trực tiếp (Insert > Pictures) và giữ đúng kích thước cm. Với Word bản cũ, dùng file PNG xuất bằng `--png`: ảnh 300 dpi, chèn vào là đúng cỡ in.

Chữ trong hình dùng Times New Roman. Máy không có phông này thì dùng phông thay thế cùng cỡ chữ (Liberation Serif, Tinos hoặc Nimbus Roman).

## Lộ trình

- Mở rộng hình lớp 6 đến lớp 9: đường tròn nội tiếp, ngoại tiếp, tiếp tuyến, góc nội tiếp
- Trang soạn thảo xem trước trực tiếp trên trình duyệt

## Giấy phép

[MIT](LICENSE) © 2026 Tu Nguyen
