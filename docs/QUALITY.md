# Kế hoạch chất lượng — Badminton Matching

> Cập nhật: 17/11/2026 (theo hạn hoàn thành dự án 15/12/2026).
> Tài liệu liên quan: [RISKS.md](RISKS.md) · [project.md](project.md) (quy tắc BR-xx) · [API.md](API.md) · [GIT.md](GIT.md) · [Charter](01-project-charter.md) (mục tiêu O3, O5; câu hỏi nghiên cứu RQ1–RQ3)

**QA** (đảm bảo chất lượng) là các biện pháp phòng ngừa trong lúc làm, để lỗi khó xảy ra.
**QC** (kiểm soát chất lượng) là các ca kiểm tra trên sản phẩm để phát hiện lỗi; mỗi ca có kết quả mong đợi và bằng chứng.

## 1. Tổng hợp

| ID | Hạng mục | Ngưỡng đạt | Hiện trạng (13/11/2026) |
|---|---|---|---|
| Q1 | Đúng nghiệp vụ | 0 test lỗi trên CI ở mọi PR; mọi quy tắc BR có test; coverage dòng backend ≥ 80% | **Đạt**: 357 test backend + 122 test frontend; 21/21 BR; coverage dòng 98,1% (09/12/2026, sau `v1.3.0`, có trang quản trị); smoke test 17/17 trên máy chủ chạy thật (23/11/2026) |
| Q2 | Bảo mật | 0 bí mật trong repo; 0 lỗ hổng mức cao trong thư viện chạy thật; các ca tấn công ở mục Q2 đều bị chặn | **Đạt**, xem mục Q2 (09/12/2026: nâng mongoose 9.12.1 → 9.13.3 vì lỗ hổng mức cao mới công bố GHSA-25v4-hrwm-qj9f, GHSA-xfcm-rmv3-crmq) |
| Q3 | Hiệu năng | `GET /api/posts` ≤ 300 ms (trung vị 20 lần) với ≥ 100 kèo; gói JS ≤ 150 KB (gzip) | **Một phần**: 7,7 ms với 5 kèo (chưa đo với 100 kèo); gói JS chính 107,9 KB gzip (09/12/2026, trang quản trị tách gói riêng; 03/12/2026 đã tách 6 trang ít dùng vì vượt ngưỡng 152,9 KB, bug B-16) |
| Q4 | Dễ dùng | Luồng chính chạy được trên màn hình máy tính 1366 px và điện thoại 390 px; 0 thông báo lỗi tiếng Anh ở luồng chính; usability test luồng chia tiền ≥ 8 người (WBS 5.5) | **Một phần**: 15 luồng E2E, 260 / 260 bước đạt ở 390 px và 1366 px (09/12/2026, [TEST-REPORT.md](TEST-REPORT.md)); usability test chưa làm |
| Q5 | Số liệu nghiên cứu (Charter 2.0) | Xuất được số liệu ẩn danh cho RQ1–RQ3 (khoản chi, người cùng chịu, thời điểm đã trả, kèo đủ người); không có tên, email, số tài khoản | **Đạt về công cụ** (29/11/2026): nhật ký sự kiện của mọi kèo (từ 28/11) và lệnh `npm run export:research` xuất 5 file CSV + `summary.txt` (H1–H3 so với ngưỡng), mã giả HMAC, loại tài khoản demo / thử; test quét file xuất không có tên, email, số điện thoại, tên sân, ghi chú, id thật. Tải bằng lệnh hoặc từ trang Số liệu nghiên cứu (`/quan-tri/so-lieu`). **Chưa có số liệu** vì chưa có người dùng thật. Q5 cũ (độ chính xác bộ trích xuất) đã bỏ 24/11/2026 |

---

## Q1 — Đúng nghiệp vụ

**Biện pháp QA:**
- Quy tắc nghiệp vụ viết thành hàm thuần trong `post.rules.js`, có mã BR-xx; mỗi quy tắc có test ghi rõ mã trong tên test.
- Test viết cùng lúc với tính năng: Jest + Supertest; MongoDB chạy trong RAM **dạng replica set** để test được cả transaction.
- Kiểm tra dữ liệu hai lớp: express-validator ở route, schema Mongoose ở model.
- Mọi thay đổi vào `develop` đi qua Pull Request; CI phải xanh mới được merge ([GIT.md](GIT.md) mục 4).
- Ngưỡng coverage cấu hình trong `backend/package.json`: dòng / hàm / câu lệnh ≥ 80%, nhánh ≥ 70%. Thấp hơn thì CI đỏ.

