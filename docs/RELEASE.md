# Phát hành và tự nghiệm thu

**Sinh viên thực hiện:** An Đức Mạnh – MSSV 23110310 · Đồ án cá nhân
> Cập nhật: 09/12/2026. Quy ước nhánh, tag và số phiên bản: [GIT.md](GIT.md) mục 5. Cách cập nhật máy chủ: [DEPLOY.md](DEPLOY.md) mục 5.

## 1. Các bản phát hành

| Bản | Ngày | Mốc | Nội dung chính |
|---|---|---|---|
| `v0.1.0` | 13/11/2026 | M0 | Charter, WBS, Gantt; lõi nghiệp vụ ghép kèo, unit test, CI |
| `v0.2.0` | 23/11/2026 | M1 | Fullstack chạy thật tại https://sv22.bcse-vju.com: đăng ký / đăng nhập, tìm và lọc kèo, đăng kèo, tham gia / rời / hủy, Kèo của tôi |
| `v0.9.0` | 30/11/2026 | M2 | Chia chi phí theo từng khoản, thu tiền QR và các tiện ích quanh kèo (mục 2) |
| `v1.0.0` | 03/12/2026 | M5 | Lệnh xuất số liệu nghiên cứu, số liên hệ của kèo, trang Tìm kèo gọn hơn, sửa lỗi PDF, E2E trong repo (mục 4, 5) |
| `v1.1.0` | 03/12/2026 | — | Chống đăng kèo hàng loạt, chi tiêu theo tháng, báo rời kèo sát giờ (mục 6) |
| `v1.2.0` | 08/12/2026 | — | Giao diện mới cho mọi màn hình, cùng luồng và dữ liệu (mục 7) |
| `v1.3.0` | 09/12/2026 | — | Phản hồi điểm danh, báo cáo kèo giả, lệnh quản trị, độ tin cậy, hạn chế tham gia, đánh giá trình độ (mục 8) |
| `v1.4.0` | 09/12/2026 | — | Trang quản trị trên web: tài khoản quản trị riêng, Tổng quan, Báo cáo, Người dùng, Nhật ký, Số liệu nghiên cứu (mục 9) |

## 2. Ghi chú phát hành v0.9.0

### 2.1 Tính năng mới (PR #16 – #39)

- **Thu tiền bằng mã QR** (US-32): chủ kèo lưu tài khoản ngân hàng; người tham gia thấy mã VietQR có đúng số tiền và nội dung chứa mã kèo; chủ kèo đánh dấu "Đã trả".
- **Chi phí theo từng khoản** (US-33): sân, cầu, nước, ăn, khác; chọn ai cùng chịu từng khoản (có "Chọn tất cả", tích chọn nhanh); thêm bạn không dùng app bằng tên; làm tròn lên 1.000đ; người đã trả mà chi phí tăng thấy phần còn thiếu.
- **Kho cầu** (US-37): nhiều loại cầu, nhập nhanh 12 / 24 / 36 quả, giá bình quân, thanh mức cầu, tự trừ / hoàn khi lưu chi phí, thống kê theo tuần / tháng.
- **Ảnh bill và hóa đơn** (US-38): tối đa 7 ảnh bill; trang hóa đơn có mã QR, lưu PDF ngay trong trình duyệt (dùng được cả khi mở như ứng dụng trên điện thoại).
- **Ảnh chuyển khoản** (US-41): người chơi gửi tối đa 3 ảnh; chủ kèo nhận email và thấy nhãn "Chờ xác nhận".
- **Nhắn tin** (US-40): nhóm chat theo kèo và nhắn riêng, tin đến ngay qua WebSocket, đếm tin chưa đọc, chặn người nhắn riêng.
- **Tổng quan, Cài đặt, chế độ tối** (US-39): mọi tiện ích ở một trang có tìm kiếm không dấu; tự chọn 3 tiện ích ở thanh dưới, lưu theo tài khoản; Sáng / Tối / Theo máy.
- **Chia sẻ kèo và tin tổng kết** (US-14, US-35); **cài lên màn hình chính** (US-34).
- **Quên mật khẩu bằng mã OTP 4 số** (US-42): hiệu lực 10 phút, sai 5 lần thì hủy mã; đặt xong thì các máy khác phải đăng nhập lại.
- **Số điện thoại** (US-43): không bắt buộc; chỉ người cùng kèo thấy, có nút gọi và mở Zalo.
- **Giao diện**: icon SVG nét mảnh, ảnh đại diện và ảnh bìa (cắt, đổi WebP, xóa GPS); "Hôm nay" thành một bộ lọc ở trang tìm kèo.
- **Nhật ký sự kiện của kèo** (US-22, đợt 1): ghi tham gia, rời, đủ người, mở lại, hủy, lưu chi phí, đã trả, ảnh chuyển khoản, điểm danh; chỉ mã và số, không thông tin cá nhân.

### 2.2 Thay đổi phá vỡ

- **Bỏ bộ trích xuất bài đăng** (Charter 2.0, 24/11/2026): không còn "dán bài → tự điền" ở trang đăng kèo.
- **Bỏ link đặt lại mật khẩu**: `/dat-lai-mat-khau` chuyển về `/quen-mat-khau`; link trong thư cũ không còn dùng được.
- Thanh dưới đổi ô cuối từ "Tài khoản" thành "Tổng quan"; menu Tài khoản (góc phải trên) chỉ còn Cài đặt và Đăng xuất.

### 2.3 Cấu hình máy chủ (`backend/.env`)

Biến mới so với `v0.2.0` (giá trị không ghi ở đây; mẫu trong `backend/.env.example`):

