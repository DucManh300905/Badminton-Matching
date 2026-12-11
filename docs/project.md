# Tổng quan dự án — Badminton Matching

> Đồ án cá nhân: An Đức Mạnh (MSSV 23110310). Cập nhật: 10/12/2026 (bản `v1.4.0`).
> Tài liệu liên quan: [Charter](01-project-charter.md) · [API.md](API.md) · [database.md](database.md) · [QUALITY.md](QUALITY.md) · [TEST-REPORT.md](TEST-REPORT.md) · [RISKS.md](RISKS.md) · [GIT.md](GIT.md)

## 1. Mục tiêu và phạm vi

Nền tảng web cho người chơi cầu lông vãng lai: **đăng kèo thiếu người, tìm kèo còn chỗ và tham gia ngay**, thay cho việc đăng bài tự do trong các hội nhóm. Sau buổi chơi, chủ kèo **chia chi phí theo từng khoản** (sân, cầu, nước, ăn…; mỗi khoản chọn người cùng chịu) và **thu tiền bằng mã QR VietQR** có đúng số tiền của từng người, kèm trạng thái "đã trả / còn thiếu". Đây là trọng tâm nghiên cứu từ Charter 2.0 (24/11/2026).

Quanh hai luồng chính có các tiện ích: kho cầu, ảnh bill và hóa đơn PDF, ảnh chuyển khoản, nhắn tin trong kèo, số liên hệ của kèo, Tổng quan / Cài đặt / chế độ tối.

Phạm vi chi tiết, mục tiêu đo được và câu hỏi nghiên cứu RQ1 – RQ3: [Charter](01-project-charter.md) mục 3 – 5. Chức năng "dán bài → tự điền" (bộ trích xuất bài đăng) **đã bỏ ngày 24/11/2026** ([Charter](01-project-charter.md) mục 14); code cũ còn trong lịch sử Git (tag `v0.2.0`).

**Lộ trình:** giai đoạn 1 là **ứng dụng web** (phạm vi đồ án, hạn hoàn thành 15/12/2026, đã phát hành `v1.0.0` ngày 03/12/2026). Giai đoạn 2 là **app di động** bằng React Native + Expo, làm sau khi bảo vệ, dùng lại nguyên backend và API ([WBS](02-wbs.md) mục 5).

## 2. Công nghệ

| Phần | Công nghệ | Lý do chọn |
|---|---|---|
| Backend | Node.js 24 LTS, Express 5 (CommonJS) | Phổ biến, nhẹ; Node 24 còn được hỗ trợ tới 04/2028 |
| CSDL | MongoDB 8 (replica set) + Mongoose 9 | Có transaction: chống tranh chỗ, ghi thao tác và nhật ký cùng lúc |
| Xác thực | JWT (hạn 7 ngày, kèm `tokenVersion`) + bcryptjs | Không lưu phiên phía server; đổi mật khẩu làm mọi token cũ hết hiệu lực |
| Kiểm tra dữ liệu | express-validator (ở route) + schema Mongoose (ở model) | Hai lớp bảo vệ |
| Bảo mật | helmet, cors, express-rate-limit | Header an toàn, chỉ cho web của dự án gọi, chống dò mật khẩu |
| Thời gian thực | ws 8 (WebSocket tại `/api/ws`) | Tin nhắn mới đến ngay, không cần tải lại |
| Ảnh | multer + sharp | Nhận ảnh ≤ 5 MB, đổi sang WebP, cắt cỡ, xóa EXIF / GPS |
| Email | nodemailer 10 (Gmail SMTP) | Mã OTP quên mật khẩu, báo chủ kèo có ảnh chuyển khoản |
| Mã QR | Chuỗi VietQR (chuẩn EMVCo / NAPAS) tự sinh ở backend (`utils/vietqr.js`); thư viện `qrcode` vẽ ảnh ở frontend | Không phụ thuộc dịch vụ ngoài; QR quét được bằng mọi app ngân hàng |
| Frontend | React 19, Vite 8, TypeScript, React Router 7, Axios | Kiểm tra kiểu khi build, phát hiện sớm khi API đổi |
| Giao diện | CSS thuần (`frontend/src/styles/`), biến màu cho chế độ sáng / tối; icon SVG tự vẽ | Không phụ thuộc thư viện; cùng một bộ màn hình kiểu app cho điện thoại và máy tính (máy tính: thanh điều hướng bên trái, nội dung một cột); PWA cài được |
| Hóa đơn PDF | html-to-image + jsPDF, chỉ tải khi bấm "Tải PDF" | Tạo PDF ngay trong trình duyệt, chạy được cả khi mở như app trên điện thoại |
| Kiểm thử | Jest + Supertest + MongoDB trong RAM; Vitest + Testing Library; Puppeteer (E2E) | Test chạy độc lập, không cần cài CSDL; E2E trên Chrome thật ([TEST-REPORT.md](TEST-REPORT.md)) |
| CI | GitHub Actions | Chạy test trên mọi push và Pull Request |
| Triển khai | Cloudflare → Nginx → PM2 (cổng 8080) trên máy chủ Ubuntu | [DEPLOY.md](DEPLOY.md) |