**Ca kiểm tra QC:**

| Mã | Tình huống | Kết quả mong đợi | Bằng chứng |
|---|---|---|---|
| TC-Q1-01 | 5 người bấm tham gia **cùng lúc** kèo còn 2 chỗ | Đúng 2 người vào (200); 3 người nhận 409; kèo chuyển `full` | `tests/post/post.test.js`; chạy riêng 5 lần đều đạt; thử trên MongoDB thật cũng đạt |
| TC-Q1-02 | Nam tham gia kèo chỉ còn chỗ nữ | 409 `NO_SLOT` | `post.rules.test.js`, `post.test.js` |
| TC-Q1-03 | Kèo đầy có người rời | Kèo mở lại `open`, trả đúng loại chỗ | `post.test.js` |
| TC-Q1-04 | Chủ kèo tự tham gia; người lệch trình độ tham gia | 409 `IS_AUTHOR`; 409 `LEVEL_MISMATCH` | `post.test.js` |
| TC-Q1-05 | Người khác hủy kèo; chủ kèo hủy rồi có người vào | 403 `NOT_AUTHOR`; 409 `POST_NOT_OPEN` | `post.test.js` |
| TC-Q1-06 | Lọc kèo ngày mai lúc 5h30 sáng khi server chạy giờ UTC | Kèo nằm đúng ngày theo lịch Việt Nam | `post.test.js`, `utils/vnTime.test.js` |
| TC-Q1-07 | Đăng kèo giờ kết thúc trước giờ bắt đầu / ở quá khứ | 400, chỉ rõ trường `endsAt` / `startsAt` | `post.test.js` |
| TC-Q1-08 | Smoke test trên **máy chủ chạy thật** (qua Cloudflare + Nginx): đăng ký, đăng nhập, đăng kèo, 3 người tranh 2 chỗ cùng lúc, rời, hủy | 16/16 bước đạt, tự dọn dữ liệu thử | `npm run smoke` với `SMOKE_API_URL=https://sv22.bcse-vju.com/api`, 23/11/2026 ([DEPLOY.md](DEPLOY.md) mục 4) |
| TC-Q1-09 | Mã QR chuyển khoản theo chuẩn VietQR: đủ trường, đúng BIN / số tài khoản / số tiền / nội dung, CRC16 đúng (mẫu chuẩn "123456789" → 29B1) | Mọi trường đúng; giải mã ảnh QR trên giao diện ra đúng chuỗi | `tests/utils/vietqr.test.js`; giải mã ảnh chụp màn hình bằng jsQR (24/11/2026) |
| TC-Q1-10 | Chủ kèo đánh dấu đã trả; người khác thử đánh dấu; đánh dấu người ngoài kèo; kèo đã hủy; người khác vào / rời kèo | 200; 403 `NOT_AUTHOR`; 409 `NOT_JOINED`; 409 `POST_NOT_OPEN`; trạng thái đã trả không mất (BR-14) | `tests/post/payment.test.js` |
| TC-Q1-11 | Chi phí theo từng khoản: sân chia tất cả + ăn chia 3 người; "Tất cả" gồm người vào sau; người rời bị loại; chia lẻ làm tròn lên; còn thiếu / trả dư sau khi đã trả; sửa sau giờ chơi; người khác sửa; kèo đã hủy; dữ liệu sai; điểm danh trước giờ bắt đầu | 180.000đ / 80.000đ đúng; 403, 409, 400 đúng trường (BR-16 → BR-18) | `tests/post/costs.rules.test.js`, `tests/post/payment.test.js` |
| TC-Q1-12 | BR-19: kèo thứ 4 khi còn 3 kèo chưa diễn ra (một kèo đã đủ người); kèo đầu qua giờ rồi đăng lại; 6 kèo một ngày (3 kèo đã hủy); kèo trùng sân viết hoa / dấu cách khác, lệch 59 phút; lệch 1 giờ; người khác; kèo trùng đã hủy | 409 `POST_LIMIT`, đăng được khi kèo cũ đã qua; 409 `DAILY_POST_LIMIT`; 409 `DUPLICATE_POST` có giờ kèo trùng; các trường hợp còn lại 201 | `tests/post/post-limits.test.js` |
| TC-Q1-13 | Rời kèo trước giờ chơi 90 phút; rời trước 1 ngày; chủ kèo hủy kèo sát giờ | Nhật ký `late`, tin tự động trong nhóm, chủ kèo và người còn lại có tin chưa đọc, chủ kèo thấy `lateLeaves`; rời sớm và hủy kèo: không | `tests/post/late-leave.test.js` |
| TC-Q1-14 | Chi tiêu: kèo có chi phí, kèo chưa có chi phí, kèo hủy, kèo chưa diễn ra, kèo quá 6 tháng, kèo đầu tháng theo giờ VN (UTC vẫn tháng trước) | Phần theo từng khoản / giá dự kiến (ước tính) đúng tháng; bỏ kèo hủy, kèo tương lai, kèo quá 6 tháng | `tests/user/spending.test.js` |