| Biến | Dùng cho | Bắt buộc |
|---|---|---|
| `UPLOAD_DIR` | Thư mục lưu ảnh, nằm ngoài repo | Có |
| `APP_URL` | Link trong email | Có |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Gửi mã OTP, email ảnh chuyển khoản, hóa đơn | Không: thiếu thì không gửi thư, mọi thao tác khác vẫn chạy |

### 2.4 Nâng cấp

1. Thêm các biến ở mục 2.3 vào `backend/.env` trên máy chủ, tạo thư mục `UPLOAD_DIR` ([DEPLOY.md](DEPLOY.md) mục 3.4).
2. Chạy `bash deploy/deploy.sh main` trên máy chủ.
3. Kiểm tra theo [DEPLOY.md](DEPLOY.md) mục 4; footer hiện `v0.9.0`.

Không cần chuyển đổi dữ liệu: các trường mới đều có giá trị mặc định; collection mới (`shuttles`, `chats`, `chatreads`, `postevents`…) tự tạo khi dùng lần đầu.

### 2.5 Giới hạn còn biết

- **US-22 chưa xong**: đã ghi nhật ký sự kiện nhưng chưa có lệnh xuất CSV ẩn danh; làm trước `v1.0.0`.
- **Chưa có số liệu thử nghiệm thực tế**: chưa có người dùng ngoài tài khoản thử; nhật ký chỉ có từ 28/11/2026.
- **US-24, US-28 một phần**: chưa giới hạn số kèo đang mở / kèo trong ngày; chưa có phản hồi khi bị đánh dấu "Không đến".
- **Bỏ thông báo email** (US-19, US-20): sẽ làm bằng thông báo của ứng dụng di động (giai đoạn 2).
- Test E2E chạy trong lúc phát triển nhưng chưa nằm trong repo; đưa vào cùng `docs/TEST-REPORT.md`.

## 3. Tự nghiệm thu v0.9.0

**Cách làm:** mỗi user story mức **M** và **S** được đối chiếu với tiêu chí chấp nhận (AC) trong [04-user-stories.md](04-user-stories.md) bằng một hoặc hai cách:

