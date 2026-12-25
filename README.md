# QuizMaster

Nền tảng thi trắc nghiệm trực tuyến cho giáo viên và học sinh.

| Thư mục | Nội dung |
| --- | --- |
| [`backend/`](backend/README.md) | API NestJS + MySQL |
| [`frontend/`](frontend/README.md) | Giao diện React + Vite |
| `e2e/` | Test giao diện bằng Playwright |
| `docs/` | Tài liệu kỹ thuật |

## Chạy trên máy

Cần Node.js 22 trở lên và MySQL 8.

```bash
# Backend: http://localhost:3000/api
cd backend
npm ci
cp .env.example .env      # điền DB_USERNAME, DB_PASSWORD
npm run build
npm run db:init           # tạo database và toàn bộ bảng
npm run start:dev

# Frontend: http://localhost:5173 (mở terminal khác)
cd frontend
npm ci
cp .env.example .env
npm run dev
```

Database mới chưa có tài khoản nào. Hãy đăng ký trên giao diện. Khi chưa cấu hình SMTP, đặt `ALLOW_DEV_OTP=true` trong `backend/.env` để mã OTP nằm trong response của API đăng ký (chỉ dùng trên máy cá nhân).

## Database cho bản chạy thật

Dùng được MySQL 8 hoặc TiDB Cloud (tương thích MySQL). Với một database mới, còn trống:

```bash
cd backend
npm ci
npm run build
npm run db:setup-cloud
```

Lệnh hỏi thông tin kết nối (không đọc từ `.env`), tạo toàn bộ bảng, tạo tài khoản admin đầu tiên rồi in ra các biến `DB_*` cần đặt cho backend. Lệnh từ chối database đã có bảng của ứng dụng khác.

## Test giao diện (E2E)

Bộ E2E chỉ chạy với MySQL local ở cổng 3307, database `quizmaster`. Tạo bảng trong database đó bằng `npm run db:init` (đặt `DB_PORT=3307`), rồi:

```bash
npm ci
npx playwright install chromium
cp .env.example .env      # điền các biến E2E_DB_*
npm run test:e2e
```

## CI

Mỗi pull request chạy build, lint, unit test, dựng database từ migration, integration test và `npm audit` (chặn lỗ hổng mức critical). Xem `.github/workflows/ci.yml`.

## Cập nhật thư viện

Sau khi sửa `package.json` trong `backend/`, hãy chạy `npx npm@11 install` rồi `npm install`, và kiểm tra lại bằng `npm ci`. npm 10 có lỗi khiến `npm install <gói>` dừng với thông báo `Cannot read properties of null (reading 'edgesOut')`.
