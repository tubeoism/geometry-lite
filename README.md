# geometry-lite

Thư viện vẽ hình học phẳng và hình không gian phục vụ ra đề Toán. Anh mô tả hình bằng vài dòng chữ, thư viện tính toạ độ và xuất ra hình SVG đúng kích thước in (đơn vị cm), nét đen trắng, chữ Times, sẵn sàng chèn vào đề.

Bản 0.8 vẽ ba nhóm hình, biểu đồ thống kê và sơ đồ giải toán Tiểu học:

- **Hình lớp 5:** hình chữ nhật, hình vuông, tam giác, hình thang, hình bình hành, hình tròn, nửa hình tròn, quạt tròn, lưới ô vuông, phần tô và phần gạch chéo.
- **Hình lớp 6 đến 9:** tia, góc và số đo góc, tia phân giác, tam giác cân, đối xứng tâm và đối xứng trục, phép quay, định lý Ta-lét, góc nội tiếp, góc ở tâm, tứ giác nội tiếp, góc tạo bởi tiếp tuyến và dây, hai đường tròn cắt nhau hoặc tiếp xúc, tiếp tuyến chung, hệ thức lượng trong tam giác vuông; đường trung trực, đa giác đều, phép vị tự, tịnh tiến và biến hình cả tam giác, đường tròn bàng tiếp.
- **Hình THPT:** trực tâm, trọng tâm, tâm đường tròn ngoại tiếp và nội tiếp, phân giác, tiếp tuyến, vectơ, hệ trục Oxy, elip, hypebol, parabol; hình chóp, lăng trụ, hình hộp, hình nón, hình trụ, mặt cầu, thiết diện; hệ toạ độ Oxyz với mặt phẳng và mặt cầu cho bằng phương trình. Cạnh khuất của hình không gian tự vẽ nét đứt.
- **Biểu đồ thống kê:** biểu đồ cột, cột kép, đoạn thẳng, hình quạt tròn, tần số ghép nhóm và đa giác tần số, tô đen trắng.
- **Sơ đồ Tiểu học:** sơ đồ đoạn thẳng cho dạng tổng - tỉ, hiệu - tỉ, tổng - hiệu (phần thêm, phần bớt, ngoặc tổng, phần hơn) và sơ đồ chuyển động đều (mốc, xe đi cùng chiều hoặc ngược chiều, quãng đường giữa hai mốc), nét đen trắng.

| | | |
|:-:|:-:|:-:|
| ![](docs/samples/01-hcn-trung-diem.svg) | ![](docs/samples/03-hinh-thang-vuong.svg) | ![](docs/samples/05-hinh-vuong-quat.svg) |
| ![](docs/samples/06-hinh-tron-hinh-vuong-noi-tiep.svg) | ![](docs/samples/07-luoi-o-vuong.svg) | ![](docs/samples/10-duong-trung-binh.svg) |
| ![](docs/samples/29-goc-noi-tiep.svg) | ![](docs/samples/33-tiep-tuyen-chung.svg) | ![](docs/samples/27-doi-xung-tam.svg) |
| ![](docs/samples/38-vi-tu-dong-dang.svg) | ![](docs/samples/40-duong-tron-bang-tiep.svg) | ![](docs/samples/42-ghi-so-do.svg) |
| ![](docs/samples/11-tam-giac-duong-thang-euler.svg) | ![](docs/samples/15-elip.svg) | ![](docs/samples/13-tiep-tuyen.svg) |
| ![](docs/samples/18-chop-tu-giac-deu.svg) | ![](docs/samples/21-hinh-hop-thiet-dien.svg) | ![](docs/samples/22-hinh-non.svg) |
| ![](docs/samples/43-he-truc-oxyz.svg) | ![](docs/samples/44-mat-phang-doan-chan.svg) | ![](docs/samples/45-mat-cau-phuong-trinh.svg) |
| ![](docs/samples/48-bieu-do-cot-kep.svg) | ![](docs/samples/50-bieu-do-quat-tron.svg) | ![](docs/samples/51-tan-so-ghep-nhom.svg) |

## Đặc điểm