## 3. Kiến trúc

### 3.1 Kiểu kiến trúc: modular monolith

Một ứng dụng backend duy nhất, chia **theo chức năng** thành 10 module. Mỗi module tự chứa routes → controller → service → model. Quy tắc nghiệp vụ của kèo và chi phí tách thành hàm thuần (`post.rules.js`, `post.costs.js`), không phụ thuộc CSDL, nên kiểm thử nhanh và dễ đọc. Module nào gọi module nào: [API.md](API.md) mục 2.2 (Hình 6).

![Kiến trúc phân lớp của API](diagrams/API.drawio.png)

Bản vẽ gốc sửa được (5 trang: kiến trúc, danh sách endpoint, luồng ghép kèo, luồng chi phí và thu tiền, luồng báo cáo và quản trị): [diagrams/api.drawio](diagrams/api.drawio). Sơ đồ dữ liệu: [diagrams/database.drawio](diagrams/database.drawio), giải thích trong [database.md](database.md).

| Module | Đường dẫn | Việc chính |
|---|---|---|
| `auth` | `/api/auth` | Đăng ký, đăng nhập, đổi mật khẩu, quên mật khẩu bằng mã OTP |
| `user` | `/api/users` | Hồ sơ, số điện thoại, tài khoản nhận tiền, ảnh đại diện, thanh dưới, kèo của tôi |
| `post` | `/api/posts` | Kèo, tham gia / rời / hủy, chi phí, đã trả, điểm danh, ảnh bìa / bill / chuyển khoản, số liên hệ, nhật ký sự kiện |
| `shuttle` | `/api/shuttles` | Kho cầu, nhập thêm, thống kê |
| `chat` | `/api/chats`, `/api/ws` | Nhóm theo kèo, nhắn riêng, tin chưa đọc, chặn; WebSocket đẩy tin mới |
| `research` | lệnh `npm run export:research`; `/api/admin/research` | Tính và xuất số liệu nghiên cứu ẩn danh (lệnh máy chủ và trang quản trị dùng chung) |
| `report`, `admin` | `/api/posts/:id/report`…; `/api/admin/*`; lệnh `npm run admin` | Báo cáo kèo, phản hồi điểm danh; tài khoản và token quản trị riêng; trang quản trị và lệnh máy chủ dùng chung một tầng xử lý |
| `rating` | `/api/posts/:id/ratings` | Đánh giá trình độ người cùng kèo sau buổi chơi |
| `reliability` | `/api/users/me/reliability` | Độ tin cậy (tỷ lệ có mặt), hạn chế tham gia khi vắng nhiều (BR-21) |

Luồng xử lý khi người dùng bấm **"Tham gia kèo"**:

1. Frontend gọi `POST /api/posts/:id/join` kèm JWT.
2. `auth.middleware` giải mã token, đọc lại người dùng trong CSDL (giới tính, trình độ, `tokenVersion`).
3. `post.service` kiểm tra hạn chế tham gia (BR-21: vắng 2 lần trong 30 ngày → `409 JOIN_RESTRICTED`), rồi mở **transaction**: đọc kèo → `post.toRules()` → `rules.joinPost()` áp BR-06…BR-11 và BR-20 (kèo đang ẩn) → ghi lại danh sách người tham gia → ghi nhật ký `join` (và `full` nếu vừa đủ người) vào `postevents`.
4. Nếu hai người bấm cùng lúc, MongoDB báo xung đột ghi cho transaction đến sau; transaction đó tự chạy lại, đọc thấy chỗ đã bị lấy và trả `409 NO_SLOT` / `POST_NOT_OPEN`.

Sơ đồ tuần tự (ảnh từng trang của [diagrams/api.drawio](diagrams/api.drawio), giải thích trong [API.md](API.md) mục 2.1): [ghép kèo](diagrams/api-3-ghep-keo.png) (đăng → tìm → tham gia, kể cả trường hợp hai người cùng lấy chỗ cuối), [chia chi phí và thu tiền](diagrams/api-4-chi-phi-thu-tien.png) (thu tiền QR → ảnh chuyển khoản → đánh dấu đã trả), [báo cáo và quản trị](diagrams/api-5-bao-cao-quan-tri.png) (báo cáo kèo → tự ẩn → quản trị viên xử lý trên trang quản trị hoặc bằng lệnh).