## Q2 — Bảo mật

**Biện pháp QA:**
- Mật khẩu: bcrypt 10 vòng; 8 ký tự – 72 byte; chặn danh sách mật khẩu phổ biến.
- JWT ký HS256, chỉ chấp nhận đúng thuật toán này; mỗi request đọc lại người dùng trong CSDL; đổi mật khẩu → `tokenVersion` tăng → mọi token cũ hết hiệu lực.
- Giới hạn số lần thử ([API.md](API.md) mục 1.4); helmet; CORS chỉ cho `CLIENT_URL`.
- Server **từ chối khởi động** nếu `JWT_SECRET` ngắn hơn 32 ký tự hoặc còn là giá trị mẫu.
- Tài khoản quản trị (WBS 4.20) nằm ở bảng riêng; token quản trị có `aud: "admin"`, hạn 8 giờ, và hai loại token không dùng lẫn được. Đăng nhập trả cùng một lỗi cho mọi trường hợp sai; mọi thao tác quản trị phải có lý do và được ghi nhật ký.
- `.env`, dữ liệu thô, file ghi chú nội bộ nằm trong `.gitignore`; trước mỗi lần push kiểm tra bằng `git add --dry-run`.
- Kiểm tra thư viện: `npm audit --omit=dev` phải báo 0 lỗ hổng.

**Ca kiểm tra QC:**