- **Mô tả bằng văn bản, vẽ theo quan hệ.** Điểm M là trung điểm BC thì luôn nằm giữa BC; đổi kích thước hình chữ nhật, mọi điểm dựng theo nó tự đi theo.
- **Kiểm tra số liệu.** Lệnh `check` xác nhận ba điểm thẳng hàng, hai đường song song, vuông góc, hai đoạn bằng nhau, số đo góc, hai góc bằng nhau, điểm nằm trên đường tròn, bốn điểm cùng thuộc một đường tròn, ba đường đồng quy, hai tam giác bằng nhau hoặc đồng dạng, đường thẳng hay đường tròn tiếp xúc với đường tròn; trong không gian còn kiểm tra bốn điểm đồng phẳng, đường thẳng vuông góc hoặc song song với mặt phẳng, điểm thuộc mặt phẳng hay mặt cầu. Đề sai số liệu sẽ bị phát hiện trước khi in.
- **Báo lỗi theo dòng, bằng tiếng Việt.** Ví dụ: `Dòng 3: không có điểm "Z"`.
- **Tự đặt nhãn.** Tên điểm và nhãn độ dài được đặt tránh nét vẽ và tránh nhau. Tên như `F1` được viết thành F₁.
- **Tự ghi số đo.** Lệnh `measure` tính độ dài, số đo góc, diện tích, chu vi và ghi vào hình theo cách viết Việt Nam (dấu phẩy thập phân), tiện cho hình ở phần đáp án.
- **Tự vẽ nét khuất.** Hình không gian được chiếu song song theo kiểu sách giáo khoa; cạnh nào bị mặt khác che thì tự chuyển nét đứt.
- **Xuất SVG và PNG 300 dpi.** PNG ghi sẵn độ phân giải nên Word chèn vào đúng kích thước cm. Có gói `@resvg/resvg-js` thì dùng gói này; chưa cài thì tự dùng LibreOffice có sẵn trên máy.
- **Gọn nhẹ.** Chỉ cần Node.js 22.18 trở lên; mã TypeScript chạy trực tiếp, không cần biên dịch. Gói ngoài duy nhất là `@resvg/resvg-js`, chỉ dùng khi xuất PNG và có thể thay bằng LibreOffice.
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
| `P = on c angle d` | Điểm trên đường tròn c ở góc d độ (0° là hướng sang phải, chiều dương ngược kim đồng hồ) |
| `A = meet circle c circle d [1 \| 2]` | Giao điểm hai đường tròn; 1 ở bên trái, 2 ở bên phải khi nhìn từ tâm c sang tâm d |
| `D = reflect A over O` | Điểm đối xứng với A qua điểm O |
| `D = reflect A over B C` | Điểm đối xứng với A qua đường thẳng BC |
| `D = rotate A around O angle d` | Quay A quanh O một góc d độ (dương là ngược chiều kim đồng hồ) |
| `commontangent c d outer \| inner [1 \| 2] T U` | Tiếp tuyến chung ngoài hoặc trong của hai đường tròn; T thuộc c, U thuộc d |

### Đường trung trực, phân giác, đa giác đều, biến hình

| Lệnh | Ý nghĩa |
| --- | --- |
| `perpbisector A B [dashed]` | Vẽ đường trung trực của AB |
| `E = perpbisector A B meet C D` | Giao của đường trung trực AB với đường thẳng CD (hoặc `meet circle c [1 \| 2]`) |
| `anglebisector A B C [dashed]` | Vẽ tia phân giác của góc ABC |
| `anglebisector A B C outer` | Vẽ đường phân giác ngoài tại B |
| `D = anglebisector A B C [outer] meet P Q` | Giao của phân giác với đường thẳng PQ (hoặc `meet circle c [1 \| 2]`) |
| `regular A B C D E side s [at x y]` | Đa giác đều cạnh s, AB nằm ngang ở dưới, các đỉnh đi ngược chiều kim đồng hồ |
| `regular A B E [flip]` | Đa giác đều dựng trên cạnh AB đã có, nằm bên trái hướng A→B; `flip` lật sang bên phải |
| `C = from A B angle d length L` | Điểm C sao cho góc BAC = d độ (dương là ngược chiều kim đồng hồ) và AC = L; bỏ `length` thì AC = AB, `ratio k` thì AC = k × AB |
| `C = from A angle d length L` | Điểm cách A một đoạn L theo hướng d độ (0° là sang phải) |
| `M = from A B angle d meet P Q` | Tia từ A hợp với AB góc d độ, cắt đường thẳng PQ tại M (hoặc `meet circle c [1 \| 2]`) |
| `P = dilate A from O ratio k` | Ảnh của A qua phép vị tự tâm O tỉ số k (k âm, phân số đều được) |
| `P = translate A by M N` | Ảnh của A qua phép tịnh tiến theo vectơ MN |
| `map A B C to A' B' C' PHÉP [nodraw] [dashed]` | Ảnh của cả hình qua một phép biến hình và vẽ luôn hình ảnh; `nodraw` để không vẽ |