### 3.2 Cấu trúc thư mục

```
backend/src/
├─ app.js                 Tạo app Express (dùng chung cho server và test)
├─ server.js              Đọc .env, kiểm tra cấu hình, kết nối MongoDB, mở cổng, gắn WebSocket
├─ config/                database.js (kết nối + cảnh báo replica set), mongoose.js (plugin toJSON)
├─ middlewares/           auth, error, validate, rateLimit
├─ modules/
│  ├─ auth/               đăng ký, đăng nhập, đổi / quên mật khẩu, ký JWT
│  ├─ user/               model User, hồ sơ, rule express-validator dùng chung
│  ├─ post/               model, rules (BR), costs (chi phí), service (transaction), serializer, nhật ký sự kiện
│  ├─ shuttle/            kho cầu
│  ├─ chat/               model, service (quyền, thời hạn), hub WebSocket
│  ├─ report/             báo cáo kèo, phản hồi điểm danh, tự ẩn kèo (BR-20)
│  ├─ admin/              tài khoản quản trị, API trang quản trị, lệnh máy chủ, nhật ký thao tác
│  ├─ rating/             đánh giá trình độ sau buổi chơi
│  ├─ reliability/        độ tin cậy, hạn chế tham gia (BR-21)
│  └─ research/           tính số liệu và xuất CSV
└─ utils/                 AppError, giờ VN, ảnh, email, VietQR, ngân hàng, số điện thoại, mật khẩu, script

frontend/src/
├─ admin/                 giao diện quản trị /quan-tri (gói tải sau riêng): khung, Tổng quan, Báo cáo, Người dùng, Nhật ký, Số liệu
├─ api/                   client.ts (axios, JWT, dịch mã lỗi) + mỗi tài nguyên một file
├─ components/            Layout, SideRail (máy tính), TabBar (điện thoại), bảng lọc, thẻ chi phí / thanh toán, ảnh, Icon…
├─ context/               AuthContext (đăng nhập), ChatContext (WebSocket, tin chưa đọc)
├─ pages/                 15 trang (6 trang ít dùng tải sau khi mở tới)
├─ utils/                 chi phí, bộ lọc, định dạng, ảnh, PDF, chia sẻ, danh mục tiện ích, giao diện
├─ types.ts               kiểu dữ liệu dùng chung
└─ styles/                CSS chia theo khu vực (index.css nạp theo thứ tự, biến màu ở tokens.css)

e2e/                      15 luồng kiểm thử E2E trên Chrome (npm test)
```

### 3.3 Nguyên tắc kỹ thuật

- **Không tin dữ liệu từ client:** route chỉ lấy đúng các trường cho phép; người dùng không tự đặt được chủ kèo, trạng thái, người tham gia, `tokenVersion`; số tiền khoản cầu theo số quả do server tính.
- **Không tin dữ liệu trong JWT:** mỗi request đọc lại người dùng trong CSDL.
- **Một định dạng lỗi duy nhất** `{ success, message, code, errors }`; frontend hiển thị theo `code` ([API.md](API.md) mục 4).
- **Ghi cùng nhau hoặc cùng không ghi:** thao tác trên kèo và nhật ký sự kiện của nó nằm trong một transaction.
- **Giờ Việt Nam:** CSDL lưu UTC; mọi phép tính "ngày" (lọc theo ngày, thống kê, xuất số liệu) đi qua `utils/vnTime.js`, vì server và CI có thể chạy ở múi giờ khác.
- **Không lộ thông tin cá nhân:** API công khai chỉ trả tên hiển thị và ảnh đại diện; không trả email người khác; số điện thoại, số tài khoản, chi phí, ảnh bill chỉ người trong kèo thấy (BR-15); ảnh tải lên bị xóa EXIF / GPS; log che email và mã OTP; số liệu nghiên cứu chỉ xuất dạng ẩn danh.

## 4. Vai trò

