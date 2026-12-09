# Báo cáo kiểm thử

**Sinh viên thực hiện:** An Đức Mạnh – MSSV 23110310 · Đồ án cá nhân
> Cập nhật: 09/12/2026, sau bản `v1.3.0`: thêm trang quản trị (WBS 4.20). Ngưỡng chất lượng: [QUALITY.md](QUALITY.md). Tự nghiệm thu theo user story: [RELEASE.md](RELEASE.md).

## 1. Chiến lược kiểm thử

| Tầng | Công cụ | Phạm vi | Chạy khi nào |
|---|---|---|---|
| Unit + API (backend) | Jest, Supertest, MongoDB trong bộ nhớ (replica set) | Quy tắc nghiệp vụ BR-01…BR-19, mọi endpoint, quyền, bảo mật, transaction, nhật ký, xuất số liệu | Mỗi lần commit (CI GitHub Actions) |
| Unit + component (frontend) | Vitest, Testing Library | Hàm tính chi phí, bộ lọc, định dạng, ảnh, form, thẻ thanh toán | Mỗi lần commit (CI) |
| E2E (trình duyệt thật) | Puppeteer + Chrome, thư mục [`e2e/`](../e2e) | 15 luồng người dùng trên giao diện thật (gồm trang quản trị), cỡ điện thoại 390 px và máy tính 1366 px, cả chế độ tối | Trước mỗi lần phát hành, trên máy phát triển |
| Smoke test máy chủ | `npm run smoke` (backend) | Đăng ký, đăng nhập, đăng kèo, tranh chỗ cùng lúc, rời, hủy trên production | Sau mỗi lần triển khai |
| Kiểm tra tay | Điện thoại Android thật + máy tính | 10 bước K1 – K10 trên production ([RELEASE.md](RELEASE.md) mục 3.3) | Trước khi gắn tag phát hành |

## 2. Môi trường

- Máy phát triển: Windows 11, Node.js 24, MongoDB chạy dạng replica set `rs0`, Chrome bản ổn định.
- E2E chạy với dữ liệu mẫu (`npm run seed:demo`, chỉ các tài khoản `@example.com`), nạp lại trước mỗi luồng; tài khoản tạo mới dùng tên miền `@smoke.local`.
- Khi chạy E2E, bộ chạy để trống `SMTP_USER` / `SMTP_PASS`: **không gửi thư thật**; nội dung thư (mã OTP) in ra log để luồng đọc.
- Production: https://sv26.bcse-vju.com từ 08/12/2026, trước đó https://sv22.bcse-vju.com (Cloudflare → Nginx → Node.js, PM2), xem [DEPLOY.md](DEPLOY.md).

## 3. Cách chạy

```bash
npm run test                 # unit backend + frontend (ở gốc repo)
cd backend && npm run test:coverage
cd e2e && npm install && npm test          # toàn bộ 15 luồng E2E
cd e2e && npm test -- 03 08                # chỉ một số luồng
```

- `e2e/run.cjs` tự bật backend và frontend, chạy tuần tự `01-…cjs` → `10-…cjs`, in bảng tổng kết và ghi `e2e/output/ket-qua.json`. Ảnh chụp màn hình, file PDF tải về, log backend nằm ở `e2e/output/` (không đưa lên Git).
- Cần tắt `npm run dev` ở backend / frontend trước khi chạy (bộ chạy dùng cổng 8080 và 5173).
- Đường dẫn Chrome và địa chỉ đổi được bằng biến `CHROME_PATH`, `E2E_URL`, `E2E_API`.
- Luồng E2E chọn phần tử theo `data-testid` (ví dụ `[data-testid=filter-panel]`), `id` của ô nhập, vai trò ARIA hoặc chữ trên nút; không dựa vào tên class CSS, để đổi giao diện (WBS 4.19) không làm hỏng test. Thêm phần tử mới cần kiểm thử thì gắn `data-testid` trong component.