`PHÉP` là một trong: `reflect over O`, `reflect over P Q`, `rotate around O angle d`, `dilate from O ratio k`, `translate by M N`. Vị tự, tịnh tiến và đối xứng tâm dùng được cả cho điểm không gian.

### Nét vẽ, tô màu

| Lệnh | Ý nghĩa |
| --- | --- |
| `seg A B [dashed \| thick]` | Đoạn thẳng |
| `path A B C ...` | Đường gấp khúc |
| `line A B`, `ray A B` | Đường thẳng, tia |
| `grid W H [step s] [at x y]` | Lưới ô vuông W × H ô |
| `fill VÙNG [minus VÙNG]... [gray \| light \| dark \| hatch \| white]` | Tô vùng, có thể trừ bớt vùng khác |

`VÙNG` là một trong: danh sách điểm `A B C`, `poly A B C`, `circle c`, `sector O A B`, `semicircle A B [flip]`. Ví dụ phần hình vuông nằm ngoài hình tròn nội tiếp: `fill A B C D minus circle c gray`.

Ngoài năm kiểu tô trên còn các mẫu đen trắng, in máy photo vẫn phân biệt được: `rhatch` (gạch chéo ngược), `cross` (gạch ô trám), `dots` (chấm), `vlines` (kẻ dọc), `hlines` (kẻ ngang). Các mẫu này dùng được ở mọi chỗ nhận kiểu tô, kể cả biểu đồ.

### Hình phẳng THPT

| Lệnh | Ý nghĩa |
| --- | --- |
| `H = orthocenter A B C` | Trực tâm |
| `O = circumcenter A B C`, `I = incenter A B C` | Tâm đường tròn ngoại tiếp, nội tiếp |
| `G = centroid A B C` | Trọng tâm |
| `c = circumcircle A B C`, `c = incircle A B C` | Vẽ đường tròn ngoại tiếp, nội tiếp |
| `J = excenter A B C`, `c = excircle A B C` | Tâm và đường tròn bàng tiếp trong góc A |
| `arcthrough A B C` | Cung tròn đi từ A qua B đến C |
| `D = bisector A B C` | Phân giác trong góc ABC cắt AC tại D |
| `T = tangent P c [1 \| 2]` | Tiếp điểm của tiếp tuyến kẻ từ P tới đường tròn c |
| `tangent A c` | Vẽ tiếp tuyến tại điểm A thuộc đường tròn c |
| `vec A B` | Vectơ AB (có mũi tên) |
| `axes xmin xmax ymin ymax [step s] [numbers] [grid]` | Hệ trục Oxy, vạch chia, ghi số, lưới |
| `ellipse a b [at x y] [foci F1 F2]` | Elip x²/a² + y²/b² = 1, có thể đặt tên hai tiêu điểm |
| `hyperbola a b [at x y] [foci F1 F2] [asymptotes] [range Y]` | Hypebol x²/a² − y²/b² = 1, có thể vẽ tiệm cận |
| `parabola p [at x y] [focus F] [directrix] [range Y]` | Parabol y² = 2px, có thể vẽ đường chuẩn |

### Hình không gian

