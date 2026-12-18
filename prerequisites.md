# Prerequisites — geometry-lite

Đọc file này đầu mỗi phiên làm việc. Kiểm tra cái đã có, chỉ cài cái còn thiếu, cài trong phạm vi dự án (node_modules), không cài toàn cục.

## Bắt buộc
| Thành phần | Phiên bản | Kiểm tra | Ghi chú |
| --- | --- | --- | --- |
| Node.js | >= 22.18 | `node --version` | Chạy thẳng file `.ts` nhờ type stripping có sẵn, không cần biên dịch |

## Phụ thuộc npm
| Gói | Phiên bản | Giấy phép | Dùng để | Cài |
| --- | --- | --- | --- | --- |
| @resvg/resvg-js | ^2.6.2 | MPL-2.0 | Đổi SVG sang PNG 300 dpi để chèn Word | Không bắt buộc. `npm install` trong thư mục dự án (anh Tu duyệt 17/12/2026) |

Chưa cài @resvg/resvg-js thì lệnh `--png` tự dùng LibreOffice (`soffice --version`), nếu máy có. Không có cả hai thì chỉ xuất được SVG.

Kiểm thử dùng `node:test` có sẵn trong Node. Chỉ xuất SVG thì không cần cài gói nào.

## Phông chữ
Hình dùng Times New Roman. Trên Linux không có phông này, PNG dùng phông thay thế cùng cỡ: Liberation Serif, Tinos hoặc Nimbus Roman (cài một trong số đó, ví dụ gói `fonts-liberation`).

## Lệnh
- Vẽ một hình: `node src/cli.ts examples/01-hcn-trung-diem.geo -o out/`
- Vẽ cả thư mục: `node src/cli.ts examples -o out/`
- Thêm PNG 300 dpi: `node src/cli.ts examples -o out/ --png`
- Kiểm thử: `node --test "test/*.test.ts"` (hoặc `npm test`)