## 4. Kết quả (09/12/2026, sau `v1.3.0`, có trang quản trị)

### 4.1 Tổng hợp

| Tầng | Kết quả |
|---|---|
| Backend | 42 / 42 bộ, **357 / 357 test đạt**; coverage dòng **98,1%** (ngưỡng ≥ 80%) |
| Frontend | 22 / 22 file, **122 / 122 test đạt** |
| E2E | 15 / 15 luồng, **260 / 260 bước đạt**, khoảng 6 phút |
| Thư viện | `npm audit --omit=dev`: 0 lỗ hổng (backend, frontend) |
| Gói JS chính | **107,9 KB** gzip (ngưỡng ≤ 150 KB, QUALITY Q3) sau khi tách 6 trang ít dùng thành phần tải sau (bug B-16); giao diện quản trị là gói tải sau riêng (7,7 KB JS + 1,4 KB CSS gzip) |
| Typecheck, lint, build | `tsc -b`, `oxlint --deny-warnings`, `vite build` không lỗi |

### 4.2 Các luồng E2E

| Luồng | Nội dung chính | Cỡ màn hình | Bước đạt |
|---|---|---|:-:|
| `01-dang-tim-tham-gia` | Danh sách kèo, bộ lọc khu vực, chặn trang cần đăng nhập, sai mật khẩu, đăng kèo, tham gia, Lịch sử, token hết hạn giữa chừng, hủy kèo, trang 404; nút + / − chỗ và chọn khoảng trình độ ở Đăng kèo | 1366 px | 16 / 16 |
| `02-tai-khoan` | Đăng ký (số điện thoại sai / đúng), menu tài khoản, thanh dưới, hồ sơ, đổi mật khẩu (3 trường hợp), đăng xuất, đăng nhập lại | 390 px | 13 / 13 |
| `03-chi-phi-thu-tien` | Chi phí theo khoản, chọn người cùng chịu, bạn không dùng app, mã QR đúng số tiền, đã trả / còn thiếu | 390 + 1366 px | 13 / 13 |
| `04-anh-dai-dien-anh-bia` | Ảnh đại diện, ảnh bìa, file không phải ảnh bị chặn, icon | 390 + 1366 px | 15 / 15 |
| `05-kho-cau-bill-hoa-don` | Kho cầu 12 / 24 / 36 quả, giá bình quân, khoản cầu tự trừ kho, ảnh bill, hóa đơn, PDF | 390 + 1366 px | 23 / 23 |
| `06-tong-quan-cai-dat` | Tổng quan (khách / đăng nhập), tìm tiện ích không dấu, menu tài khoản, Cài đặt, chế độ tối không nháy trắng, chọn 3 tiện ích thanh dưới | 390 + 1366 px | 27 / 27 |
| `07-nhan-tin` | Tin tổng kết, nhóm kèo, nhắn riêng thời gian thực (2 trình duyệt), số tin chưa đọc, chặn, hết hạn 2 giờ | 390 + 1366 px | 21 / 21 |
| `08-hoa-don-chuyen-khoan-otp` | Số điện thoại người cùng kèo, ảnh chuyển khoản + email chủ kèo, "Chờ xác nhận", hóa đơn có QR, PDF trên máy tính / chia sẻ trên điện thoại, quên mật khẩu bằng mã 4 số; số ảnh chuyển khoản chờ xác nhận ở mục Thanh toán | 390 + 1366 px | 24 / 24 |
| `09-so-lien-he` | Số liên hệ của kèo (điền sẵn / số khác / lưu vào hồ sơ), sửa ở chi tiết, mời thêm số khi tham gia, gọi nhanh ở Lịch sử, chat riêng, hóa đơn | 390 + 1366 px | 25 / 25 |
| `10-tim-keo-bo-loc` | Ô tìm tên sân, bảng "Bộ lọc" (Áp dụng / đóng không áp dụng / Esc), nhãn bộ lọc có dấu ×, chọn ngày, khách không có mục trình độ, chế độ tối | 390 + 1366 px | 28 / 28 |
| `11-gioi-han-chi-tieu-roi-sat-gio` | Thẻ chi tiêu 6 tháng (đúng 90.000đ của kèo mẫu), đăng kèo thứ 4 bị chặn với lời báo tiếng Việt, kèo trùng (`DUPLICATE_POST`), rời kèo sát giờ: tin tự động trong nhóm và dòng "Đã rời sát giờ" cho chủ kèo; Lịch sử chia "Sắp diễn ra" / "Đã diễn ra" | 390 + 1366 px | 12 / 12 |
| `12-phan-hoi-diem-danh` | Chủ kèo ghi vắng; người bị ghi vắng phản hồi (trống lý do thì báo lỗi), báo "Kèo không diễn ra"; chủ kèo chỉ thấy nhãn "Có phản hồi", không thấy nội dung và người báo; người tham gia khác không thấy gì (US-28) | 390 + 1366 px | 10 / 10 |
| `13-bao-cao-keo` | Chưa chọn lý do thì báo lỗi; chọn lý do, ghi chú, gửi; đủ 3 người báo thì kèo tạm ẩn, nút tham gia bị khóa; chủ kèo thấy kèo tạm ẩn nhưng không thấy ai báo, không có nút báo kèo của mình (US-25, BR-20) | 390 + 1366 px | 9 / 9 |
| `14-danh-gia-trinh-do` | Sau giờ kết thúc, người cùng kèo chấm trình độ nhau (đúng / cao hơn / thấp hơn); chưa chọn thì chưa lưu được; mở lại vẫn giữ và sửa được; người được chấm không thấy ai chấm gì; chủ kèo cũng chấm được (US-21) | 390 + 1366 px | 8 / 8 |
| `15-trang-quan-tri` | 3 người báo cáo → kèo tạm ẩn; email quản trị ở trang đăng nhập chung → giao diện quản trị riêng (không có tính năng người chơi), mở trang người chơi tự về `/quan-tri`; khôi phục kèo (chưa ghi lý do thì báo lỗi); tìm và khóa chủ kèo (phiên cũ hết hiệu lực, đăng nhập báo bị khóa), mở khóa; nhật ký đủ thao tác, người làm, lý do; xem H1–H3, tải zip; token người chơi gọi API quản trị bị từ chối; đăng xuất | 1366 + 390 px | 16 / 16 |
| **Tổng** | | | **260 / 260** |