Toạ độ không gian viết `A = (x, y, z)`: trục x sang phải, trục y hướng vào trong trang, trục z hướng lên. Hình được chiếu song song như sách giáo khoa: mặc định góc 45° và hệ số rút gọn 0,5 trên trục y. Với hình nón, hình trụ, mặt cầu nên dùng `view angle 90 ratio 0.35` để đáy là elip nằm ngang.

| Lệnh | Ý nghĩa |
| --- | --- |
| `view [oxyz] [angle d] [ratio k]` | Đổi góc và hệ số rút gọn của phép chiếu (viết trước mọi điểm không gian); `oxyz` dùng quy ước trục của hệ toạ độ Oxyz |
| `base A B C D square s` | Đáy hình vuông; cũng có `rect a b`, `parallelogram a b [angle d]` |
| `base A B C sides a b c`, `base A B C regular s` | Đáy tam giác với BC = a, CA = b, AB = c, hoặc tam giác đều |
| `base A B C D E regular s` | Đáy đa giác đều |
| `pyramid S A B C D height h [over H]` | Hình chóp; đỉnh S nằm trên tâm đáy hoặc trên điểm H |
| `prism A B C A' B' C' height h [shift dx dy]` | Lăng trụ đứng, hoặc lăng trụ xiên khi có `shift` |
| `box A B C D A' B' C' D' size a b c [at x y z]` | Hình hộp chữ nhật |
| `cone S O radius r height h [at x y z]` | Hình nón |
| `cylinder O O' radius r height h [at x y z]` | Hình trụ |
| `s = sphere center O radius r [at x y z] [noequator]` | Mặt cầu, kèm đường xích đạo |
| `s = sphere "phương trình" [center I] [noequator]` | Mặt cầu cho bằng phương trình; `center I` đặt tên cho tâm |
| `section M N P [light \| gray \| hatch \| nofill]` | Thiết diện của khối đã vẽ cắt bởi mặt phẳng (MNP) |
| `X = meetplane A B plane M N P` | Giao điểm đường thẳng AB với mặt phẳng (MNP) |
| `H = projplane S A B C` | Hình chiếu vuông góc của S lên mặt phẳng (ABC) |

Các lệnh `midpoint`, `on`, `foot`, `intersect`, `center`, `seg`, `path`, `polygon`, `mark right` và `check` dùng được cho cả điểm không gian. Nét liền hay nét đứt được tự chọn; muốn ép thì ghi `seg A B dashed` hoặc `seg A B solid`.

### Hệ toạ độ Oxyz

Theo quy ước lớp 12: trục Ox hướng chéo xuống bên trái (về phía người nhìn), trục Oy sang phải, trục Oz hướng lên. Lệnh `axes3` tự chuyển sang quy ước này, nên viết nó trước mọi điểm không gian. Phương trình viết như trong sách: `"2x − y + 3z − 6 = 0"`, `"x/2 + y/3 + z = 1"`, `"(x − 1)² + (y + 2)² + z² = 9"`; nhận cả `^2`, dấu phẩy thập phân và dấu trừ dài.

| Lệnh | Ý nghĩa |
| --- | --- |
| `axes3 xmax ymax zmax [step s] [ticks] [numbers]` | Ba trục toạ độ, tự đặt gốc O; `numbers` ghi số trên các trục |
| `coordlines M [box] [numbers]` | Đường gióng từ M xuống mặt (Oxy) và về ba trục; `box` vẽ cả hình hộp nhận OM làm đường chéo; `numbers` ghi toạ độ trên trục |
| `P = plane "phương trình" [box x0 x1 y0 y1 z0 z1]` | Mặt phẳng cho bằng phương trình, vẽ phần nằm trong hộp (mặc định là hộp của hệ trục) |
| `P = plane A B C [box ...]` | Mặt phẳng qua ba điểm, đặt tên để dùng lại |
| tuỳ chọn của `plane` | `light`, `gray`, `hatch`, `nofill` (kiểu tô); `label "(α)"`, `nolabel`, `labelat x y z` (nhãn); `nodraw` (chỉ đặt tên, không vẽ) |

Mặt phẳng đã đặt tên dùng được ở mọi chỗ cần mặt phẳng: `X = meetplane A B plane P`, `H = projplane S P`, `check perpplane A B P`, `check parallelplane A B P`.

