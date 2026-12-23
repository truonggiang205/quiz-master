# QuizMaster Backend

REST API và WebSocket của QuizMaster: NestJS 12, TypeORM, MySQL 8.

Cách cài đặt toàn bộ dự án nằm ở [README gốc](../README.md).

## Lệnh thường dùng

| Lệnh | Tác dụng |
| --- | --- |
| `npm run start:dev` | Chạy API ở chế độ phát triển, tự tải lại |
| `npm run build` / `npm run start:prod` | Build và chạy bản production |
| `npm test` | Unit test |
| `npm run test:integration` | Test với MySQL thật (cần các biến `E2E_*`, xem `.env.example` ở thư mục gốc) |
| `npm run lint` | Kiểm tra mã bằng oxlint |
| `npm run db:init` | Tạo database local từ đầu, chạy lại nhiều lần được |
| `npm run db:check-drift` | Báo lỗi nếu entity có bảng/cột chưa có migration |

`db:init` và `db:check-drift` chạy từ `dist/`, nên cần `npm run build` trước.

## Thay đổi cấu trúc database

`synchronize` luôn tắt. Mọi thay đổi schema đi qua migration:

1. Sửa entity.
2. Viết migration mới trong `src/migrations/`. Không sửa `baseline-schema.statements.ts`.
3. Thêm migration vào danh sách trong `src/scripts/init-local-database.ts`.
4. Chạy `npm run build && npm run db:init && npm run db:check-drift`. CI chạy lại đúng các bước này trên database trống.

Trên database production, chạy từng lệnh `npm run migration:*` sau khi đã sao lưu. Mỗi lệnh đòi biến xác nhận riêng và sẽ nêu rõ biến còn thiếu. `migration:baseline` chỉ dành cho database trống và từ chối chạy nếu đã có bảng.

## Tài liệu API

Swagger ở `http://localhost:3000/api/docs` khi chạy local.