| Mã | Tình huống | Kết quả mong đợi | Bằng chứng |
|---|---|---|---|
| TC-Q2-01 | Token giả, token ký bằng secret khác, token hết hạn | 401 `TOKEN_EXPIRED` | `tests/auth/security.test.js` |
| TC-Q2-02 | Tấn công đổi thuật toán JWT thành `none` | 401 | `security.test.js` |
| TC-Q2-03 | Dùng token cũ sau khi đổi mật khẩu | 401 ngay lập tức | `security.test.js` |
| TC-Q2-04 | Sai email và sai mật khẩu | Cùng 401 `INVALID_CREDENTIALS`, không lộ email nào đã đăng ký | `tests/auth/auth.test.js` |
| TC-Q2-05 | Đăng nhập sai liên tục | Vượt giới hạn → 429 `RATE_LIMITED`; đăng nhập đúng không bị đếm | `tests/auth/rate-limit.test.js` (kiểm tra cơ chế với giới hạn 3 lần; cấu hình thật 10 lần / 15 phút nằm ở `rateLimit.middleware.js`) |
| TC-Q2-06 | Client tự gửi `tokenVersion`, `email`, `author`, `status`, `participants` | Bị bỏ qua | `auth.test.js`, `user.test.js`, `post.test.js` |
| TC-Q2-07 | Xem chi tiết kèo / danh sách | Không có email người khác; khách / người ngoài kèo không thấy chi phí, số tài khoản | `post.test.js` |
| TC-Q2-08 | Lỗi không lường trước ở server | 500 `INTERNAL_ERROR`, không trả chi tiết lỗi | `tests/utils/error-middleware.test.js` |
| TC-Q2-09 | Khách, người ngoài kèo, token hỏng xem chi tiết kèo có thu tiền | Không có số tài khoản, không có `payment` / `paid` (BR-15) | `tests/post/payment.test.js` |
| TC-Q2-10 | Tải ảnh có EXIF GPS; file giả ảnh, GIF, ảnh > 5 MB; không gửi file; không đăng nhập | Ảnh lưu ra không còn EXIF / GPS, đúng 256×256 / 1200×630 WebP; còn lại bị chặn: 400 `INVALID_IMAGE`, 413 `FILE_TOO_LARGE`, 401 | `tests/images.test.js` |
| TC-Q2-11 | Người không phải chủ kèo đổi / xóa ảnh bìa; đổi ảnh bìa kèo đã hủy | 403 `NOT_AUTHOR`; 409 `POST_NOT_OPEN` | `tests/images.test.js` |
| TC-Q2-12 | Ảnh bill: khách và người ngoài kèo xem chi tiết; người chơi tải ảnh; ảnh thứ 8; xóa file không thuộc kèo (`..%2F..`) | Không có `bills`; 403 `NOT_AUTHOR`; 409 `BILL_LIMIT`; 404 | `tests/post/bills.test.js` |
| TC-Q2-14 | Nhắn tin: người ngoài kèo mở nhóm / đọc tin riêng của người khác; người đã rời kèo; khách; gửi khi đã quá 2 giờ sau kèo; bị chặn; > 1.000 ký tự; > 20 tin / phút; WebSocket với token sai, sai địa chỉ web, sai đường dẫn | 403 `NOT_CONNECTED` / 404; 401; 409 `CHAT_CLOSED`; 400; 429; đóng kết nối 4003 / từ chối; người ngoài không nhận tin đẩy | `tests/chat/chat.test.js` |
| TC-Q2-15 | Quên mật khẩu (mã 4 số): email không tồn tại; gửi liên tục; mã hết hạn / dùng lại / sai dạng / của người khác; **sai 5 lần → hủy mã, nhập đúng sau đó cũng không được**; mật khẩu mới yếu. Số điện thoại: khách, người ngoài kèo, danh sách kèo. Ảnh chuyển khoản: người chơi khác xem; chủ kèo / người ngoài gửi; ảnh thứ 4; kèo hủy | Cùng câu trả lời, không gửi thư; 1 thư / phút; 400 `INVALID_RESET_CODE`, CSDL chỉ có mã băm, phiên cũ hết hiệu lực, log che email và mã; không có số điện thoại; không có ảnh; 403; 409 `PROOF_LIMIT`; 409 `POST_NOT_OPEN` | `tests/auth/reset-password.test.js`, `tests/user/phone.test.js`, `tests/post/proofs.test.js` |
| TC-Q2-16 | Nhật ký sự kiện (US-22): đăng → tham gia → đủ người → rời → mở lại → hủy; thao tác bị từ chối; lưu chi phí, đã trả / bỏ đã trả, ảnh chuyển khoản, điểm danh; tìm tên, email, số điện thoại, tên sân trong nhật ký | Đúng thứ tự và loại sự kiện, kèm số tiền / số khoản; thao tác bị từ chối không ghi; nhật ký không chứa thông tin cá nhân | `tests/post/events.test.js` |
| TC-Q2-17 | Xuất số liệu (US-22): bộ dữ liệu giả đã biết đáp án (kèo đủ / thiếu / hủy / chưa tới giờ / không có nhật ký, rời sát giờ, khoản chia không đều, bạn không dùng app, trả trễ, bỏ đánh dấu); xuất qua CSDL thật với kèo có tài khoản thử; khoảng ngày; khóa sai; tham số sai | Từng cột CSV và H1–H3 khớp đáp án tính tay; n = 0 ghi "chưa đủ dữ liệu"; kèo có tài khoản thử bị loại; cùng khóa cùng mã giả; file không chứa thông tin cá nhân hay id thật | `tests/research/compute.test.js`, `tests/research/export.test.js` |
| TC-Q2-18 | Số liên hệ của kèo (WBS 4.16): khách / người ngoài kèo / người tham gia xem số; để trống; kèo cũ; "lưu vào hồ sơ" khi hồ sơ đã có số; người không phải chủ kèo đổi số; số sai; kèo đã hủy; Lịch sử; chat riêng khi kèo chung đã hủy / đã qua 2 giờ / bị chặn | Chỉ người trong kèo thấy; để trống = không có số; kèo cũ dùng số hồ sơ; không ghi đè số hồ sơ; 403 / 400 / 409; `hostPhone` chỉ ở kèo đã tham gia sắp diễn ra; chat riêng hết số khi không còn chung kèo hoặc bị chặn | `tests/post/contact-phone.test.js` |
| TC-Q2-19 | Trang quản trị (WBS 4.20): token người chơi gọi `/api/admin/*`; token quản trị gọi API người chơi; email quản trị sai mật khẩu; đăng ký người chơi bằng email quản trị và ngược lại; token quản trị sau khi đặt lại mật khẩu; thao tác không có lý do; tìm người dùng bằng biểu thức chính quy (`.*`); gói số liệu tải về | 403 `NOT_ADMIN`; 401 `TOKEN_EXPIRED`; 401 `INVALID_CREDENTIALS` giống hệt người chơi; 409 `DUPLICATE` / từ chối tạo; 401; 400 `ADMIN_ACTION_FAILED`; tìm theo chữ, không khớp tất cả; zip không có tên, email, số điện thoại | `tests/admin/admin-account.test.js`, `admin-dashboard.test.js`, `admin-web.test.js`; E2E luồng 15 |
| TC-Q2-13 | Kho cầu: sửa / xóa loại cầu của người khác; khoản "Cầu" gửi mã loại cầu của người khác | 404; coi như nhập giá tay, kho người khác không đổi | `tests/shuttle/shuttle.test.js` |