### Biểu đồ thống kê

Mỗi file vẽ một biểu đồ, nét đen trắng như sách giáo khoa. Dòng đầu chọn loại biểu đồ, các dòng sau cho số liệu.

| Lệnh | Ý nghĩa |
| --- | --- |
| `chart bar [values] [guides] [size w h]` | Biểu đồ cột; nhiều dãy `series` thành biểu đồ cột kép, có chú giải |
| `chart line [values] [guides]` | Biểu đồ đoạn thẳng; `guides` kẻ đường gióng xuống trục hoành |
| `chart pie [percent \| values] [size r]` | Biểu đồ hình quạt tròn, bắt đầu từ phía trên, theo chiều kim đồng hồ; mặc định ghi phần trăm |
| `chart ... bw` | Bản in đen trắng: chỉ dùng trắng, gạch sọc, chấm, sọc đứng/ngang, không tô xám đặc (hình quạt tối đa 6 phần) |
| `chart histogram [values] [polygon] [guides]` | Biểu đồ tần số ghép nhóm; `polygon` vẽ thêm đa giác tần số |
| `categories "6A" "6B" ...` | Tên các cột, các điểm hoặc các phần của hình quạt |
| `classes 150 155 160 ...` | Đầu mút các nhóm (biểu đồ ghép nhóm); nhóm đầu không bắt đầu từ 0 thì trục hoành có dấu ngắt |
| `series ["Tên"] 12 18 9 ... [kiểu tô]` | Một dãy số liệu; tên dãy dùng cho chú giải |
| `xlabel "Lớp"`, `ylabel "Số học sinh"` | Tên trục hoành, trục tung |
| `yaxis [max m] [step s] [grid]` | Giá trị lớn nhất và bước chia trên trục tung (mặc định tự chọn), `grid` kẻ đường ngang |

Ví dụ biểu đồ cột kép:

```text
chart bar values
categories "6A" "6B" "6C" "6D"
series "Nam" 20 18 22 17 gray
series "Nữ" 16 21 15 19 hatch
xlabel "Lớp"
ylabel "Số học sinh"
yaxis max 25 step 5
```

Số trên biểu đồ viết dấu phẩy thập phân. Máy báo lỗi theo dòng khi số liệu thiếu, thừa hoặc âm, hay khi `max` nhỏ hơn số liệu lớn nhất.

### Sơ đồ Tiểu học

Mỗi file vẽ một sơ đồ (hoặc một biểu đồ). Nét đen trắng; phần thêm được gạch sọc, phần bớt vẽ nét đứt.

**Sơ đồ đoạn thẳng**

| Lệnh | Ý nghĩa |
| --- | --- |
| `tape [height h] [gap g]` | Mở sơ đồ đoạn thẳng; `height` là bề cao mỗi hàng, `gap` là khoảng cách giữa hai hàng, tính bằng cm khi in (mặc định 0,5 và 0,42) |
| `row "Số bé:" 3 [extra x ["nhãn"]] [less x ["nhãn"]] [right "chữ"] [kiểu tô]` | Một hàng gồm 3 phần bằng nhau; `extra` vẽ thêm đoạn dài x phần (gạch sọc), `less` bớt đi x phần (khung nét đứt); `right` ghi chữ ở cuối hàng, ví dụ `"? kg"` |
| `total "240"` | Ngoặc tổng bên phải, bao mọi hàng |
| `diff "12 học sinh"` | Mũi tên phần hơn giữa đầu hàng ngắn nhất và hàng dài nhất, có đường gióng nét đứt |

```text
tape
row "Số bé:" 3
row "Số lớn:" 5 extra 0.6 "6"
total "240"
```

**Sơ đồ chuyển động**