| Vai trò | Làm được |
|---|---|
| Khách (chưa đăng nhập) | Xem, tìm, lọc danh sách kèo; xem chi tiết kèo (không thấy chi phí, số điện thoại, số tài khoản); xem Tổng quan |
| Người chơi (đã đăng nhập) | Mọi quyền của khách + đăng kèo, tham gia / rời kèo, Lịch sử, nhắn tin, kho cầu, gửi ảnh chuyển khoản, hồ sơ, Cài đặt |
| Chủ kèo | Người chơi đã đăng kèo đó: hủy kèo (BR-13), nhập chi phí, đánh dấu đã trả, điểm danh, ảnh bìa / bill, sửa số liên hệ; không tự tham gia kèo của mình (BR-07) |
| Người nghiên cứu (sinh viên) | Tải số liệu ẩn danh ở trang quản trị, hoặc chạy lệnh trên máy chủ ([DEPLOY.md](DEPLOY.md) mục 9) |
| Quản trị viên | Tài khoản riêng (bảng `admins`), không phải người chơi. Đăng nhập ở cùng trang, tự chuyển sang giao diện `/quan-tri`: Tổng quan, Báo cáo (khôi phục / ẩn kèo, xử lý phản hồi điểm danh), Người dùng (khóa / mở khóa), Nhật ký, Số liệu nghiên cứu ([DEPLOY.md](DEPLOY.md) mục 10) |

## 5. Chức năng

| Mã | Chức năng | Màn hình | API chính | WBS / story | Trạng thái |
|---|---|---|---|---|---|
| F1 | Đăng ký (có số điện thoại), đăng nhập, đăng xuất, quên mật khẩu bằng mã OTP 4 số | Đăng ký, Đăng nhập, Quên mật khẩu | `/auth/*` | 4.4.1, 4.14 · US-42 | Xong |
| F2 | Hồ sơ (tên, giới tính, trình độ, số điện thoại, ảnh đại diện, tài khoản nhận tiền), đổi mật khẩu | Hồ sơ cá nhân, Đổi mật khẩu | `/users/me*`, `/auth/change-password` | 4.5.3, 4.9, 4.15 · US-43 | Xong |
| F3 | Tìm kèo: ô tìm tên sân / địa chỉ, bảng "Bộ lọc" (ngày, khu vực, hợp trình độ) | Tìm kèo | `GET /posts` | 4.4.3, 4.5.2, 4.15, 4.17 · US-06 – US-08 | Xong |
| F4 | Đăng kèo: sân, giờ, trình độ, số chỗ nam / nữ / chung, chi phí dự kiến, ảnh bìa, số liên hệ | Đăng kèo | `POST /posts`, `PUT /posts/:id/cover` | 4.4.2, 4.5.1, 4.9, 4.16 · US-11 | Xong |
| F5 | Chi tiết kèo, tham gia, rời, hủy; chia sẻ kèo; sửa số liên hệ | Chi tiết kèo | `/posts/:id/…` | 4.2, 4.4.2, 4.8.4, 4.16 · US-09, US-14 – US-17 | Xong |
| F6 | Lịch sử: kèo đã tham gia / đã đăng, gọi nhanh chủ kèo, tin nhắn | Lịch sử | `GET /users/me/posts` | 4.4.2, 4.13, 4.16 · US-18 | Xong |
| F7 | Chi phí theo từng khoản, thu tiền bằng mã QR (còn thiếu / trả dư), điểm danh, tin thu tiền; chi tiêu theo tháng ở Lịch sử | Chi tiết kèo, Hồ sơ, Lịch sử | `PUT /posts/:id/costs`, `PATCH …/payment`, `PUT /posts/:id/attendance`, `GET /users/me/spending` | 4.8 · US-32, US-33, US-35, US-36 | Xong |
| F8 | Kho cầu: nhiều loại, nhập 12 / 24 / 36 quả, giá bình quân, tự trừ kho, thống kê tuần / tháng | Kho cầu | `/shuttles/*` | 4.10 · US-37 | Xong |
| F9 | Ảnh bill, hóa đơn có mã QR, tải PDF | Chi tiết kèo, Hóa đơn | `/posts/:id/bills` | 4.11, 4.14 · US-38 | Xong |
| F10 | Ảnh chuyển khoản, email báo chủ kèo, nhãn "Chờ xác nhận" | Chi tiết kèo | `/posts/:id/proofs` | 4.14 · US-41 | Xong |
| F11 | Nhắn tin nhóm theo kèo và nhắn riêng, thời gian thực, đếm tin chưa đọc, chặn | Lịch sử → Tin nhắn | `/chats/*`, `/api/ws` | 4.13 · US-40 | Xong |
| F12 | Tổng quan (mọi tiện ích, tìm không dấu), Cài đặt (thanh dưới, Sáng / Tối / Theo máy), cài lên màn hình chính | Tổng quan, Cài đặt | `PUT /users/me/tab-bar` | 4.12, 4.8.3 · US-34, US-39 | Xong |
| F13 | Nhật ký sự kiện của kèo, xuất số liệu nghiên cứu ẩn danh (CSV + `summary.txt` H1 – H3) | Trang quản trị → Số liệu nghiên cứu; lệnh máy chủ | `/admin/research`, `/admin/research/download` | 6.3, 4.20 · US-22 | Xong |
| F14 | Chống spam: giới hạn đăng ký, đăng nhập sai; giới hạn số kèo, chặn kèo trùng (BR-19) | Đăng kèo | `POST /posts` | 4.18 · US-24 | Xong |
| F19 | Báo rời kèo sát giờ: tin tự động trong nhóm chat, danh sách cho chủ kèo | Chi tiết kèo, Tin nhắn | `DELETE /posts/:id/join` | 4.18 · US-31 | Xong |
| F15 | Báo cáo kèo giả (tự tạm ẩn khi đủ 3 người báo, BR-20); quản trị trên trang quản trị (hoặc lệnh máy chủ): xem báo cáo, khôi phục / ẩn kèo, khóa tài khoản, xử lý phản hồi điểm danh, nhật ký | Chi tiết kèo; trang quản trị; lệnh `npm run admin` | `POST /posts/:id/report`, `/admin/*` | 4.20 · US-25, US-26 | Xong |
| F16 | Thông báo email khi có người tham gia, nhắc trước giờ chơi | — | — | 4.6 · US-19, US-20 | **Bỏ** 28/11/2026, chuyển sang thông báo đẩy của app (giai đoạn 2) |
| F17 | Độ tin cậy (đã chơi N kèo · có mặt X%), hạn chế người hay bùng kèo (BR-21), đánh giá trình độ sau buổi chơi; hiện cho người trong kèo và ở Hồ sơ | Chi tiết kèo, Hồ sơ | `GET /users/me/reliability`, `PUT /posts/:id/ratings` | 4.7 · US-21, US-29, US-30 | Xong |
| F18 | App di động Android / iOS (React Native + Expo) | App | Dùng lại API hiện có | 8.x | Giai đoạn 2, sau đồ án |

