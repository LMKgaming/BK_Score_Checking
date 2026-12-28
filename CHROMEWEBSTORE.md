# Chrome Web Store Listing — BK Score & GPA Planner

**Last Updated:** 2026-12-25
**Version:** 1.0.0
**Category:** Education / Productivity
**Primary Language:** Vietnamese (vi)

## Store Name
`BK Score & GPA Planner`

## Short Summary (≤ 132 chars)
Tính GPA, dự đoán xếp loại tốt nghiệp và thử điểm trực tiếp từ MyBK.

## Detailed Description

### Tiếng Việt
BK Score & GPA Planner giúp sinh viên Trường Đại học Bách Khoa (ĐHQG-HCM) theo dõi kết quả học tập chính xác và lập kế hoạch cải thiện điểm số ngay bên cạnh trang MyBK:

- **GPA chính xác 2–4 chữ số**: Tự động tính lại từ từng môn học gốc để tránh nhầm lẫn do hiển thị làm tròn 1 chữ số trên MyBK. Tách rõ tín chỉ tính GPA và tín chỉ miễn/chuyển điểm.
- **Dự đoán xếp loại tốt nghiệp theo chuẩn 2 chữ số**: Cho biết điểm trung bình tối thiểu cần đạt cho số tín chỉ còn lại để chạm các mốc Trung bình (1.995 → 2.00), Khá (2.495 → 2.50), Giỏi (3.195 → 3.20) và Xuất sắc (3.595 → 3.60), kèm phân biệt rõ học cải thiện (không tính 5%) và học lại môn không đạt (tính ngưỡng 5%).
- **Giả lập kịch bản điểm (What-if)**: Thêm môn sắp học theo khối kiến thức còn thiếu, chọn học cải thiện các môn điểm thấp để xem GPA thay đổi tức thì, hỗ trợ lưu và xuất/nhập kịch bản.
- **Xem điểm sớm**: Kiểm tra điểm thành phần và điểm tổng kết học kỳ mới nhất từ hệ thống bảng điểm cũ, có thể bật/tắt ghép điểm sớm vào GPA dự kiến.
- **Không cần nhập mật khẩu**: Chỉ đọc phiên đăng nhập hiện có sau khi bạn tự đăng nhập trên trang xác thực chính thức của trường. Mọi xử lý diễn ra trực tiếp trên thiết bị của bạn.
- **Chế độ dữ liệu mẫu**: Nút **Xem thử với dữ liệu mẫu** cho phép người mới và đội kiểm duyệt trải nghiệm toàn bộ giao diện, biểu đồ, bộ thử điểm và bảng điểm mà không cần tài khoản MyBK.

### English
BK Score & GPA Planner helps HCMUT students track exact grades and plan graduation honors right beside MyBK:

- **Exact 2–4 decimal GPA**: Recalculates cumulative GPA from individual course records so you are not misled by 1-decimal rounding, separating graded credits from transferred/exempt credits.
- **2-decimal honors prediction**: Shows the minimum average needed over remaining credits for Average, Good, Very Good, and Excellent tiers, with alerts when retaken credits exceed 5%.
- **What-if grade simulator**: Add upcoming courses from unfinished curriculum blocks and try retaking lower-graded courses to see projected GPA updates immediately. Save or export/import scenarios anytime.
- **Early grade viewer**: Inspect component and final grades before full synchronization, with an optional toggle to include them in GPA projections.
- **No password entered into the extension**: Works directly from your existing signed-in MyBK session. Everything runs locally in your browser with no external server.
- **Built-in Demo Mode**: Click **Xem thử với dữ liệu mẫu** to explore the full dashboard, charts, simulator, and transcript with synthetic data — no MyBK account required (ideal for first-time users and store reviewers).

## Permissions Justification

| Permission | Justification (Plain English) |
| --- | --- |
| `sidePanel` | Opens the GPA calculator, honors predictor, and early grade viewer in a resizable side panel beside MyBK without covering the page. |
| `tabs` | Checks whether a MyBK tab is already open and opens the official HCMUT sign-in page or a full-tab dashboard view when the user clicks those buttons. |
| `scripting` | Reads the active MyBK session token from an already-signed-in `mybk.hcmut.edu.vn/app/*` tab when the user opens the panel after restarting the browser or reloading the extension. |
| `storage` | Temporarily stores the active MyBK session token in browser session storage so it clears automatically when the browser closes. |
| `host_permissions`: `https://mybk.hcmut.edu.vn/*` | Requests the student's transcript, curriculum progress, and early grade details directly from MyBK on the user's device without sending data to any third-party server. |

## Privacy & Data Use Disclosure
- **Remote data collection:** None. No analytics, telemetry, ads, or external backend servers are used by this extension.
- **Credentials:** The extension never prompts for, reads, or stores the student's BKNetID password.
- **Local storage:** The MyBK session token is held only in temporary browser session storage and cleared when signing out or closing the browser. Theme preference and optional simulator scenarios are stored locally on the user's device.
- **Personal data exclusion:** Citizen ID, phone number, birth date, home address, and personal email are discarded and never displayed or saved.
- **Source code:** Publicly auditable at https://github.com/LMKgaming/BK_Score_Checking.

### Privacy Policy Summary (for CWS Dashboard)
This extension connects solely to `https://mybk.hcmut.edu.vn` on behalf of the signed-in student to display grades, curriculum progress, and GPA simulations inside the browser. It does not collect, sell, share, or transmit any user data to the developer or any third party.

## Pre-Publish Checklist
- [ ] All icons generated at exact sizes (`16x16`, `48x48`, `128x128` PNG) inside `apps/extension/dist/icons/`.
- [ ] At least 1 screenshot (1280×800 or 640×400) prepared from the live Extension dashboard.
- [ ] Live privacy policy URL published (e.g. GitHub Pages or repo README section) matching this disclosure.
- [ ] ZIP package (`apps/extension/bk-score-gpa-planner-extension.zip`) built from `dist/` only, excluding `.git/`, `node_modules/`, `.env`, and `CHROMEWEBSTORE.md`.

## Version History
- **1.0.0 (2026-12-25):** Initial Chrome/Edge Manifest V3 release featuring Side Panel + Full Dashboard tab, exact 2–4 decimal cumulative GPA, 2-decimal honors predictor, what-if simulator, and early grade viewer with optional GPA merge.