| Lệnh | Ý nghĩa |
| --- | --- |
| `motion [length L]` | Mở sơ đồ chuyển động |
| `stop A 0` | Mốc A ở vị trí 0 (đầu quãng đường) đến 1 (cuối); mốc ở hai đầu ghi tên sang hai bên, mốc giữa ghi tên bên dưới |
| `mover "Xe máy" from 0 right ["40 km/giờ"]` | Mũi tên xe xuất phát tại vị trí 0, đi sang phải (`left` là sang trái); mỗi xe một tầng phía trên quãng đường; xuất phát giữa hai mốc thì có đường gióng |
| `distance A B "120 km"` | Mũi tên kích thước quãng đường AB phía dưới, mỗi đoạn một tầng |

```text
motion
stop A 0
stop B 1
mover "Xe máy" from 0 right "40 km/giờ"
mover "Ô tô" from 1 left "60 km/giờ"
distance A B "120 km"
```

### Nhãn và ký hiệu

| Lệnh | Ý nghĩa |
| --- | --- |
| `label A B "12 cm"` | Ghi độ dài bên cạnh đoạn AB, tự chọn phía ngoài hình |
| `label A "text"` | Ghi chữ cạnh điểm A |
| `label angle A B C "60°"` | Ghi số đo hoặc tên góc vào trong góc ABC |
| `measure A B [unit "cm"] [digits n]` | Tự tính và ghi độ dài AB (mặc định 2 chữ số thập phân) |
| `measure angle A B C [digits n]` | Tự tính và ghi số đo góc ABC (mặc định làm tròn đến độ) |
| `measure area A B C ... [unit "cm"] [prefix "S = "]` | Tự tính diện tích đa giác, ghi ở giữa hình |
| `measure perimeter A B C ... [unit "cm"]` | Tự tính chu vi đa giác, ghi ở giữa hình |
| `mark right A B C` | Ký hiệu góc vuông tại B |
| `mark right B` | Ký hiệu góc vuông tại đỉnh B của đa giác đã vẽ |
| `mark equal A B, C D [n]` | Gạch bằng nhau (n = 1 đến 4 gạch) |
| `mark angle A B C [n]` | Cung đánh dấu góc tại B (n = 1 đến 3 cung); hai góc kề cùng được đánh dấu thì có khe nhỏ ở cạnh chung |
| `dot A`, `hide A`, `show A` | Chấm đậm tại điểm, ẩn tên, hiện tên |
| `labelpos A ne` | Đặt tên điểm theo hướng n, ne, e, se, s, sw, w, nw |

### Cài đặt

| Lệnh | Ý nghĩa |
| --- | --- |
| `width 8 cm` | Bề rộng hình khi in (mặc định 8 cm) |
| `font 12 pt` | Cỡ chữ (mặc định 12 pt) |
| `scale free` | Hình minh hoạ cố ý không theo tỉ lệ: bỏ qua phần tự kiểm nhãn số đo khớp với hình |

### Kiểm tra

| Lệnh | Đạt khi |
| --- | --- |
| `check collinear A B C` | A, B, C thẳng hàng |
| `check parallel A B C D` | AB song song CD |
| `check perp A B C D` | AB vuông góc CD |
| `check equal A B C D` | AB = CD |
| `check angle A B C d` | Góc ABC bằng d độ |
| `check equalangle A B C D E F` | Góc ABC bằng góc DEF |
| `check concyclic A B C D` | Bốn điểm cùng nằm trên một đường tròn |
| `check oncircle A c` | A nằm trên đường tròn c |
| `check concurrent A B C D E F` | Ba đường thẳng AB, CD, EF đồng quy |
| `check congruent A B C D E F` | Tam giác ABC bằng tam giác DEF (đúng thứ tự đỉnh) |
| `check similar A B C D E F` | Tam giác ABC đồng dạng với tam giác DEF (đúng thứ tự đỉnh) |
| `check tangent A B c` | Đường thẳng AB tiếp xúc với đường tròn c |
| `check tangent c d` | Hai đường tròn tiếp xúc (ghi rõ tiếp xúc trong hay ngoài) |
| `check coplanar A B C D` | Bốn điểm đồng phẳng |
| `check perpplane A B M N P` | Đường thẳng AB vuông góc với mặt phẳng (MNP) |
| `check parallelplane A B M N P` | Đường thẳng AB song song (hoặc nằm trong) mặt phẳng (MNP) |
| `check onplane A P` | A thuộc mặt phẳng P (tên mặt phẳng, hoặc ba điểm) |
| `check onsphere A s` | A thuộc mặt cầu s |