- **Test tự động**: chạy `npm run test` ở gốc repo (backend Jest + Supertest với MongoDB trong bộ nhớ, frontend Vitest).
- **Kiểm tra tay**: trên bản production (https://sv22.bcse-vju.com), bằng điện thoại thật (Android, Chrome, mở như ứng dụng) và máy tính (Chrome, 1366 px); các bước ở mục 3.3.

### 3.1 Kết quả test tự động

| Phần | Lệnh | Kết quả | Ngày |
|---|---|---|---|
| Backend | `npm --prefix backend test` | 27 / 27 bộ, **248 / 248 test đạt** | 29/11/2026 |
| Frontend | `npm --prefix frontend test` | 11 / 11 file, **68 / 68 test đạt** | 29/11/2026 |

### 3.2 Bảng nghiệm thu theo user story

Cột "Kiểm tra tay" ghi mã bước ở mục 3.3. Story ghi "Đạt" khi test tự động đạt **và** bước kiểm tra tay tương ứng đạt (sinh viên tự kiểm tra trên thiết bị, ngày 29/11/2026).

| Story | Mức | AC chính | Test tự động | Kiểm tra tay | Kết quả |
|---|:-:|---|---|---|---|
| US-06 Xem kèo khi chưa đăng nhập | M | Chỉ kèo chưa bắt đầu, chưa hủy, sớm nhất trước | `post/post.test.js` | K1 || Đạt |
| US-07 Lọc khu vực, ngày | M | Ngày theo giờ Việt Nam; bộ lọc nằm trên URL | `post/post.test.js`, `utils/vnTime.test.js` | K1 || Đạt |
| US-08 Lọc theo trình độ | M | Khoảng trình độ chứa trình độ hồ sơ (BR-09) | `post/post.test.js`, `utils/skillLevel.test.js` | K1 || Đạt |
| US-09 Chi tiết kèo | M | Không lộ email; "Còn N chỗ / Đủ người / Đã hủy" | `post/post.test.js`, `PostCard.test.tsx` | K2 || Đạt |
| US-11 Đăng kèo | M | BR-01 → BR-05; lỗi chỉ rõ ô sai | `post/post.rules.test.js`, `post/post.test.js`, `postForm.test.ts` | K2 || Đạt |
| US-14 Chia sẻ link kèo | S | Mở hộp chia sẻ; link vào thẳng chi tiết | `share.test.ts` | K2 || Đạt |
| US-15 Tham gia kèo | M | BR-06 → BR-11; bấm cùng lúc không vượt số chỗ | `post/post.rules.test.js`, `post/post.test.js` | K3 || Đạt |
| US-16 Rời kèo | M | Trước giờ bắt đầu; mở lại kèo đủ người (BR-12) | `post/post.rules.test.js`, `post/post.test.js` | K3 || Đạt |
| US-17 Hủy kèo | M | Chỉ chủ kèo; hỏi xác nhận; kèo hủy bị ẩn (BR-13) | `post/post.rules.test.js`, `post/post.test.js` | K3 || Đạt |
| US-18 Kèo của tôi | M | Hai tab có số lượng; "Đã diễn ra" | `user/my-posts.test.js`, `myPosts.test.ts` | K4 || Đạt |
| US-32 Thu tiền QR | M | QR đúng số tiền, nội dung có mã kèo; ẩn khi chưa có tài khoản; "Đã trả" | `post/payment.test.js`, `user/bank-account.test.js`, `utils/vietqr.test.js`, `PaymentCard.test.tsx` | K5 || Đạt |
| US-33 Chi phí theo khoản | M | Thêm / sửa / xóa khoản; chọn người cùng chịu; làm tròn 1.000đ; "còn thiếu" | `post/costs.rules.test.js`, `post/payment.test.js`, `costs.test.ts` | K5 || Đạt |
| US-34 Cài lên màn hình chính | S | Gợi ý cài; mở không có thanh địa chỉ, có biểu tượng riêng | — | K9 || Đạt |
| US-35 Tin tổng kết | S | Đoạn tin có giờ, sân, người, số tiền, link | `share.test.ts` | K5 || Đạt |
| US-37 Kho cầu | S | 12 / 24 / 36 quả; giá bình quân; tự trừ / hoàn; thống kê | `shuttle/shuttle.test.js` | K6 || Đạt |
| US-38 Ảnh bill, hóa đơn | S | 7 ảnh, xóa GPS; khách không thấy; lưu PDF | `post/bills.test.js`, `images.test.js`, `images.test.ts` | K6 || Đạt |
| US-39 Tổng quan, Cài đặt, chế độ tối | S | Tìm không dấu; 3 tiện ích lưu theo tài khoản; Sáng / Tối / Theo máy | `user/tab-bar.test.js`, `features.test.ts`, `nav.test.ts` | K8 || Đạt |
| US-40 Nhắn tin | S | Chỉ người cùng kèo; tin đến ngay; đếm chưa đọc; chặn; ≤ 20 tin / phút | `chat/chat.test.js` | K7 || Đạt |
| US-41 Ảnh chuyển khoản | S | Tối đa 3 ảnh; chỉ chủ kèo và người gửi thấy; "Chờ xác nhận" | `post/proofs.test.js` | K5 || Đạt |
| US-42 Quên mật khẩu (OTP) | S | Mã 4 số, 10 phút, sai 5 lần hủy; không lộ email có tồn tại; máy khác phải đăng nhập lại | `auth/reset-password.test.js` | K10 || Đạt |
| US-43 Số điện thoại | S | Không bắt buộc; số di động VN; chỉ người cùng kèo thấy | `user/phone.test.js` | K2 || Đạt |
| US-22 Xuất số liệu | M | CSV ẩn danh, loại tài khoản thử | `post/events.test.js` (chỉ phần nhật ký) | — | **Chưa đạt**: chưa có lệnh xuất (mục 2.5) |
| US-24 Chống đăng kèo hàng loạt | S | 3 kèo đang mở, 5 kèo / ngày, chặn kèo trùng | `auth/rate-limit.test.js` (chỉ giới hạn tạo tài khoản) | — | **Một phần** |
| US-28 Điểm danh | S | Đánh dấu có đến / không đến; phản hồi khi sai | `post/payment.test.js`, `post/events.test.js` | K5 | **Một phần**: phần điểm danh đạt (K5); chưa có phản hồi khi bị đánh dấu sai |
| US-19, US-20 Email thông báo | S | — | — | — | **Bỏ**, chuyển sang thông báo của app (giai đoạn 2) |
| US-25, US-26 Báo cáo kèo, quản trị | S | — | — | — | **Chưa làm** |

Story mức **C** (US-10, US-21, US-27, US-29 → US-31, US-36) không nằm trong phạm vi nghiệm thu bản này.

### 3.3 Các bước kiểm tra tay

Làm trên https://sv22.bcse-vju.com với hai tài khoản (A: chủ kèo, B: người chơi), một trình duyệt mỗi tài khoản. Bước nào sai thì ghi vào bug log (`docs/TEST-REPORT.md`) thay vì ghi "Đạt".

| Mã | Bước | Kết quả mong đợi | Điện thoại | Máy tính |
|---|---|---|---|---|
| K1 | Chưa đăng nhập, mở trang chủ; chọn khu vực, chọn ngày, chọn "Hôm nay"; tải lại trang | Chỉ kèo sắp diễn ra; bộ lọc giữ nguyên sau khi tải lại và nằm trên URL; "Chọn ngày" mở lịch| Đạt | Đạt |
| K2 | A đăng kèo: thử giờ đã qua, giá âm rồi sửa đúng; mở chi tiết bằng B; bấm "Chia sẻ kèo" | Lỗi chỉ đúng ô sai; đăng xong có trang chi tiết; B không thấy email của A; số điện thoại của A chỉ hiện sau khi B tham gia| Đạt | Đạt |
| K3 | B tham gia đến khi đủ người, rời kèo, tham gia lại; A hủy một kèo khác | Đủ người thì nhãn đổi "Đủ người"; rời thì mở lại; hủy có hỏi xác nhận và kèo biến khỏi danh sách| Đạt | Đạt |
| K4 | Mở "Lịch sử" → hai tab | Số lượng đúng ở mỗi tab; kèo đã qua ghi "Đã diễn ra"| Đạt | Đạt |
| K5 | A thêm khoản sân (mọi người), khoản ăn (chỉ A); B xem QR; B gửi ảnh chuyển khoản; A bấm "Đã trả"; A tăng tiền sân; A điểm danh; bấm "Gửi tin thu tiền" | Số tiền mỗi người đúng, làm tròn 1.000đ; QR quét bằng app ngân hàng ra đúng số tiền và mã kèo; A thấy "Chờ xác nhận" và nhận email; sau khi tăng tiền B thấy "còn thiếu"; tin thu tiền đủ thông tin| Đạt | Đạt |
| K6 | A nhập 12 quả cầu với tổng tiền; dùng 3 quả trong khoản "Cầu"; tải 2 ảnh bill; bấm "Xuất hóa đơn" → lưu PDF | Thanh mức cầu giảm 3 quả; ảnh bill B xem được, khách không thấy; file PDF mở được, có QR và đủ khoản| Đạt | Đạt |
| K7 | A và B nhắn trong nhóm kèo và nhắn riêng; B chặn A | Tin đến ngay không tải lại; số chưa đọc hiện và mất khi mở; bị chặn thì A không gửi được| Đạt | Đạt |
| K8 | Mở Tổng quan, gõ "kho cau"; Cài đặt: đổi 3 tiện ích ở thanh dưới, chọn Tối; đăng xuất, đăng nhập lại | Ra "Kho cầu"; thanh dưới giữ lựa chọn sau đăng nhập lại; chế độ tối không nháy trắng khi mở| Đạt | Đạt |
| K9 | Điện thoại Android: Chrome → "Thêm vào màn hình chính", mở từ biểu tượng | Có biểu tượng và tên riêng; mở không có thanh địa chỉ | Đạt | — |
| K10 | Đăng xuất, "Quên mật khẩu?" bằng email của A; nhập sai mã 1 lần, rồi nhập đúng và đặt mật khẩu mới; mở lại trình duyệt khác đang đăng nhập A | Nhận thư có mã 4 số; sai báo lỗi; đúng thì đăng nhập được bằng mật khẩu mới; phiên ở trình duyệt khác bị đăng xuất| Đạt | Đạt |

### 3.4 Kết luận nghiệm thu

Kiểm tra ngày **29/11/2026** trên bản production, do sinh viên tự thực hiện và xác nhận.

| Hạng mục | Kết quả |
|---|---|
| Test tự động | Backend 248 / 248, frontend 68 / 68 đạt |
| Bước kiểm tra tay | **10 / 10 đạt** (K1 – K8, K10 trên cả điện thoại và máy tính; K9 chỉ áp dụng điện thoại) |
| Lỗi phát hiện | Không có lỗi mới trong lần nghiệm thu này |
| User story mức M | 11 / 12 đạt; US-22 chưa đạt (chưa có lệnh xuất số liệu) |
| User story mức S | 10 đạt; US-28, US-24 một phần; US-19, US-20 bỏ; US-25, US-26 chưa làm |

**Quyết định:** phát hành `v0.9.0` (mốc M2, feature freeze). Từ bản này chỉ sửa lỗi và làm US-22 cho tới `v1.0.0`; các giới hạn ở mục 2.5 được ghi nhận, không chặn phát hành.

## 4. Ghi chú phát hành v1.0.0

### 4.1 Tính năng mới (PR #44 – #51)

- **Lệnh xuất số liệu nghiên cứu** (US-22, PR #44): `npm run export:research` trên máy chủ xuất 5 file CSV ẩn danh và `summary.txt` tính sẵn H1 – H3; mã giả HMAC từ `RESEARCH_SALT`; tự loại tài khoản demo / thử ([DEPLOY.md](DEPLOY.md) mục 9).
- **Số liên hệ của từng kèo** (US-43, WBS 4.16, PR #46): ô số ở trang Đăng kèo (điền sẵn số hồ sơ, đổi được; "Lưu vào hồ sơ" khi hồ sơ chưa có số), sửa ở trang chi tiết; mời thêm số khi tham gia; nút gọi trong chat riêng và Lịch sử; số trên hóa đơn; tìm "số điện thoại" ở Tổng quan.
- **Trang Tìm kèo gọn hơn** (US-07, WBS 4.17, PR #48): ô tìm tên sân / địa chỉ; mọi bộ lọc gom vào nút "Bộ lọc" (trượt từ đáy trên điện thoại, xổ xuống trên máy tính, bấm "Áp dụng" mới lọc); nhãn bộ lọc đang bật có dấu ×.
- **Sơ đồ API** draw.io 3 trang (PR #50), ảnh kiến trúc trong [API.md](API.md).
- **E2E trong repo**: thư mục `e2e/`, 10 luồng, chạy bằng `npm test` ([TEST-REPORT.md](TEST-REPORT.md)).

### 4.2 Sửa lỗi

- PDF hóa đơn thiếu mã QR trên Safari (B-12, PR #47).
- Tab mở từ trước lần cập nhật máy chủ không tạo được PDF (B-13, PR #49).
- Gói JS chính vượt 150 KB: tách 6 trang ít dùng thành phần tải sau, còn 102,4 KB gzip (B-16).

Danh sách đầy đủ: bug log ở [TEST-REPORT.md](TEST-REPORT.md) mục 6.

### 4.3 Cấu hình máy chủ

- Biến mới, **không bắt buộc**: `RESEARCH_SALT` (chỉ cần khi chạy lệnh xuất số liệu; đã thêm trên máy chủ ngày 29/11/2026, không đổi giá trị).
- Không có thay đổi dữ liệu; trường `contactPhone` của kèo không có thì dùng số trong hồ sơ như cũ.

### 4.4 Nâng cấp

1. PR `develop` → `main` (merge commit), gắn tag `v1.0.0`.
2. Trên máy chủ: `bash deploy/deploy.sh main` ([DEPLOY.md](DEPLOY.md) mục 5). Từ bản này `deploy.sh` giữ file của bản trước 7 ngày cho các tab đang mở.
3. Kiểm tra theo [DEPLOY.md](DEPLOY.md) mục 4; footer hiện `v1.0.0`.

### 4.5 Giới hạn còn biết

- **Chưa có số liệu thử nghiệm thực tế** và chưa có usability test (WBS 6.2, 5.5): công cụ thu và xuất số liệu đã sẵn sàng.
- US-24, US-28 làm một phần; US-25, US-26 chưa làm; US-19, US-20 (email thông báo) bỏ, chuyển sang thông báo của ứng dụng di động (giai đoạn 2).
- E2E chưa chạy trong CI; chưa thử trên iPhone thật; chưa đo tải với ≥ 100 kèo ([TEST-REPORT.md](TEST-REPORT.md) mục 7).

## 5. Tự nghiệm thu v1.0.0

### 5.1 Kết quả test tự động (03/12/2026)

| Phần | Kết quả |
|---|---|
| Backend | 30 / 30 bộ, **286 / 286 test đạt**, coverage dòng 97,3% |
| Frontend | 13 / 13 file, **80 / 80 test đạt** |
| E2E | 10 / 10 luồng, **202 / 202 bước đạt** |
| Thư viện | 0 lỗ hổng (`npm audit --omit=dev`) |

### 5.2 Story thay đổi từ sau v0.9.0

| Story | Thay đổi | Test tự động | E2E | Kết quả |
|---|---|---|---|---|
| US-22 Xuất số liệu | Lệnh xuất CSV + `summary.txt` | `research/compute.test.js`, `research/export.test.js` | — (chạy trên máy chủ 29/11/2026: xuất được, `summary.txt` đúng định dạng) | **Đạt** |
| US-43 Số điện thoại | Số liên hệ của từng kèo, mời thêm số, gọi nhanh | `post/contact-phone.test.js` | 09 (25 bước) | **Đạt** (tự động + kiểm tra tay K11) |
| US-07 Lọc kèo | Bảng "Bộ lọc", ô tìm tên sân | `postFilter.test.ts` | 01, 10 (28 bước) | **Đạt** (tự động + kiểm tra tay K12) |
| US-38 Hóa đơn | Sửa thiếu QR, tab cũ sau deploy | `pdf.test.ts` | 05, 08 | **Đạt** (tự động + kiểm tra tay K13) |

Các story còn lại không đổi so với `v0.9.0` (mục 3.2); E2E chạy lại toàn bộ đều đạt.

### 5.3 Kiểm tra tay bổ sung (trên production, sau khi deploy v1.0.0)

Sinh viên tự kiểm tra trên production sau khi deploy `v1.0.0` (03/12/2026): 3 / 3 bước đạt trên điện thoại và máy tính.

| Mã | Bước | Kết quả mong đợi | Điện thoại | Máy tính |
|---|---|---|---|---|
| K11 | A đăng kèo với số liên hệ khác số hồ sơ; B tham gia; A sửa số ở trang chi tiết; B mở Lịch sử và chat riêng với A | B thấy số mới ở chi tiết kèo, Lịch sử (gọi nhanh), chat riêng; khách không thấy số | Đạt | Đạt |
| K12 | Trang Tìm kèo: gõ tên sân không dấu; mở "Bộ lọc", chọn ngày mai + khu vực, Áp dụng; bấm × một nhãn; tải lại trang | Danh sách đúng; nhãn bộ lọc đúng; tải lại vẫn giữ | Đạt | Đạt |
| K13 | Tab hóa đơn mở từ trước lần deploy; bấm "Tải PDF"; mở file | Trang tự tải lại nếu cần; PDF có mã QR và đủ khoản | Đạt | Đạt |

### 5.4 Điều kiện phát hành

| Điều kiện (mục 4 cũ) | Trạng thái |
|---|---|
| US-22 đạt | **Đạt** 29/11/2026 |
| `docs/TEST-REPORT.md` có kết quả E2E và bug log; không còn lỗi mức cao chưa sửa | **Đạt** 03/12/2026 (16 lỗi đã ghi, 15 đã sửa, 1 không tái hiện được) |
| Số liệu thử nghiệm đã xuất và phân tích (nếu có người dùng) | **Chưa có người dùng thật**: ghi ở mục 4.5 |
| Ghi chú phát hành; tự nghiệm thu lại các story đổi từ sau `v0.9.0` | **Đạt** (mục 4, 5.2); kiểm tra tay K11 – K13 đạt 03/12/2026 |

**Quyết định:** phát hành `v1.0.0` (mốc M5) với các giới hạn ở mục 4.5. Đã gắn tag và triển khai 03/12/2026; kiểm tra tay K11 – K13 đạt.

## 6. Ghi chú phát hành và tự nghiệm thu v1.1.0

### 6.1 Tính năng mới (WBS 4.8.5, 4.18)

- **Chống đăng kèo hàng loạt** (US-24, BR-19): tối đa 3 kèo chưa diễn ra, 5 kèo / ngày, chặn kèo trùng; báo lỗi tiếng Việt ở trang Đăng kèo.
- **Chi tiêu theo tháng** (US-36): thẻ ở đầu trang Lịch sử, 6 tháng gần nhất, phần của mình theo từng khoản (chưa có chi phí thì theo giá dự kiến, ghi rõ là ước tính).
- **Báo rời kèo sát giờ** (US-31): rời trong vòng 2 giờ trước giờ chơi → tin tự động trong nhóm chat của kèo (chủ kèo và người còn lại có tin chưa đọc), chủ kèo thấy "Đã rời sát giờ" ở trang chi tiết. Tiêu chí gốc là email; thay bằng tin trong app vì thông báo email đã bỏ.
- Dữ liệu mẫu có thêm một kèo đã diễn ra, đã chốt chi phí (để demo Lịch sử và thẻ chi tiêu).

### 6.2 Thay đổi có thể ảnh hưởng người dùng

- Người đang có 3 kèo chưa diễn ra sẽ không đăng thêm được cho tới khi hủy bớt hoặc kèo diễn ra.
- Không cần đổi cấu hình máy chủ, không cần chuyển dữ liệu (trường mới đều có giá trị mặc định).

### 6.3 Kết quả test tự động (03/12/2026)

| Phần | Kết quả |
|---|---|
| Backend | 33 / 33 bộ, **295 / 295 test đạt**, coverage dòng 97,5% |
| Frontend | 13 / 13 file, **81 / 81 test đạt** |
| E2E | 11 / 11 luồng, **213 / 213 bước đạt** |

### 6.4 Kiểm tra tay (trên production, sau khi deploy v1.1.0)

Kết quả chỉ ghi sau khi sinh viên tự làm trên thiết bị.

| Mã | Bước | Kết quả mong đợi | Điện thoại | Máy tính |
|---|---|---|---|---|
| K14 | Tài khoản A đăng 3 kèo ở tương lai, thử đăng kèo thứ 4; đăng lại một kèo cùng sân, lệch 30 phút | Kèo thứ 4 bị chặn với lời báo "3 kèo chưa diễn ra"; kèo trùng báo giờ của kèo cũ | | |
| K15 | A đăng kèo bắt đầu sau khoảng 1 giờ; B tham gia rồi rời | A thấy tin tự động trong nhóm chat (có số tin chưa đọc) và dòng "Đã rời sát giờ: B" ở chi tiết kèo | | |
| K16 | Mở Lịch sử với tài khoản đã có kèo đã diễn ra, đã chốt chi phí | Thẻ "Chi tiêu theo tháng" có cột tháng này đúng phần của mình | | |

## 7. Ghi chú phát hành và tự nghiệm thu v1.2.0

### 7.1 Giao diện mới (WBS 4.19)

Cùng các luồng và dữ liệu như `v1.1.0`, đổi cách trình bày trên mọi màn hình (chi tiết và ảnh chụp: [UI.md](UI.md)).

- **Nền tảng chung:** bảng màu xanh đậm, vàng chanh và nền ngà; mỗi màn hình chỉ một nút màu chanh cho việc chính; chế độ tối dùng cùng bộ màu.
- **Khung ứng dụng:** nội dung một cột rộng tối đa 680 px ở mọi cỡ màn hình; điện thoại có thanh tiện ích ở đáy với nút Đăng kèo ở giữa; máy tính (từ 1024 px) có thanh điều hướng bên trái.
- **Tìm kèo:** dải chọn ngày, thẻ kèo có giờ chơi lớn, chỗ trống dạng chấm, trình độ và giá mỗi người; bộ lọc mở thành bảng riêng.
- **Chi tiết kèo:** phần đầu nền tối (ngày, giờ, địa chỉ, giá, trình độ), lưới chỗ trống theo Nam / Nữ / Chung; người trong kèo thấy bốn mục Thông tin, Chi phí, Thanh toán, Nhóm (mở thẳng bằng đường dẫn `?muc=`); nút Tham gia / Rời kèo dính ở đáy.
- **Đăng kèo:** ba nhóm đánh số, nút + / − cho từng loại chỗ, chọn khoảng trình độ bằng cách bấm; nút Đăng kèo dính ở đáy.
- **Chi phí và thanh toán:** tổng chi phí nổi bật; khối "Cần chuyển" nền tối, mã QR luôn trên nền trắng; chủ kèo có thanh tiến độ thu tiền và số ảnh chuyển khoản chờ xác nhận.
- **Lịch sử, Kho cầu, Tổng quan:** Lịch sử chia "Sắp diễn ra" và "Đã diễn ra"; thẻ chi tiêu theo tháng nền tối; Kho cầu có nút xóa dạng biểu tượng; Tổng quan dạng lưới hai cột.
- **Tài khoản:** Đăng nhập, Đăng ký, Quên mật khẩu, Cài đặt và trang 404 theo cùng kiểu.
- **Hóa đơn:** phần đầu nền tối có tổng chi phí; loại người (chủ kèo, người chơi, không dùng app) ghi dưới tên; trạng thái trả tiền thành nhãn màu. Bản in và file PDF giữ nguyên màu phần đầu.
- **Tin nhắn:** khung chat chiếm trọn chiều cao dưới thanh đầu; tin của mình nền tối; nút gửi màu chanh.

### 7.2 Thay đổi có thể ảnh hưởng người dùng

- Người chưa tham gia kèo chỉ thấy phần Thông tin của trang chi tiết (như trước, nhưng nay không còn các mục khác bên dưới).
- Đường dẫn cũ vẫn mở được; không đổi API, dữ liệu hay cấu hình máy chủ, chỉ cần build lại frontend.
- Kỹ thuật: CI dùng `actions/cache@v6` và `actions/upload-artifact@v7` (chạy trên Node.js 24); sửa một test nhật ký sự kiện thỉnh thoảng lỗi khi hai sự kiện cùng thời điểm.

### 7.3 Kết quả test tự động (08/12/2026)

| Phần | Kết quả |
|---|---|
| Backend | 33 / 33 bộ, **295 / 295 test đạt**, coverage dòng 97,5% |
| Frontend | 13 / 13 file, **88 / 88 test đạt** |
| E2E | 11 / 11 luồng, **217 / 217 bước đạt** |
| Gói JS chính | 104,7 KB gzip (ngưỡng ≤ 150 KB) |

### 7.4 Kiểm tra tay (trên production, sau khi deploy v1.2.0)

Kết quả chỉ ghi sau khi sinh viên tự làm trên thiết bị.

| Mã | Bước | Kết quả mong đợi | Điện thoại | Máy tính |
|---|---|---|---|---|
| K17 | Tài khoản B tham gia kèo của A, mở chi tiết kèo, chuyển qua bốn mục, quét mã QR ở mục Thanh toán bằng ứng dụng ngân hàng | Bốn mục chuyển được, nút Rời kèo không che nội dung; ứng dụng ngân hàng điền đúng số tiền và nội dung | | |
| K18 | A mở hóa đơn của kèo đã có chi phí, bấm "Tải PDF" | File PDF có phần đầu nền tối với tổng chi phí, nhãn trạng thái, mã QR quét được | | |
| K19 | Bật chế độ tối; mở Tìm kèo, Chi tiết kèo, Đăng kèo, Tin nhắn; với bản đã cài lên màn hình chính thì mở lại sau khi deploy | Chữ đọc rõ trên mọi nền; bản đã cài hiện giao diện mới, không lẫn giao diện cũ | | |

## 8. Ghi chú phát hành và tự nghiệm thu v1.3.0

### 8.1 Tính năng mới (PR #73 – #76)

- **Phản hồi điểm danh (US-28):** người bị chủ kèo ghi "Không đến" gửi phản hồi kèm lý do; người tham gia báo "Kèo không diễn ra". Chủ kèo chỉ thấy nhãn "Có phản hồi", không thấy nội dung và người báo. Phản hồi đang chờ thì lần vắng đó chưa tính vào độ tin cậy.
- **Báo cáo kèo giả (US-25, BR-20):** người dùng báo kèo kèm lý do (kèo giả, sai thông tin, quảng cáo, lừa đảo). Đủ 3 người khác nhau báo (tính cả báo "Kèo không diễn ra") thì kèo tự tạm ẩn: không hiện ở danh sách, không tham gia được (`409 POST_HIDDEN`).
- **Lệnh quản trị (US-26):** quản trị viên xử lý trên máy chủ bằng `npm run admin` ([DEPLOY.md](DEPLOY.md) mục 10): xem báo cáo, khôi phục / ẩn hẳn kèo, khóa / mở khóa tài khoản, chấp nhận / bác bỏ phản hồi điểm danh. Mỗi thao tác ghi vào `adminactions`. Tài khoản bị khóa không đăng nhập được, mọi phiên cũ hết hiệu lực.
- **Độ tin cậy (US-29):** tỷ lệ có mặt của người chơi, hiện ở trang Hồ sơ và danh sách người trong kèo khi đã được điểm danh từ 3 kèo.
- **Hạn chế tham gia (US-30, BR-21):** vắng 2 lần trong 30 ngày thì 7 ngày không tham gia kèo mới (`409 JOIN_RESTRICTED`, báo giờ mở lại).
- **Đánh giá trình độ (US-21):** sau giờ kết thúc, người cùng kèo chấm trình độ nhau (đúng / cao hơn / thấp hơn); đủ 3 lượt mới hiện kết quả.

### 8.2 Thay đổi có thể ảnh hưởng người dùng và máy chủ

- Thêm 3 collection `reports`, `adminactions`, `levelratings` (Mongoose tự tạo, không cần lệnh chuyển dữ liệu); `users` thêm `lockedAt`, `posts` thêm `hiddenAt`, `hiddenBy`.
- Nâng `mongoose` 9.12.1 → 9.13.3 vì lỗ hổng mức cao mới công bố (GHSA-25v4-hrwm-qj9f, GHSA-xfcm-rmv3-crmq); cập nhật bằng `deploy.sh` như thường lệ (có cài lại thư viện).
- `.env` thêm biến không bắt buộc `ADMIN_NAME` (tên người vận hành ghi vào nhật ký quản trị).
- Từ 08/12/2026 bản chạy thật ở https://sv26.bcse-vju.com (máy sv22 sập, [RISKS.md](RISKS.md) R15).

### 8.3 Kết quả test tự động (09/12/2026)

| Phần | Kết quả |
|---|---|
| Backend | 39 / 39 bộ, **330 / 330 test đạt**, coverage dòng 97,9% |
| Frontend | 17 / 17 file, **106 / 106 test đạt** |
| E2E | 14 / 14 luồng, **244 / 244 bước đạt** |
| Thư viện | 0 lỗ hổng (`npm audit --omit=dev`, backend và frontend) |
| Gói JS chính | 107,7 KB gzip (ngưỡng ≤ 150 KB) |

### 8.4 Tự nghiệm thu theo user story

| Story | Mức | Test tự động | E2E | Kết quả |
|---|---|---|---|---|
| US-28 Phản hồi điểm danh | S | `post/attendance-report.test.js`, `AfterGameCard.test.tsx` | 12 (10 bước) | **Đạt** (tự động) |
| US-25 Báo cáo kèo giả | S | `post/post-report.test.js`, `ReportPostCard.test.tsx` | 13 (9 bước) | **Đạt** (tự động) |
| US-26 Quản trị | S | `admin/admin.test.js` | — (lệnh trên máy chủ, kiểm tra tay K21) | **Đạt** (tự động) |
| US-29 Độ tin cậy | C | `user/reliability.test.js`, `ReliabilityCard.test.tsx` | — (dữ liệu mẫu chưa có đủ 3 kèo đã điểm danh) | **Đạt** (tự động) |
| US-30 Hạn chế tham gia | C | `user/join-restriction.test.js`, `ReliabilityCard.test.tsx` | — | **Đạt** (tự động) |
| US-21 Đánh giá trình độ | C | `post/level-rating.test.js`, `LevelRatingCard.test.tsx` | 14 (8 bước) | **Đạt** (tự động) |

### 8.5 Kiểm tra tay (trên production, sau khi deploy v1.3.0)

Kết quả chỉ ghi sau khi sinh viên tự làm trên thiết bị.

| Mã | Bước | Kết quả mong đợi | Điện thoại | Máy tính |
|---|---|---|---|---|
| K20 | A ghi B "Không đến" ở kèo đã diễn ra; B mở kèo, gửi phản hồi | B thấy "Bạn đã phản hồi lúc …"; A thấy nhãn "Có phản hồi", không thấy nội dung | | |
| K21 | Ba tài khoản báo cáo một kèo; trên máy chủ chạy `npm run admin -- reports` rồi `restore <mã kèo> --reason "..."` | Kèo bị ẩn sau người thứ 3; lệnh liệt kê đúng kèo; khôi phục xong kèo hiện lại ở danh sách; `npm run admin -- log` có dòng vừa làm | | |
| K22 | Trên máy chủ khóa tài khoản C (`lock`), rồi C tải lại trang và đăng nhập lại | C bị đăng xuất; đăng nhập báo tài khoản bị khóa; `unlock` xong đăng nhập được | | |
| K23 | Sau giờ kết thúc một kèo, B chấm trình độ A và người khác, lưu, mở lại | Lựa chọn được giữ; sửa được; không ai thấy B chấm gì | | |

## 9. Ghi chú phát hành và tự nghiệm thu v1.4.0

### 9.1 Tính năng mới (WBS 4.20, PR #81)

- **Tài khoản quản trị tách riêng:** lưu ở collection `admins`, không có tính năng của người chơi. Đăng nhập ở cùng trang Đăng nhập; email quản trị được chuyển sang `/quan-tri`. Token quản trị hạn 8 giờ, chỉ gọi được nhóm `/api/admin`; token người chơi gọi nhóm này nhận `403 NOT_ADMIN`.
- **Tạo tài khoản quản trị:** tự tạo khi khởi động từ `ADMIN_EMAIL` / `ADMIN_PASSWORD` trong `.env` (chỉ tạo nếu email chưa có, không bao giờ đổi mật khẩu tài khoản đã có), hoặc bằng lệnh `npm run admin -- create-admin` ([DEPLOY.md](DEPLOY.md) mục 10.2).
- **Trang quản trị `/quan-tri`** ([UI.md](UI.md) mục 3.10):
  - **Tổng quan:** số người dùng (tách tài khoản thử), kèo sắp diễn ra / đang bị ẩn, số kèo có báo cáo chờ xử lý.
  - **Báo cáo:** báo cáo gom theo kèo, kèm chủ kèo và lịch sử đăng kèo của chủ kèo; Khôi phục / Ẩn hẳn kèo; Chấp nhận / Bác bỏ phản hồi điểm danh.
  - **Người dùng:** tìm theo email / tên, lọc tài khoản bị khóa, 20 người mỗi trang; trang chi tiết có Khóa / Mở khóa.
  - **Nhật ký:** mọi thao tác của quản trị viên (ai, lúc nào, lý do).
  - **Số liệu nghiên cứu (US-22):** chọn khoảng ngày, xem H1 – H3 so với ngưỡng, tải file zip đã ẩn danh như lệnh `export:research`.
- Mọi thao tác ghi bắt buộc nhập lý do và được lưu vào `adminactions` (người làm là email quản trị). Lệnh `npm run admin` vẫn dùng được như trước.

### 9.2 Thay đổi có thể ảnh hưởng người dùng và máy chủ

- Thêm collection `admins` (Mongoose tự tạo, không cần lệnh chuyển dữ liệu); `adminactions` thêm trường `actor`.
- `POST /api/auth/login` trả thêm `role` (`user` hoặc `admin`); ứng dụng người chơi không cần đổi.
- `.env` thêm biến không bắt buộc `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME`. Xóa `ADMIN_PASSWORD` khỏi `.env` sau lần khởi động đầu tiên đã tạo xong tài khoản.
- Giao diện quản trị là gói tải sau riêng (7,7 KB JS + 1,4 KB CSS gzip), người chơi không tải gói này.
- Máy phát triển: `npm run seed:demo` nay xóa cả báo cáo và đánh giá trình độ của kèo mẫu cũ, nên Tổng quan không còn đếm báo cáo của kèo đã bị xóa.

### 9.3 Kết quả test tự động (09/12/2026)

| Phần | Kết quả |
|---|---|
| Backend | 42 / 42 bộ, **357 / 357 test đạt**, coverage dòng 98,1% |
| Frontend | 22 / 22 file, **122 / 122 test đạt** |
| E2E | 15 / 15 luồng, **260 / 260 bước đạt** |
| Thư viện | 0 lỗ hổng (`npm audit --omit=dev`, backend và frontend) |
| Gói JS chính | 107,9 KB gzip (ngưỡng ≤ 150 KB) |

### 9.4 Tự nghiệm thu theo user story

| Story | Mức | Test tự động | E2E | Kết quả |
|---|---|---|---|---|
| US-26 Quản trị (trang web) | S | `admin/admin-web.test.js`, `admin/admin-account.test.js`, `AdminReportsPage.test.tsx`, `AdminUsersPage.test.tsx`, `AdminApp.test.tsx` | 15 (16 bước) | **Đạt** (tự động) |
| US-22 Xuất số liệu (trên web) | M | `admin/admin-dashboard.test.js`, `AdminResearchPage.test.tsx`, `adminResearch.test.ts` | 15 | **Đạt** (tự động) |

### 9.5 Kiểm tra tay (trên production, sau khi deploy v1.4.0)

Kết quả chỉ ghi sau khi sinh viên tự làm trên thiết bị.

| Mã | Bước | Kết quả mong đợi | Điện thoại | Máy tính |
|---|---|---|---|---|
| K24 | Điền `ADMIN_EMAIL`, `ADMIN_PASSWORD` vào `.env` trên máy chủ, deploy, rồi đăng nhập bằng email đó ở trang Đăng nhập | Log khởi động báo đã tạo tài khoản quản trị; đăng nhập xong vào thẳng `/quan-tri`, không thấy giao diện người chơi | | |
| K25 | Ba tài khoản báo cáo một kèo; quản trị viên mở Báo cáo, bấm Khôi phục kèo và ghi lý do | Kèo hiện ở Báo cáo với nhãn tạm ẩn; khôi phục xong kèo hiện lại ở Tìm kèo; Nhật ký có dòng vừa làm | | |
| K26 | Quản trị viên khóa tài khoản C ở trang Người dùng, C tải lại trang; sau đó mở khóa | C bị đăng xuất, đăng nhập báo tài khoản bị khóa; mở khóa xong đăng nhập được | | |
| K27 | Mở Số liệu nghiên cứu, chọn khoảng ngày, bấm Xem số liệu rồi Tải file zip | Hiện H1 – H3 (hoặc "chưa đủ dữ liệu"); file zip mở được, không có tên, email, số điện thoại | | |
