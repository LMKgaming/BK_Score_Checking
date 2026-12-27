# BK Score & GPA Planner

Bộ công cụ mã nguồn mở giúp sinh viên HCMUT tính GPA chính xác, dự đoán xếp loại tốt nghiệp và thử tính điểm trực tiếp từ dữ liệu MyBK.

- Tính GPA tích lũy chính xác 2–4 chữ số thay vì số làm tròn 1 chữ số trên MyBK.
- Dự đoán xếp loại tốt nghiệp theo chuẩn làm tròn `0,01` của TB 280/TB-ĐHBK-ĐT, tách riêng học cải thiện với học lại môn không đạt dưới ngưỡng 5%, và áp dụng quy định lấy điểm lần học cuối từ HK `20263` theo TB 436/TB-ĐHBK.
- Giả lập kịch bản học tập và tự điền môn theo chương trình đào tạo.
- Bảng điểm học kỳ tích hợp xem điểm sớm cùng chế độ xem chương trình học hai khung cuộn độc lập.

## Cài Extension — khuyên dùng

Extension đọc trực tiếp phiên MyBK bạn đã tự đăng nhập trên trình duyệt nên không yêu cầu nhập mật khẩu.

1. Tải file `bk-score-gpa-planner-extension.zip` tại [GitHub Releases](https://github.com/LMKgaming/BK_Score_Checking/releases/latest) và giải nén.
2. Mở `chrome://extensions`, `edge://extensions` hoặc `coccoc://extensions`.
3. Bật **Developer mode**.
4. Chọn **Load unpacked** và trỏ vào thư mục vừa giải nén.

Xem thông tin đóng gói và khai báo quyền cho Store tại [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md).

## Chạy Web App và CLI

Yêu cầu Node.js `>= 22.0.0`. Cài dependency một lần tại thư mục gốc:

```bash
npm install
```

- **Web App cục bộ**: mở hai terminal chạy `npm run dev:api` và `npm run dev:web`.
- **Deploy miễn phí lên Vercel Hobby**: import repo vào [Vercel](https://vercel.com) và bấm **Deploy** — dự án đã cấu hình sẵn `vercel.json` và `api/[...route].js`, không cần thêm biến môi trường.
- **CLI**: chạy `npm start`, nhập BKNetID hoặc email `@hcmut.edu.vn`, mật khẩu và mã học kỳ.

## Phát triển và cấu trúc

```bash
npm test
npm run build
```

Monorepo gồm `@bksc/core` chứa lõi tính điểm và CAS client, `@bksc/ui` chứa giao diện React 3 tab dùng chung, `apps/web` và `apps/api` cho bản web stateless, cùng `apps/extension` cho tiện ích Chrome/Edge MV3.

## Bảo mật

Dự án không lưu mật khẩu, không thu thập dữ liệu cá nhân nhạy cảm và không gửi dữ liệu sang máy chủ bên thứ ba.
