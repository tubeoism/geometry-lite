# Prerequisites — geometry-lite

Đọc file này đầu mỗi phiên làm việc. Kiểm tra cái đã có, chỉ cài cái còn thiếu, cài trong phạm vi dự án (node_modules), không cài toàn cục.

## Bắt buộc
| Thành phần | Phiên bản | Kiểm tra | Ghi chú |
| --- | --- | --- | --- |
| Node.js | >= 22.18 | `node --version` | Chạy thẳng file `.ts` nhờ type stripping có sẵn, không cần biên dịch |

## Phụ thuộc npm
Bản đầu không có phụ thuộc npm nào. Kiểm thử dùng `node:test` có sẵn trong Node.

## Dự kiến (chưa cài, cần anh duyệt trước)
| Gói | Dùng để | Trạng thái |
| --- | --- | --- |
| @resvg/resvg-js | Đổi SVG sang PNG 300 dpi để chèn Word | Chờ duyệt |

## Lệnh
- Vẽ một hình: `node src/cli.ts examples/01-hcn-trung-diem.geo -o out/`
- Vẽ cả thư mục: `node src/cli.ts examples -o out/`
- Kiểm thử: `node --test "test/*.test.ts"` (hoặc `npm test`)