Mỗi luồng còn kiểm tra: không có lỗi JavaScript / console, không tràn ngang ở 390 px (các luồng giao diện mới).

**Kiểm tra một lần, không nằm trong bộ chạy** (cần bản build production):
- Tab mở từ trước lần cập nhật máy chủ, thư viện PDF trả 404 → trang tự tải lại, bấm lại thì tạo được PDF (29/11/2026, bug B-13).
- PDF khi ảnh bị bỏ trống lúc chụp (giả lập lỗi Safari) → vẫn có mã QR đúng vị trí (29/11/2026, bug B-12).

### 4.3 Kiểm tra tay

Lần gần nhất: 29/11/2026 cho `v0.9.0`, 10 / 10 bước K1 – K10 đạt trên điện thoại Android và máy tính ([RELEASE.md](RELEASE.md) mục 3.4). Bổ sung cho `v1.0.0`: K11 – K13 đạt 03/12/2026 trên production ([RELEASE.md](RELEASE.md) mục 5.3).

## 5. Ma trận truy vết

| User story | Test tự động (backend / frontend) | Luồng E2E | Kiểm tra tay |
|---|---|---|---|
| US-06, US-07, US-08 Tìm kèo, lọc | `post/post.test.js`, `utils/vnTime.test.js`, `postFilter.test.ts` | 01, 10 | K1 |
| US-09 Chi tiết kèo | `post/post.test.js`, `PostCard.test.tsx` | 01 | K2 |
| US-11 Đăng kèo | `post/post.rules.test.js`, `post/post.test.js`, `postForm.test.ts` | 01, 09 | K2 |
| US-14, US-35 Chia sẻ, tin tổng kết | `share.test.ts` | 07 | K2, K5 |
| US-15, US-16, US-17 Tham gia, rời, hủy | `post/post.rules.test.js`, `post/post.test.js` | 01 | K3 |
| US-18 Lịch sử | `user/my-posts.test.js`, `myPosts.test.ts` | 01, 09 | K4 |
| US-24 Chống đăng kèo hàng loạt (BR-19) | `post/post-limits.test.js` | 11 | — |
| US-25 Báo cáo kèo giả, tự tạm ẩn (BR-20) | `post/post-report.test.js`, `post/post.model.test.js`, `research/compute.test.js`, `ReportPostCard.test.tsx` | 13 | — |
| US-26 Quản trị viên xử lý (trang quản trị, lệnh máy chủ) | `admin/admin.test.js`, `admin/admin-account.test.js`, `admin/admin-web.test.js`, `research/compute.test.js`, `AfterGameCard.test.tsx`, `AdminApp.test.tsx`, `AdminReportsPage.test.tsx`, `AdminUsersPage.test.tsx` | 15 | Chạy thử lệnh trên máy chủ |
| US-31 Rời kèo sát giờ | `post/late-leave.test.js` | 11 | — |
| US-36 Chi tiêu theo tháng | `user/spending.test.js` | 11 | — |
| US-29 Độ tin cậy | `user/reliability.test.js`, `post/post.test.js`, `ReliabilityCard.test.tsx` | — | — |
| US-30 Hạn chế người hay bùng kèo (BR-21) | `user/join-restriction.test.js`, `ReliabilityCard.test.tsx` | — | — |
| US-21 Đánh giá trình độ sau buổi chơi | `post/level-rating.test.js`, `LevelRatingCard.test.tsx`, `ReliabilityCard.test.tsx` | 14 | — |
| US-22 Xuất số liệu | `post/events.test.js`, `research/compute.test.js`, `research/export.test.js`, `admin/admin-dashboard.test.js`, `AdminResearchPage.test.tsx`, `adminResearch.test.ts` | 15 | Chạy trên máy chủ 29/11 |
| US-28 Điểm danh, phản hồi, báo kèo không diễn ra | `post/payment.test.js`, `post/events.test.js`, `post/attendance-report.test.js`, `research/compute.test.js`, `AfterGameCard.test.tsx` | 12 | K5 |
| US-32, US-33 Thu tiền QR, chi phí theo khoản | `post/payment.test.js`, `post/costs.rules.test.js`, `utils/vietqr.test.js`, `costs.test.ts`, `PaymentCard.test.tsx` | 03 | K5 |
| US-34 Cài lên màn hình chính | — | — | K9 |
| US-37 Kho cầu | `shuttle/shuttle.test.js` | 05 | K6 |
| US-38 Ảnh bill, hóa đơn | `post/bills.test.js`, `images.test.js`, `images.test.ts`, `pdf.test.ts` | 05, 08 | K6 |
| US-39 Tổng quan, Cài đặt | `user/tab-bar.test.js`, `features.test.ts`, `nav.test.ts` | 06 | K8 |
| US-40 Nhắn tin | `chat/chat.test.js` | 07 | K7 |
| US-41 Ảnh chuyển khoản | `post/proofs.test.js` | 08 | K5 |
| US-42 Quên mật khẩu | `auth/reset-password.test.js` | 08 | K10 |
| US-43 Số điện thoại, số liên hệ của kèo | `user/phone.test.js`, `post/contact-phone.test.js` | 02, 08, 09 | K2, K11 |
| Ảnh đại diện, ảnh bìa (WBS 4.9) | `images.test.js`, `user/user.test.js` | 04 | — |