## 6. Quy tắc nghiệp vụ

### 6.1 Quy tắc có mã BR

Mỗi quy tắc có mã **BR-xx**. Mã này xuất hiện trong code (`post.rules.js`, `post.costs.js`, `post.serializer.js`, `post.service.js`) và trong test, để tra ngược từ quy tắc tới code và bằng chứng kiểm thử.

| Mã | Quy tắc | Lỗi khi vi phạm | Test |
|---|---|---|---|
| BR-01 | Giờ bắt đầu kèo phải ở tương lai | 400 `VALIDATION_ERROR` (`startsAt`) | `post.rules.test.js`, `post.test.js` |
| BR-02 | Thời lượng kèo > 0 và ≤ 6 giờ | 400 `VALIDATION_ERROR` (`endsAt`) | `post.rules.test.js`, `post.test.js` |
| BR-03 | Trình độ tối thiểu ≤ trình độ tối đa | 400 `VALIDATION_ERROR` (`levelMin`) | `post.rules.test.js` |
| BR-04 | Chi phí dự kiến mỗi người là số nguyên 0 – 1.000.000đ | 400 `VALIDATION_ERROR` (`pricePerPerson`) | `post.rules.test.js`, `post.model.test.js` |
| BR-05 | Tổng số chỗ 1 – 20, mỗi loại chỗ là số nguyên không âm | 400 `VALIDATION_ERROR` (`slots`) | `post.rules.test.js` |
| BR-06 | Chỉ tham gia kèo đang `open` và chưa bắt đầu | 409 `POST_NOT_OPEN` / `POST_STARTED` | `post.rules.test.js`, `post.test.js` |
| BR-07 | Chủ kèo không tự tham gia kèo của mình | 409 `IS_AUTHOR` | `post.rules.test.js`, `post.test.js` |
| BR-08 | Mỗi người tham gia một kèo tối đa một lần | 409 `ALREADY_JOINED` | `post.rules.test.js`, `post.test.js` |
| BR-09 | Trình độ người chơi phải nằm trong khoảng của kèo | 409 `LEVEL_MISMATCH` | `post.rules.test.js`, `post.test.js` |
| BR-10 | Ưu tiên chỗ dành cho đúng giới tính; hết thì dùng chỗ chung ("nam hoặc nữ") | 409 `NO_SLOT` | `post.rules.test.js`, `post.test.js` |
| BR-11 | Hết chỗ → kèo tự chuyển `full` | — | `post.rules.test.js`, `post.test.js` (5 người cùng lúc) |
| BR-12 | Chỉ rời kèo trước giờ bắt đầu; kèo `full` có người rời → mở lại `open` | 409 `POST_STARTED` / `NOT_JOINED` | `post.rules.test.js`, `post.test.js` |
| BR-13 | Chỉ chủ kèo được hủy kèo, chỉ trước giờ bắt đầu; kèo đã hủy ẩn khỏi danh sách, không ai tham gia / rời được | 403 `NOT_AUTHOR`, 409 `POST_STARTED` / `POST_NOT_OPEN` | `post.rules.test.js`, `post.test.js` |
| BR-14 | Chỉ chủ kèo đánh dấu người tham gia đã / chưa trả tiền; người đó phải đang trong kèo; kèo đã hủy thì không đánh dấu được | 403 `NOT_AUTHOR`, 409 `NOT_JOINED` / `POST_NOT_OPEN` | `tests/post/payment.test.js` |
| BR-15 | Tài khoản nhận tiền, chi phí, trạng thái đã trả, số điện thoại, ảnh bill chỉ hiện cho chủ kèo và người đã tham gia kèo đó | Không trả các trường này | `payment.test.js`, `phone.test.js`, `bills.test.js` |
| BR-16 | Chỉ chủ kèo sửa chi phí (khoản chi, bạn không dùng app) và điểm danh; sửa chi phí **bất cứ lúc nào** trừ kèo đã hủy; điểm danh từ giờ bắt đầu | 403 `NOT_AUTHOR`, 409 `POST_NOT_OPEN` / `NOT_STARTED` | `costs.rules.test.js`, `payment.test.js` |
| BR-17 | Mỗi khoản chia đều cho người được chọn ("Chọn tất cả" = mọi người hiện có, gồm người vào sau; người đã rời tự bị loại); mỗi người trả tổng phần của mình, làm tròn lên 1.000đ; mỗi khoản 0 – 10.000.000đ, tối đa 30 khoản, tối đa 20 bạn không dùng app, ít nhất 1 người chịu | 400 `VALIDATION_ERROR` | `costs.rules.test.js`, `payment.test.js` |
| BR-18 | Đánh dấu đã trả lưu số tiền lúc đó; nếu sau đó phải trả nhiều hơn → "còn thiếu" (có mã QR cho phần thiếu), ít hơn → "trả dư" (chủ kèo tự hoàn lại ngoài app) | — | `costs.rules.test.js`, `payment.test.js` |
| BR-19 | Mỗi tài khoản tối đa 3 kèo chưa diễn ra, chưa hủy (tính cả kèo đủ người) và 5 kèo đăng trong một ngày theo giờ VN (tính cả kèo đã hủy); không đăng kèo trùng: cùng người, cùng sân (không phân biệt hoa thường, dấu cách), giờ bắt đầu cách nhau dưới 1 giờ, kèo cũ chưa hủy | 409 `POST_LIMIT` / `DAILY_POST_LIMIT` / `DUPLICATE_POST` | `tests/post/post-limits.test.js` |
| BR-20 | Kèo có từ 3 người khác nhau báo cáo kèo giả hoặc báo "Kèo không diễn ra" (chưa được quản trị viên xử lý) thì tạm ẩn khỏi danh sách và không tham gia được cho tới khi quản trị viên khôi phục; chủ kèo không biết ai đã báo | 409 `POST_HIDDEN` (tham gia), 409 `ALREADY_REPORTED` | `tests/post/post-report.test.js` |
| BR-21 | 2 lần "Không đến" trong 30 ngày (tính theo giờ bắt đầu của buổi vắng) thì không tham gia kèo mới được trong 7 ngày kể từ buổi vắng sau; kèo đang tham gia và việc đăng kèo không bị ảnh hưởng; lần vắng có phản hồi đang chờ hoặc đã được quản trị viên chấp nhận không tính; rời sát giờ không tính | 409 `JOIN_RESTRICTED` | `tests/user/join-restriction.test.js` |