**Ghi nhận:** `npm audit` (kể cả thư viện dev) báo lỗ hổng trong thư viện con của **Jest** (`deepmerge`, `glob`). Đây là công cụ test, chỉ chạy trên máy dev và CI, không có trong bản chạy thật. Lệnh "sửa" mà npm gợi ý hạ Jest xuống bản 25 nên không áp dụng; theo dõi bản cập nhật của Jest ([RISKS.md](RISKS.md) R9).

## Q3 — Hiệu năng

**Biện pháp QA:**
- Index cho mọi truy vấn chính ([database.md](database.md) mục 4); lọc trình độ làm ngay trong MongoDB.
- Danh sách tối đa 100 kèo; "Kèo của tôi" tối đa 50 kèo mỗi loại.
- Người tham gia nhúng trong kèo: xem chi tiết chỉ cần 1 truy vấn và 2 lần populate.

**Kết quả đo (13/11/2026):**

| Chỉ số | Điều kiện đo | Kết quả | Ngưỡng |
|---|---|---|---|
| `GET /api/posts` | Máy dev, MongoDB trên máy, **5 kèo**, 20 lần | Trung vị 7,7 ms, lớn nhất 19,3 ms | ≤ 300 ms |
| `GET /api/posts?level=TB&district=…` | Như trên | Trung vị 5,0 ms | ≤ 300 ms |
| Gói JS frontend (gzip) | `npm run build` | 113,5 KB | ≤ 150 KB |
| Gói CSS (gzip) | `npm run build` | 3,0 KB | — |

**Việc còn lại:** đo lại `GET /api/posts` với **≥ 100 kèo** và trên máy chủ thật trước giai đoạn thử nghiệm thực tế (WBS 6.2). Kết quả với 5 kèo chưa đủ để kết luận.

## Q4 — Dễ dùng

**Biện pháp QA:**
- Giao diện theo thiết bị: **cùng một bộ màn hình kiểu app** cho mọi cỡ, nội dung một cột rộng tối đa 680 px; **máy tính** (từ 1024 px) có thanh điều hướng bên trái thay cho thanh tab đáy; **điện thoại / máy tính bảng**: thanh tab đáy 5 mục, thanh tiêu đề gọn có nút quay lại, chip lọc nhanh cuộn ngang (chọn ngày / khu vực bằng bộ chọn của điện thoại), nút hành động chính dính ở đáy; vùng bấm ≥ 44 px; chừa vùng tai thỏ / thanh home (safe-area).
- Cài lên màn hình chính như một app (PWA): manifest, biểu tượng 192 / 512 px (có bản maskable), chế độ `standalone`. Không dùng service worker để tránh người dùng bị kẹt ở bản cũ khi cập nhật.
- Mọi lỗi hiển thị bằng tiếng Việt theo `code` (bảng ở [API.md](API.md) mục 4).
- Chi phí theo từng khoản: xem trước số tiền của từng người ngay khi chủ kèo sửa; người tham gia thấy toàn bộ khoản chi và phần của mình.
- Bộ lọc nằm trên URL: tải lại trang hoặc gửi link vẫn giữ bộ lọc.