### Tự kiểm logic hình

Hình trong đề cũng là một lời khẳng định: học sinh đọc ký hiệu và dáng hình như đọc giả thiết. Vì vậy, ngoài các lệnh `check` do người ra đề viết, mỗi lần vẽ thư viện tự kiểm bảy nguyên tắc dưới đây. Lỗi được in thành dòng `KHÔNG ĐẠT ... tự kiểm: ...` kèm cách sửa, và lệnh vẽ trả mã lỗi 1 (hình vẫn được xuất để xem).

| Nguyên tắc | Ví dụ lỗi bị bắt |
| --- | --- |
| Các đoạn cùng số gạch phải bằng nhau | `mark equal A B, A C` khi AB ≠ AC |
| Ký hiệu không được đặt lên một phần đoạn mà điểm chia bị ẩn; khi ẩn, phải đánh dấu đủ mọi phần của đoạn nhìn thấy | AN = 1/4 AC mà chỉ đánh dấu AN và NQ với Q ẩn, người đọc sẽ hiểu AN = NC |
| Ký hiệu góc vuông chỉ đặt ở góc vuông thật | `mark right B A C` khi góc A bằng 72° |
| Các góc cùng số cung phải bằng nhau | `mark angle` hai góc khác số đo |
| Hình không được gợi ý điều đề không cho: góc lệch 90° dưới 4° mà không đánh dấu vuông bị coi là "trông như góc vuông" | Tam giác thường có góc 88,4° |
| Nhãn độ dài và nhãn góc phải khớp tỉ lệ hình (có đổi km, m, dm, cm, mm; `1.200 m` hiểu là 1200 m) | Hình chữ nhật 16 × 10 mà ghi cạnh ngắn "12 m"; Ta-lét ghi AM = 2, MB = 3, AN = 3 nhưng vẽ AN quá ngắn |
| Số thập phân viết dấu phẩy | Nhãn "2.5 cm" |

Hình cố ý không theo tỉ lệ thì thêm dòng `scale free`.

Khi trình bày, thư viện cũng giữ các quy ước: nét đen trắng, tên điểm chữ nghiêng, số đo chữ đứng; nhãn độ dài đặt ngoài hình và tránh nét vẽ, tên điểm, gạch bằng nhau, ký hiệu góc vuông và cung góc; nhãn nằm trên vùng gạch sọc hoặc chấm được lót nền trắng; hình ra đúng bề rộng `width`.

## Hình mẫu