### 6.2 Quy tắc của các tính năng bổ sung

Các tính năng 4.8.5 – 4.18 có quy tắc riêng, chưa đặt mã BR; mỗi dòng có test kiểm tra.

| Tính năng | Quy tắc | Lỗi khi vi phạm | Test |
|---|---|---|---|
| Kho cầu (4.10) | Tối đa 20 loại cầu, mỗi loại 0 – 10.000 quả; nhập thêm thì tính lại giá bình quân; khoản "Cầu" theo số quả (1 – 500): tiền = số quả × giá mỗi quả, làm tròn lên 1.000đ, server tự tính; lưu chi phí thì kho tự trừ / hoàn theo chênh lệch, kho không xuống dưới 0 (thiếu cầu chỉ cảnh báo, vẫn lưu) | 409 `SHUTTLE_LIMIT`, 400 | `shuttle/shuttle.test.js`, `costs.rules.test.js` |
| Ảnh (4.9, 4.11, 4.14) | Chỉ JPEG / PNG / WebP ≤ 5 MB; server đổi sang WebP, xóa EXIF / GPS; ảnh đại diện 256 × 256, ảnh bìa 1200 × 630, bill và ảnh chuyển khoản ≤ 1600 px; ảnh bìa và bill chỉ chủ kèo (tối đa 7 bill); ảnh chuyển khoản do người chơi gửi (tối đa 3 ảnh mỗi người), chỉ chủ kèo và người gửi thấy | 400 `INVALID_IMAGE`, 413 `FILE_TOO_LARGE`, 403, 409 `BILL_LIMIT` / `PROOF_LIMIT` | `images.test.js`, `post/bills.test.js`, `post/proofs.test.js` |
| Nhắn tin (4.13) | Nhóm của kèo: chủ kèo và người đang tham gia (rời kèo thì mất quyền); nhắn riêng: hai người đã cùng ở trong ít nhất một kèo; gửi được tới 2 giờ sau giờ kết thúc, sau đó chỉ xem lại; tin 1 – 1.000 ký tự, tối đa 20 tin / phút; bị chặn thì không nhắn riêng được; WebSocket xác thực bằng tin đầu tiên trong 5 giây | 403 `NOT_CONNECTED`, 409 `CHAT_CLOSED`, 429 | `chat/chat.test.js` |
| Quên mật khẩu (4.14) | Mã OTP 4 số, chỉ lưu mã băm HMAC, hiệu lực 10 phút, dùng một lần, sai 5 lần thì hủy mã; tối đa 1 thư / phút cho mỗi tài khoản; câu trả lời như nhau dù email có tồn tại hay không; đặt mật khẩu mới thì mọi phiên cũ hết hiệu lực | 400 `INVALID_RESET_CODE`, 429 | `auth/reset-password.test.js` |
| Số điện thoại (4.15, 4.16) | Không bắt buộc; số di động Việt Nam 10 chữ số (`+84` tự đổi thành `0`); chỉ người cùng kèo thấy. Số liên hệ của kèo: không có trường (kèo cũ) = số trong hồ sơ, `null` = không để số; "Lưu vào hồ sơ" chỉ ghi khi hồ sơ chưa có số; chat riêng chỉ hiện số khi hai người còn chung một kèo chưa hủy, chưa quá 2 giờ sau giờ kết thúc, không ai chặn ai | 400 `VALIDATION_ERROR` (`phone`, `contactPhone`), 403 `NOT_AUTHOR`, 409 `POST_NOT_OPEN` | `user/phone.test.js`, `post/contact-phone.test.js` |
| Giới hạn số lần (4.4.1) | Đăng nhập sai ≤ 10 lần / 15 phút; đăng ký ≤ 10 tài khoản / giờ; đổi mật khẩu sai ≤ 5 lần / 15 phút; xin mã quên mật khẩu ≤ 5 lần / giờ (theo IP) | 429 `RATE_LIMITED` | `auth/rate-limit.test.js` |
| Rời kèo sát giờ (4.18) | Rời trong vòng 2 giờ trước giờ bắt đầu (kèo chưa hủy) ghi nhật ký `late`, gửi tin tự động vào nhóm chat của kèo (tính là tin chưa đọc của chủ kèo và người còn lại), chủ kèo thấy danh sách ở trang chi tiết; chủ kèo hủy kèo không tính | — | `post/late-leave.test.js` |
| Đánh giá trình độ (US-21) | Sau giờ kết thúc, kèo chưa hủy; người chấm và người được chấm là chủ kèo hoặc người tham gia không bị ghi vắng; mỗi người chấm mỗi người một lần, sửa được; kết quả = ý kiến nhiều nhất, chỉ hiện khi có từ 3 lượt ở trình độ hiện tại; không lộ ai chấm | 409 `NOT_ENDED`, 403 `ABSENT` | `post/level-rating.test.js` |
| Độ tin cậy (US-29) | Tỉ lệ có mặt = (có mặt + 0,5 × rời sát giờ) / (có mặt + vắng + rời sát giờ); chỉ hiện khi có ít nhất 3 kèo được điểm danh; không tính kèo đã hủy và lần vắng có phản hồi đang chờ; chỉ người trong kèo thấy, không lộ ai đã ghi vắng | — | `user/reliability.test.js` |
| Chi tiêu theo tháng (4.8.5) | 6 tháng gần nhất theo giờ VN; chỉ kèo đã diễn ra, chưa hủy; có khoản chi thì lấy phần của mình theo từng khoản, chưa có thì lấy giá dự kiến (đánh dấu ước tính) | — | `user/spending.test.js` |
| Thanh dưới (4.12) | Đúng 3 tiện ích khác nhau trong danh mục; dữ liệu hỏng thì dùng mặc định | 400 | `user/tab-bar.test.js`, `features.test.ts` |
| Quản trị (US-26, WBS 4.20) | Trang quản trị và lệnh máy chủ; token quản trị riêng (`aud: admin`, 8 giờ), không dùng lẫn với token người chơi; mọi thao tác ghi bắt buộc lý do, ghi nhật ký `adminactions` cùng transaction; khóa tài khoản: không đăng nhập được, phiên cũ hết hiệu lực ngay, kèo sắp tới bị ẩn; khôi phục kèo đóng báo cáo đang chờ | 403 `ACCOUNT_LOCKED` | `admin/admin.test.js`, `admin-account.test.js`, `admin-web.test.js` |
| Nhật ký và số liệu (6.3) | Mỗi thao tác ghi của kèo ghi sự kiện trong cùng transaction, chỉ mã và số (không tên, email, số điện thoại, tên sân); thao tác bị từ chối không ghi; xuất số liệu loại tài khoản demo / thử, mã kèo / người là mã giả HMAC | — | `post/events.test.js`, `research/*.test.js` |