**Ca kiểm tra QC (chạy tay bằng trình duyệt Chrome tự động, màn hình 1366 px và 390 px):**

| Mã | Luồng | Kết quả |
|---|---|---|
| TC-Q4-01 | Xem danh sách → lọc → chưa đăng nhập bị chuyển sang Đăng nhập → đăng nhập → điền form → đăng kèo → người khác tham gia → "Kèo của tôi" → token hết hạn → chủ kèo hủy kèo → trang 404 | 14/14 bước đạt, 0 lỗi JavaScript |
| TC-Q4-02 | Đăng ký → sửa trình độ → đổi mật khẩu (nhập lại sai, sai mật khẩu hiện tại, đúng) → đăng xuất → đăng nhập bằng mật khẩu mới | 10/10 bước đạt |
| TC-Q4-03 | Mở bản chạy thật https://sv22.bcse-vju.com ở 1366 px và 390 px: trang chủ, gọi API danh sách kèo, mở thẳng `/dang-ky` | 6/6 bước đạt, 0 lỗi JavaScript của ứng dụng (23/11/2026) |
| TC-Q4-04 | Chủ kèo nhập tài khoản nhận tiền → người tham gia thấy mã QR, số tài khoản, nội dung → chủ kèo đánh dấu đã trả → người tham gia thấy "Đã trả" → khách không thấy gì | 11/11 bước đạt, 0 lỗi JavaScript (24/11/2026) |
| TC-Q4-06 | Chưa có khoản chi → người chơi chưa thấy mã QR → chủ kèo bấm ô "Thêm" để thêm bạn không dùng app, bấm ô "Sân" 320.000đ (tất cả) + ô "Ăn" 300.000đ (bấm bỏ 1 người), xem trước, lưu → người chơi thấy toàn bộ chi phí, mã QR 180.000đ, không có nút sửa → chủ kèo đánh dấu đã trả, thêm tiền nước → người chơi "còn thiếu" 10.000đ → khách không thấy chi phí → điện thoại 390 px: vuốt trái một khoản hiện nút Xóa, bấm thì xóa | 13/13 bước đạt, 0 lỗi JavaScript; giải mã mã QR "còn thiếu" ra đúng 10.000đ (25/11/2026; giao diện bấm chọn và vuốt xóa 25/11/2026) |
| TC-Q4-07 | Điện thoại 390 px: thanh tab đáy 5 mục (Tìm kèo, Hôm nay, Đăng kèo, Kèo của tôi, Tài khoản), thanh điều hướng trên bị ẩn, bấm tab chuyển trang, trang con có nút quay lại; chụp 12 màn hình ở 390 px và 1366 px | Đạt, không trang nào bị cuộn ngang, 0 lỗi JavaScript (24/11/2026) |
| TC-Q4-08 | Kiểm tra điều kiện cài như app bằng Chrome (`Page.getInstallabilityErrors`, `Page.getAppManifest`) | 0 lỗi installability, manifest không lỗi (24/11/2026) |
| TC-Q4-09 | Tải ảnh đại diện (hiện ở thanh trên, menu tài khoản, thẻ hồ sơ); chọn file không phải ảnh bị chặn ngay trên trình duyệt; đăng kèo kèm ảnh bìa (xem trước trước khi đăng); trang chi tiết có đầu trang tóm tắt và ô chỗ trống; thẻ kèo có ảnh hiện ảnh nhỏ, thẻ chưa có ảnh không chừa ô trống; xóa và thêm lại ảnh bìa trên điện thoại 390 px; xóa ảnh đại diện → chữ cái đầu | 15/15 bước đạt, không cuộn ngang, 0 lỗi JavaScript / console (24/11/2026) |
| TC-Q4-10 | Kho cầu: thêm loại cầu bằng nút "24 quả" + 560.000đ (23.333đ/quả), nhập thêm 12 quả 300.000đ (bình quân 23.889đ, thanh mức cầu 36/36) → khoản Cầu 30 quả = 717.000đ, kho còn 6 → sửa 40 quả: cảnh báo "Kho chỉ còn 36 quả", vẫn lưu, kho 0, thanh đỏ → 2 ảnh bill, xem lớn → người chơi xuất hóa đơn, bản in chỉ còn tờ hóa đơn, Chrome tạo PDF 1 trang → điện thoại 390 px không cuộn ngang → khách mở link hóa đơn phải đăng nhập | 23/23 bước đạt, 0 lỗi JavaScript / console (25/11/2026) |
| TC-Q4-11 | Điện thoại 390 px: thanh dưới Tìm kèo / Hôm nay / Đăng kèo / Kèo của tôi / Tổng quan; khách tìm "kho cau" ở Tổng quan, bấm thì sang Đăng nhập và quay lại đúng Kho cầu; nút tài khoản góc phải chỉ có Cài đặt, Đăng xuất; Cài đặt: bỏ "Hôm nay", thêm "Kho cầu", đưa lên trước, lưu → thanh dưới đổi, lưu theo tài khoản, tải lại vẫn giữ, khôi phục mặc định; chế độ Tối đổi ngay, tải lại không nháy trắng, Theo máy đổi theo máy không cần tải lại; đang tối nhưng bản in hóa đơn nền trắng; máy tính: thanh trên có Tổng quan, menu dọc sáng "Cài đặt" khi ở Hồ sơ, `/tai-khoan` chuyển sang `/tong-quan` | 27/27 bước đạt, không trang nào cuộn ngang (sáng và tối), 0 lỗi JavaScript / console (25/11/2026) |
| TC-Q4-12 | Hai trình duyệt song song (máy tính và điện thoại): chia sẻ kèo chép đúng tin tuyển người; "Kèo của tôi" thành "Lịch sử", đường dẫn cũ vẫn vào được; nhóm chat: tin đến người kia không cần tải lại; **số tin chưa xem** ở "Lịch sử" tăng ngay 1 → 2 (thanh trên, thanh dưới điện thoại, tab Tin nhắn, từng cuộc trò chuyện) và "2 tin chưa xem" ở Tổng quan, mở xong thì hết; nhắn riêng từ trang kèo; chặn → không gửi được, bỏ chặn → gửi lại được; người ngoài kèo không vào được nhóm, không có nút nhắn; chế độ tối, không cuộn ngang | 21/21 bước đạt; tin đến người kia khoảng 250–350 ms; 0 lỗi JavaScript (25/11/2026) |
| TC-Q4-13 | Hai trình duyệt: thanh dưới mặc định Tìm kèo · Lịch sử · Đăng kèo · Kho cầu · Tổng quan, máy tính không còn "Hôm nay", chip "Hôm nay" lọc đúng ngày; người chơi thấy số chủ kèo (gọi, Zalo), khách không thấy; người chơi gửi ảnh chuyển khoản → chủ kèo nhận email, thấy "Chờ xác nhận", xem ảnh, bấm "Đã trả"; hóa đơn có QR; **máy tính tải file PDF thật**, **điện thoại mở bảng chia sẻ file PDF**; chip "Chọn ngày" trên máy tính mở lịch khi bấm vào chip và lọc đúng ngày; quên mật khẩu bằng mã 4 số (nhập sai báo lỗi, nhập đúng đặt được mật khẩu mới, link cũ chuyển sang trang nhập mã); đăng ký kèm số `+84…` lưu thành `0…` | 28/28 bước đạt; PDF khoảng 220 KB, 1 trang A4, nền sáng cả khi đang ở chế độ tối; 0 lỗi JavaScript (27/11/2026) |
| TC-Q4-05 | Quét mã QR bằng **2 ứng dụng ngân hàng khác nhau** (không cần chuyển tiền thật) | Ứng dụng điền sẵn đúng ngân hàng, số tài khoản, tên, số tiền, nội dung. **Chưa làm**: chờ kiểm tra bằng điện thoại thật (rủi ro R7) |

**Việc còn lại:**
- Chuyển hai kịch bản trên thành bộ test E2E (Playwright) trong repo và chạy trên CI (WBS 5.3).
- Usability test luồng đăng kèo, chia tiền theo khoản, thu tiền với ≥ 8 người (WBS 5.5).

---

## Cập nhật tài liệu này

Cập nhật cột **Hiện trạng** ở mục 1 tại mỗi mốc trong [Gantt](03-gantt.md), và mỗi khi thêm ca kiểm tra mới.