Thư mục [examples](examples) có 10 bài lớp 5, 14 bài THPT, 18 bài lớp 6 đến 9, 4 bài hệ toạ độ Oxyz và 5 biểu đồ thống kê, hình đã vẽ nằm ở [docs/samples](docs/samples):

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
| `11-tam-giac-duong-thang-euler` | Trực tâm, trọng tâm, tâm ngoại tiếp thẳng hàng |
| `12-duong-tron-noi-tiep-phan-giac` | Đường tròn nội tiếp, phân giác |
| `13-tiep-tuyen` | Hai tiếp tuyến kẻ từ một điểm |
| `14-vecto-oxy` | Vectơ trên hệ trục Oxy |
| `15-elip` | Elip và hai tiêu điểm |
| `16-hypebol` | Hypebol và hai đường tiệm cận |
| `17-parabol` | Parabol, tiêu điểm, đường chuẩn |
| `18-chop-tu-giac-deu` | Hình chóp tứ giác đều |
| `19-chop-tam-giac-thiet-dien` | Hình chóp có cạnh bên vuông góc đáy, thiết diện |
| `20-lang-tru-dung` | Lăng trụ đứng tam giác |
| `21-hinh-hop-thiet-dien` | Hình hộp chữ nhật, thiết diện lục giác |
| `22-hinh-non` | Hình nón |
| `23-hinh-tru` | Hình trụ |
| `24-mat-cau` | Mặt cầu |
| `25-tia-phan-giac` | Lớp 6: tia phân giác của góc |
| `26-tam-giac-can` | Lớp 7: tam giác cân, hai tam giác bằng nhau |
| `27-doi-xung-tam` | Lớp 8: điểm đối xứng qua trung điểm, hình bình hành |
| `28-ta-let` | Lớp 8: định lý Ta-lét |
| `29-goc-noi-tiep` | Lớp 9: góc nội tiếp và góc ở tâm |
| `30-tu-giac-noi-tiep` | Lớp 9: tứ giác nội tiếp |
| `31-tiep-tuyen-va-day` | Lớp 9: góc tạo bởi tiếp tuyến và dây cung |
| `32-hai-duong-tron-cat-nhau` | Lớp 9: hai đường tròn cắt nhau, đường nối tâm |
| `33-tiep-tuyen-chung` | Lớp 9: hai đường tròn tiếp xúc ngoài, tiếp tuyến chung |
| `34-he-thuc-luong` | Lớp 9: hệ thức lượng trong tam giác vuông |
| `35-duong-trung-truc` | Lớp 7: đường trung trực của đoạn thẳng |
| `36-da-giac-deu` | Lớp 7: tam giác đều dựng ra ngoài hình vuông |
| `37-diem-theo-goc` | Lớp 6: góc cho trước số đo, điểm trên tia theo độ dài |
| `38-vi-tu-dong-dang` | Lớp 8 và lớp 11: phép vị tự, hai tam giác đồng dạng |
| `39-doi-xung-truc` | Lớp 8: tam giác đối xứng qua một đường thẳng |
| `40-duong-tron-bang-tiep` | Lớp 9: đường tròn bàng tiếp, phân giác trong và ngoài đồng quy |
| `41-hai-duong-tron-tiep-xuc` | Lớp 9: hai đường tròn tiếp xúc ngoài, tiếp tuyến chung trong và ngoài |
| `42-ghi-so-do` | Hình đáp án: máy tự ghi độ dài, góc, diện tích |
| `43-he-truc-oxyz` | Lớp 12: điểm trong hệ toạ độ Oxyz, đường gióng và toạ độ |
| `44-mat-phang-doan-chan` | Lớp 12: mặt phẳng theo phương trình đoạn chắn, hình chiếu của O |
| `45-mat-cau-phuong-trinh` | Lớp 12: mặt cầu cho bằng phương trình, tâm và bán kính |
| `46-mat-phang-song-song-truc` | Lớp 12: mặt phẳng song song trục Oz và mặt phẳng song song (Oxy) |
| `47-bieu-do-cot` | Lớp 6: biểu đồ cột, ghi số liệu trên đầu cột |
| `48-bieu-do-cot-kep` | Lớp 6: biểu đồ cột kép có chú giải |
| `49-bieu-do-doan-thang` | Lớp 7: biểu đồ đoạn thẳng, đường gióng |
| `50-bieu-do-quat-tron` | Lớp 7: biểu đồ hình quạt tròn, ghi phần trăm |
| `51-tan-so-ghep-nhom` | Lớp 10, 11: biểu đồ tần số ghép nhóm và đa giác tần số |

## Kiểm thử

```bash
npm test
# hoặc
node --test "test/*.test.ts"
```

Bộ kiểm thử phủ trình phân tích, báo lỗi theo dòng, các phép dựng hình phẳng và không gian, việc tự chọn nét khuất, thiết diện, lệnh `check`, hệ toạ độ Oxyz, biểu đồ, đầu ra SVG và PNG, và vẽ lại toàn bộ hình mẫu.

## Đưa hình vào Word

Word 365 chèn SVG trực tiếp (Insert > Pictures) và giữ đúng kích thước cm. Với Word bản cũ, dùng file PNG xuất bằng `--png`: ảnh 300 dpi, chèn vào là đúng cỡ in.

Chữ trong hình dùng Times New Roman. Máy không có phông này thì dùng phông thay thế cùng cỡ chữ (Liberation Serif, Tinos hoặc Nimbus Roman).

## Lộ trình

- Trang soạn thảo xem trước trực tiếp trên trình duyệt

## Giấy phép

[MIT](LICENSE) © 2026 Tu Nguyen