## 6. Bug log

Chỉ ghi lỗi của **ứng dụng hoặc cách triển khai**. Mức: **Cao** = chặn chức năng chính hoặc lộ thông tin; **TB** = chức năng chạy sai trong một số trường hợp; **Thấp** = giao diện, hiệu năng.

| Mã | Ngày phát hiện | Mô tả | Mức | Nguyên nhân | Cách sửa | Commit / PR | Trạng thái |
|---|---|---|:-:|---|---|---|---|
| B-01 | 17/11 | Giao diện web chưa vừa các cỡ màn hình | Thấp | Không ghi lại trong commit | Làm lại thanh điều hướng, bố cục và khu tài khoản | `d71fc15` | Đã sửa |
| B-02 | 23/11 | Production trả 500 sau khi deploy | Cao | Nginx (`www-data`) không đọc được thư mục web khi terminal đặt umask chặt | `deploy.sh` cấp quyền đọc cho thư mục web; thêm mục xử lý sự cố | `184e682` | Đã sửa |
| B-03 | 24/11 | `deploy.sh` bỏ sót lệnh khi tự cập nhật chính nó | TB | Bash đọc file từng phần, file bị thay giữa chừng | Bọc toàn bộ trong hàm `main`, kiểm tra cả trang web | `a9953f0`, PR #18 | Đã sửa |
| B-04 | 25/11 | Lưu chi phí / kho cầu trả 500 | Cao | Mongoose 9 từ chối cập nhật dạng pipeline nếu không bật `updatePipeline` | Bật `updatePipeline: true` ở các lệnh cập nhật dạng pipeline | `b679732`, PR #27 (sửa trước khi merge) | Đã sửa |
| B-05 | 27/11 | Bấm "Tải PDF" trên điện thoại (mở như app) không có phản hồi | Cao | `window.print` không chạy trong PWA, Zalo, Facebook | Tạo PDF ngay trong trình duyệt (html-to-image + jsPDF), mở bảng chia sẻ file | `1caca06`, PR #35 | Đã sửa |
| B-06 | 27/11 | Tạo PDF báo lỗi đọc CSS Google Fonts | Thấp | html-to-image nhúng font khác tên miền | `skipFonts: true`, dùng font hệ thống | `1caca06`, PR #35 | Đã sửa |
| B-07 | 27/11 | Thư viện gửi email và PDF bản cũ có lỗ hổng đã công bố | Cao | nodemailer 7, jspdf 3 | Dùng nodemailer 10, jspdf 4 (không dùng `npm audit fix --force`) | `1caca06`, PR #35 | Đã sửa |
| B-08 | 27/11 | Chip "Chọn ngày" không mở lịch trên máy tính | TB | Máy tính chỉ mở lịch khi bấm đúng biểu tượng nhỏ của ô ngày | Gọi `showPicker()` khi bấm vào chip | `704ecb4`, PR #37 | Đã sửa |
| B-09 | 27/11 | Bấm link đặt lại mật khẩu trong thư không phản hồi | Cao | Chưa xác định rõ (người dùng bấm link trong thư nhưng trang đặt lại không mở) | Bỏ link, đổi sang mã OTP 4 số nhập ngay trên trang (10 phút, sai 5 lần hủy mã) | `704ecb4`, PR #37 | Đã sửa |
| B-10 | 27/11 | Log máy chủ in lộ mã OTP khi chưa cấu hình SMTP | Cao | Tiêu đề thư chứa mã, log in nguyên tiêu đề | Che mã (`****`) và email (`m***@…`) trong log | `704ecb4`, PR #37 | Đã sửa |
| B-11 | 28/11 | Báo trang web lỗi 500 trên production | — | Không tái hiện được: mọi trang và API kiểm tra lại đều trả 200; chưa có log Nginx / PM2 lúc xảy ra | Theo dõi tiếp; nếu gặp lại thì lấy `pm2 logs` và `/var/log/nginx/error.log` | — | Không tái hiện |
| B-12 | 29/11 | PDF hóa đơn thiếu mã QR (Safari) | TB | Safari bỏ trống ảnh `<img>` khi html-to-image vẽ trang qua SVG | Chờ ảnh giải mã xong, vẽ lại từng ảnh lên bản chụp đúng vị trí | `cf4aa20`, PR #47 | Đã sửa |
| B-13 | 29/11 | Tab mở từ trước lần deploy không tạo được PDF | TB | Thư viện PDF tải sau theo tên file của bản cũ, deploy xóa file cũ → 404 | `deploy.sh` giữ file bản trước 7 ngày; trang tự tải lại khi thiếu file | `36cdbe0`, PR #49 | Đã sửa |
| B-14 | 29/11 | Điện thoại: tên trong chat riêng bị cắt; thẻ kèo ở Lịch sử bị bóp hẹp | Thấp | Số điện thoại đặt trên thanh tiêu đề; dòng gọi nhanh nằm cạnh thẻ | Dải "Gọi nhanh" riêng; dòng gọi nằm dưới thẻ | `61d4376`, PR #46 (sửa trước khi merge) | Đã sửa |
| B-15 | 29/11 | Ô tìm tên sân mất chữ khi gõ nhanh; bảng lọc trên điện thoại bị trong suốt | TB | Ô lấy giá trị thẳng từ URL (cập nhật chậm hơn phím gõ); hiệu ứng mờ dần bị kẹt | Ô giữ giá trị riêng, URL theo sau; bỏ hiệu ứng mờ, giữ trượt | `27b1296`, PR #48 (sửa trước khi merge) | Đã sửa |
| B-16 | 03/12 | Gói JS chính 152,9 KB gzip, vượt ngưỡng 150 KB (QUALITY Q3) | Thấp | Tính năng 4.12 – 4.17 làm gói tăng dần | Tách 6 trang ít dùng (Cài đặt, Đổi / Quên mật khẩu, Tin nhắn, Kho cầu, Hóa đơn) thành phần tải sau → 102,4 KB | PR #51 | Đã sửa |

