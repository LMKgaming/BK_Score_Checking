# BK Score & GPA Planner

Bộ công cụ mã nguồn mở dành cho sinh viên HCMUT: tính **GPA tích lũy chính xác 2–4 chữ số** (tránh nhầm lẫn số làm tròn 1 chữ số trên MyBK), **dự đoán xếp loại tốt nghiệp theo chuẩn làm tròn 2 chữ số `0,01` (TB 280/TB-ĐHBK-ĐT, 12/02/2026 — áp dụng từ HK1/2026–2027 & đợt TN 04/2027)** (`3.595 → 3.60` Xuất sắc), phân biệt đúng **học cải thiện** (không tính 5%) và **học lại môn không đạt** (tính 5% theo [quy định BKSI](https://mybk.hcmut.edu.vn/bksi/vi/blog/cac-cau-hoi-lien-quan-den-tot-nghiep)), áp dụng quy định **lấy điểm lần học cuối cùng từ HK3/2026–2027 (`20263`) theo TB 436/TB-ĐHBK**, **giả lập kịch bản học cải thiện**, và **xem điểm sớm từ API hệ thống cũ**.

Hỗ trợ 3 cách sử dụng dùng chung một lõi tính toán `@bksc/core`:
1. **Tiện ích trình duyệt (Chrome / Edge / Cốc Cốc — MV3)** *(Khuyên dùng — không cần nhập mật khẩu)*
2. **Web App + Backend Proxy HTTP stateless** *(Dùng được trên cả điện thoại)*
3. **CLI Terminal (`npm start`)** *(Đã bỏ Puppeteer, đăng nhập HTTP thuần nhanh ~1.4 giây)*

---

## Yêu cầu
- Node.js `>= 22.0.0` và npm.
- Cài đặt dependency toàn monorepo tại thư mục gốc:
  ```bash
  npm install
  ```

---

## 1. Sử dụng Chrome / Edge / Cốc Cốc Extension (Khuyên dùng)

Extension đọc trực tiếp token `#hid_Token` từ tab `mybk.hcmut.edu.vn/app/` mà bạn đã tự đăng nhập qua CAS của trường — **không bao giờ yêu cầu nhập mật khẩu BKNetID vào tiện ích**.

### Build & đóng gói
```bash
npm run build:extension
npm run zip:extension
```
Kết quả:
- Thư mục unpacked: `apps/extension/dist`
- File nén phát hành: `apps/extension/bk-score-gpa-planner-extension.zip`

### Cài đặt trên máy
1. Mở `chrome://extensions` (hoặc `edge://extensions`).
2. Bật **Developer mode (Chế độ dành cho nhà phát triển)**.
3. Chọn **Load unpacked (Tải tiện ích đã giải nén)** và trỏ vào `apps/extension/dist`.
4. Đăng nhập MyBK trên trình duyệt, sau đó bấm icon **BK Score & GPA Planner** để mở Side Panel (có nút **Mở tab lớn** để xem toàn màn hình).

Xem thêm thông tin xuất bản và giải trình quyền tại [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md).

---

## 2. Sử dụng Web App + Backend Proxy HTTP stateless

Dành cho khi muốn mở trên điện thoại hoặc máy chưa cài extension. Backend xử lý đăng nhập CAS hoàn toàn trong RAM để lấy token rồi hủy mật khẩu ngay — không database, không ghi log `req.body`/`Authorization`, có giới hạn tần suất (rate limit) và header `Cache-Control: no-store`.

### Chạy cục bộ (dev)
Mở 2 terminal tại thư mục gốc:
```bash
# Terminal 1 — Backend API (http://localhost:3001)
npm run dev:api

# Terminal 2 — Web App (http://localhost:5173)
npm run dev:web
```

### Build & Deploy production

#### Deploy miễn phí trọn đời lên Vercel (Khuyên dùng)
Dự án đã cấu hình sẵn `vercel.json` và hàm serverless `api/[...route].js` để chạy cả giao diện web lẫn API proxy trên **cùng một domain** tại region Singapore (`sin1`), không ngủ đông và không cần thẻ ngân hàng:
1. Đẩy code lên kho GitHub của bạn.
2. Đăng nhập [Vercel](https://vercel.com) (gói **Hobby** miễn phí), chọn **Add New → Project** và import repo.
3. Giữ nguyên cài đặt mặc định (Vercel tự đọc `vercel.json`, không cần thêm biến môi trường) rồi bấm **Deploy**.

#### Deploy tách rời bằng Docker / Static Host
- **Backend (`apps/api`)**: Có sẵn `apps/api/Dockerfile` để deploy lên Render, Railway, Fly.io hoặc VPS. Cấu hình biến môi trường theo `apps/api/.env.example`:
  - `PORT` (mặc định `3001`)
  - `ALLOWED_ORIGIN` (domain frontend, phân tách dấu phẩy)
  - `RATE_LIMIT_MAX` (mặc định `10` lần / 15 phút mỗi IP cho `/api/auth/login`)
- **Frontend (`apps/web`)**: Cấu hình `VITE_API_BASE_URL` theo `apps/web/.env.example`, sau đó chạy:
  ```bash
  npm run build:web
  ```
  Deploy thư mục `apps/web/dist` lên Vercel, Netlify, Cloudflare Pages hoặc GitHub Pages.

---

## 3. Sử dụng CLI gốc

```bash
npm start
```
Nhập `BKNetID` (hoặc email `@hcmut.edu.vn`), mật khẩu và mã học kỳ (`252`, `261`...). CLI hiển thị bảng điểm thành phần từ API cũ kèm phần tổng kết **GPA tích lũy chính xác 2–4 chữ số** và dự đoán xếp loại tốt nghiệp.

---

## Cấu trúc Monorepo

- `packages/core`: Lõi ESM thuần (`@bksc/core`) — tính GPA, dự đoán xếp loại 2 chữ số, giả lập what-if, đăng nhập CAS HTTP thuần, MyBK API client.
- `packages/ui`: Giao diện React 4 tab dùng chung (`@bksc/ui`) cho cả Web App và Extension.
- `apps/api`: Express 5 backend proxy stateless.
- `apps/web`: Vite + React web app.
- `apps/extension`: Chrome/Edge Manifest V3 extension (Side Panel + Full Dashboard).

## Kiểm thử & Build toàn bộ
```bash
npm test
npm run build
```

## Cam kết bảo mật
Mã nguồn mở 100% để mọi sinh viên có thể tự kiểm tra trước khi dùng. Công cụ không thu thập dữ liệu cá nhân nhạy cảm (CCCD, số điện thoại, ngày sinh, địa chỉ, email cá nhân), không lưu mật khẩu, không có analytics hay bên thứ ba theo dõi.