### 6.3 Quy tắc đề xuất, chưa làm

Không còn quy tắc đề xuất nào chưa làm (BR-21 làm ngày 08/12/2026, xem 6.1).

### 6.4 Vòng đời một kèo

```mermaid
stateDiagram-v2
    [*] --> open: Chủ kèo đăng (BR-01…05)
    open --> open: Có người tham gia, còn chỗ
    open --> full: Người cuối cùng tham gia (BR-11)
    full --> open: Có người rời (BR-12)
    open --> closed: Chủ kèo hủy (BR-13)
    full --> closed: Chủ kèo hủy (BR-13)
    closed --> [*]
```

Kèo đã qua giờ bắt đầu vẫn giữ trạng thái cũ trong CSDL, nhưng không còn hiện trong danh sách và không thay đổi người tham gia được nữa (BR-06, BR-12, BR-13). Chi phí, đã trả, điểm danh, ảnh bill vẫn cập nhật được sau giờ chơi (BR-16), trừ kèo đã hủy.

## 7. Chi phí theo từng khoản và thu tiền (Charter 2.0)

File `backend/src/modules/post/post.costs.js` (hàm thuần), `post.serializer.js` và `utils/vietqr.js`.

- Chủ kèo thêm các **khoản chi** (sân, cầu, nước, ăn, khác) và **bạn không dùng app** (chỉ có tên); mỗi khoản chọn người cùng chịu hoặc "Chọn tất cả". Khoản "Cầu" có thể nhập theo số quả, lấy giá từ kho cầu.
- Khi đọc kèo, server tính số tiền mỗi người (BR-17), trạng thái trả tiền (BR-18) và sinh chuỗi VietQR cho đúng số còn phải chuyển, nội dung chuyển khoản có mã kèo; frontend vẽ chuỗi thành ảnh QR.
- Ví dụ: sân 320.000đ chia 4 người, ăn 300.000đ chia 3 người đi ăn → người đi ăn 180.000đ, người chỉ đánh 80.000đ.
- Người chơi chuyển khoản bằng app ngân hàng của mình (hệ thống **không giữ tiền**), có thể gửi ảnh chuyển khoản; chủ kèo nhận email, xem ảnh rồi tự bấm "Đã trả".
- Hóa đơn của kèo (khoản chi, mỗi người phải trả, trạng thái, ảnh bill, mã QR) tải được thành PDF ngay trong trình duyệt.
- Mọi lần lưu chi phí, đánh dấu đã trả / bỏ đánh dấu, gửi ảnh, điểm danh được ghi vào nhật ký sự kiện để trả lời RQ1, RQ2.

## 8. Chạy dự án

Xem [README](../README.md) mục "Chạy dự án". Tài khoản mẫu sau `npm run seed:demo`: `minh`, `lan`, `hung`, `thu` `@example.com`, mật khẩu `Demo@123` (đổi bằng `DEMO_PASSWORD` trong `.env`).

| Việc | Lệnh |
|---|---|
| Test backend + frontend | `npm run test` (gốc repo) |
| Test E2E trên Chrome | `cd e2e && npm install && npm test` ([TEST-REPORT.md](TEST-REPORT.md)) |
| Smoke test máy chủ | `SMOKE_API_URL=https://…/api npm run smoke` (thư mục `backend`) |
| Xuất số liệu nghiên cứu | `npm run export:research -- --from YYYY-MM-DD` trên máy chủ ([DEPLOY.md](DEPLOY.md) mục 9) |
| Quản trị (báo cáo, khóa tài khoản) | Trang `/quan-tri`; hoặc `npm run admin -- help` trên máy chủ ([DEPLOY.md](DEPLOY.md) mục 10) |