**Không còn lỗi mức Cao chưa sửa.** B-11 chưa tái hiện được nên không xác định được mức.

**Lỗi của kịch bản kiểm thử (không tính vào bug log), sửa khi đưa E2E vào repo 03/12:** các luồng viết cho giao diện cũ (trang "Tài khoản", hàng chip lọc, ô lọc khu vực cũ); khi máy có cấu hình Gmail thật, luồng quên mật khẩu gửi thư thật tới địa chỉ `@example.com` (đã chặn: bộ chạy tắt SMTP); bấm nút gửi khi nút nằm dưới thanh tiện ích cố định ở đáy (đã cuộn nút ra giữa màn hình trước khi bấm); thao tác khi trang tải sau chưa hiện xong (đã chờ phần tử xuất hiện).

## 7. Giới hạn của kiểm thử

- E2E chạy trên máy phát triển, **chưa chạy trong CI** (cần MongoDB replica set và Chrome trong CI).
- Trình duyệt tự động chỉ có **Chrome**; cỡ điện thoại là giả lập 390 px. Safari / iPhone chưa thử trên máy thật (lỗi B-12 kiểm chứng bằng giả lập).
- **Chưa đo tải**: `GET /api/posts` mới đo với 5 kèo (7,7 ms), chưa đo với ≥ 100 kèo (QUALITY Q3).
- **Chưa có usability test** với người dùng (WBS 5.5) và chưa có số liệu thử nghiệm thực tế (WBS 6.2).
- Kiểm tra tay trên thiết bị thật do sinh viên tự làm, một người, một máy Android.
