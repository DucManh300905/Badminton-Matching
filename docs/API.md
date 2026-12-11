# Đặc tả API — Badminton Matching

> Cập nhật: 12/12/2026. Địa chỉ gốc khi chạy trên máy: `http://localhost:8080/api`.
> Tài liệu liên quan: [project.md](project.md) (quy tắc BR-xx) · [database.md](database.md)
> Sơ đồ API (6 trang: kiến trúc, danh sách endpoint, luồng ghép kèo, luồng chi phí và thu tiền, luồng báo cáo và quản trị, phụ thuộc giữa các module): [diagrams/api.drawio](diagrams/api.drawio), mở bằng https://app.diagrams.net hoặc extension Draw.io Integration trong VS Code. Mỗi trang có ảnh PNG trong [diagrams/](diagrams) (Hình 1 – 6); sửa file `.drawio` thì xuất lại ảnh của trang đó.

![Hình 1. Kiến trúc phân lớp của Badminton Matching: trình duyệt, Cloudflare, Nginx, Express, module nghiệp vụ, MongoDB, lệnh trên máy chủ, thư mục ảnh, Gmail SMTP](diagrams/API.drawio.png)

*Hình 1. Kiến trúc phân lớp. Request đi từ trái sang phải: trình duyệt / PWA → Cloudflare → Nginx → Express (chuỗi middleware) → module nghiệp vụ → MongoDB; module ghi ảnh vào thư mục ảnh (Nginx đọc thẳng) và gửi thư qua Gmail SMTP. Trang quản trị (`/quan-tri`, WBS 4.20) gọi nhóm `/api/admin` bằng token quản trị; lệnh quản trị và xuất số liệu nghiên cứu vẫn chạy được trên máy chủ, đọc ghi thẳng MongoDB. Danh sách 64 endpoint REST + 1 WebSocket ở trang 2, ba sơ đồ tuần tự ở trang 3, 4 và 5 của file draw.io.*

## 1. Quy ước chung

### 1.1 Định dạng phản hồi

Thành công:
```json
{ "success": true, "message": "Đăng kèo thành công", "data": { } }
```
`message` có thể không có. `data` là đối tượng hoặc mảng tùy endpoint.

Lỗi:
```json
{
  "success": false,
  "message": "Giờ kết thúc phải sau giờ bắt đầu",
  "code": "VALIDATION_ERROR",
  "errors": [{ "field": "endsAt", "msg": "Giờ kết thúc phải sau giờ bắt đầu" }]
}
```
- `code`: mã lỗi máy đọc được (mục 4). **Frontend hiển thị theo `code`, không theo `message`.**
- `errors`: chỉ có khi lỗi gắn với từng trường. Trường lồng nhau ghi dạng `slots.male`.

### 1.2 Mã HTTP

| Mã | Khi nào |
|---|---|
| 200 | Thành công |
| 201 | Tạo mới thành công (đăng ký, đăng kèo) |
| 400 | Dữ liệu không hợp lệ (kể cả file không phải ảnh) |
| 401 | Chưa đăng nhập, token sai / hết hạn, sai email hoặc mật khẩu |
| 403 | Đã đăng nhập nhưng không có quyền (vd không phải chủ kèo) |
| 404 | Không tìm thấy (kể cả id sai định dạng) |
| 409 | Xung đột trạng thái (kèo đủ người, đã tham gia, email trùng…) |
| 413 | Body JSON lớn hơn 100 KB, hoặc ảnh lớn hơn 5 MB |
| 429 | Thử quá nhiều lần |
| 500 | Lỗi máy chủ (không trả chi tiết ra ngoài) |

### 1.3 Xác thực

- Đăng ký / đăng nhập trả `token` (JWT, hạn **7 ngày**).
- Gửi kèm mọi request cần đăng nhập: `Authorization: Bearer <token>`.
- Mỗi request, server đọc lại người dùng trong CSDL. Token mất hiệu lực ngay khi tài khoản bị xóa hoặc người dùng **đổi mật khẩu**.
- Không có refresh token; hết hạn thì đăng nhập lại.
- **Tài khoản quản trị** (WBS 4.20) nằm riêng ở bảng `admins`, đăng nhập ở cùng `POST /auth/login`. Token quản trị có `aud: "admin"`, hạn **8 giờ**, chỉ dùng được cho nhóm `/admin/*`; token người chơi gọi `/admin/*` nhận `403 NOT_ADMIN`, token quản trị gọi API người chơi nhận `401 TOKEN_EXPIRED`. Một email chỉ thuộc một loại tài khoản.

### 1.4 Giới hạn và bảo mật

| Hạng mục | Giá trị |
|---|---|
| Kích thước body | JSON ≤ 100 KB · ảnh ≤ 5 MB |
| Đăng nhập sai | ≤ 10 lần / 15 phút / IP (chỉ đếm lần sai) |
| Đăng ký | ≤ 10 tài khoản / giờ / IP |
| Đổi mật khẩu sai | ≤ 5 lần / 15 phút / IP |
| CORS | Chỉ cho phép địa chỉ trong biến `CLIENT_URL` |
| Header bảo mật | helmet (nosniff, chống nhúng iframe…); không có `X-Powered-By` |

Phản hồi của các endpoint có giới hạn kèm header chuẩn `RateLimit` (vd `"10-in-15min"; r=9; t=900`).

### 1.5 Dạng dữ liệu dùng chung

**User**
```json
{ "id": "665f…", "email": "minh@example.com", "displayName": "Minh", "gender": "male", "level": "TB",
  "avatarUrl": "/uploads/avatars/3f9c…e1.webp",
  "bankAccount": { "bankBin": "970436", "accountNumber": "0123456789", "accountName": "NGUYEN VAN MINH" } }
```
- `bankAccount` (tài khoản nhận tiền) chỉ có khi người dùng đã nhập; chỉ trả cho chính chủ.
- `tabBar` (WBS 4.12): 3 tiện ích của thanh dưới trên điện thoại, theo thứ tự, ví dụ `["search", "shuttles", "mine"]`; không có trường này = mặc định (`search`, `mine`, `shuttles`). Chỉ trả cho chính chủ.
- `phone` (WBS 4.15): số di động `0xxxxxxxxx`, không bắt buộc. Người khác chỉ thấy khi **cùng kèo** (`author.phone`, `participants[].phone` trong PostDetail). Từ WBS 4.16, `author.phone` là **số liên hệ của kèo** (số riêng của kèo nếu chủ kèo đã đặt, kèo cũ thì là số trong hồ sơ).
- Đăng ký và `PUT /users/me` nhận thêm `phone` (không bắt buộc): bỏ khoảng trắng / dấu chấm / gạch, `+84` → `0`, phải là số di động Việt Nam 10 chữ số; `""` = xóa số.
- `avatarUrl`: đường dẫn ảnh đại diện **cùng tên miền với web** (`null` = chưa có ảnh, giao diện dùng chữ cái đầu của tên). Mọi chỗ trả thông tin người khác (`author`, `participants[]`) cũng có `avatarUrl`.

**PostSummary** (danh sách kèo)
```json
{
  "id": "665f…",
  "courtName": "Sân Cầu Giấy",
  "district": "Cầu Giấy",
  "address": null,
  "startsAt": "2026-11-14T12:00:00.000Z",
  "endsAt": "2026-11-14T14:00:00.000Z",
  "levelMin": "TB_MINUS",
  "levelMax": "TB_PLUS",
  "pricePerPerson": 50000,
  "slots": { "male": 2, "female": 1, "any": 0 },
  "remaining": { "male": 2, "female": 0, "any": 0 },
  "participantCount": 1,
  "status": "open",
  "hidden": false,
  "hiddenBy": null,
  "note": null,
  "coverUrl": "/uploads/covers/8a1d…07.webp",
  "author": { "id": "665f…", "displayName": "Minh", "avatarUrl": null }
}
```
- Thời gian là chuỗi ISO 8601, giờ UTC.
- `slots`: số chỗ **cần thêm** theo loại; `remaining`: số chỗ còn trống.
- `status`: `open` (còn chỗ) · `full` (đủ người) · `closed` (chủ kèo đã hủy).
- `hidden`: `true` khi kèo đang **ẩn**; kèo ẩn không có trong `GET /posts`, vẫn mở được bằng đường dẫn nhưng không tham gia được. `hiddenBy`: `reports` (tự tạm ẩn vì có từ 3 người khác nhau báo cáo, BR-20, US-25) · `admin` (quản trị viên ẩn vì vi phạm, US-26) · `null` (đang hiện).
- `coverUrl`: ảnh bìa của kèo (`null` = chưa có, giao diện dùng dải màu xanh mặc định).

**PostDetail** = PostSummary + danh sách người tham gia:
```json
"participants": [
  { "id": "665f…", "displayName": "Lan", "gender": "female", "level": "TB_MINUS", "slot": "female", "joinedAt": "2026-11-13T08:00:00.000Z", "paid": false, "attended": null, "amountDue": 80000, "paymentStatus": "unpaid" }
]
```
- `paid`, `attended` (điểm danh: `true` / `false` / `null` = chưa điểm danh), `amountDue` (số tiền người đó phải trả; `null` = chủ kèo chưa nhập khoản chi nào), `paymentStatus`, `costs` và `payment` (bên dưới) **chỉ có khi người xem là chủ kèo hoặc người đã tham gia** (gửi kèm token); khách và người ngoài kèo không thấy (BR-15).
- `pricePerPerson` là **chi phí dự kiến** chủ kèo nhập khi đăng, để tham khảo; số tiền thật tính theo các khoản chi.

**PostCosts** (`costs` trong PostDetail, WBS 4.8.2):
```json
"costs": {
  "updatedAt": "2026-11-25T15:00:00.000Z",
  "total": 620000,
  "guests": [{ "id": "6b05…", "name": "Tuấn" }],
  "expenses": [
    { "kind": "court", "label": null, "amount": 320000, "everyone": true, "sharedBy": [],
      "sharers": ["host", "u:665f…", "u:6660…", "g:6b05…"], "share": 80000 },
    { "kind": "food", "label": null, "amount": 300000, "everyone": false, "sharedBy": ["host", "u:665f…", "g:6b05…"],
      "sharers": ["host", "u:665f…", "g:6b05…"], "share": 100000 }
  ],
  "members": [
    { "ref": "host", "type": "host", "name": "Minh", "due": 180000 },
    { "ref": "u:665f…", "type": "user", "userId": "665f…", "name": "Lan", "due": 180000, "status": "unpaid", "diff": 0, "attended": null },
    { "ref": "u:6660…", "type": "user", "userId": "6660…", "name": "Hùng", "due": 80000, "status": "paid", "diff": 0, "attended": true },
    { "ref": "g:6b05…", "type": "guest", "name": "Tuấn", "due": 180000 }
  ]
}
```
- **Mã người** (`ref`): `host` (chủ kèo), `u:<userId>` (người tham gia qua app), `g:<id>` (bạn của chủ kèo **không dùng app**, chủ kèo thêm bằng tên).
- `kind`: `court` (tiền sân), `shuttle` (tiền cầu), `water` (tiền nước), `food` (tiền ăn), `other` (khác, có `label`).
- `everyone: true` ("Chọn tất cả") luôn tính theo danh sách người **hiện tại**, nên tự gồm người vào sau; người đã rời kèo tự bị loại khỏi phần chia.
- `due` của mỗi người = tổng (`amount` ÷ số người cùng chịu) của các khoản có người đó, làm tròn **lên** 1.000đ (BR-17). `null` khi chưa có khoản chi nào.
- `status` (người tham gia): `none` (không phải trả) · `unpaid` · `paid` · `owe` (còn thiếu `diff`) · `overpaid` (trả dư `diff`), BR-18.

**PostPayment** (`payment` trong PostDetail, WBS 4.8.1):
```json
"payment": {
  "hasCosts": true,
  "estimate": 50000,
  "bank": { "bin": "970436", "shortName": "Vietcombank" },
  "accountNumber": "0123456789",
  "accountName": "NGUYEN VAN MINH",
  "summary": { "paidCount": 1, "participantCount": 2, "collected": 80000, "expected": 260000 },
  "amount": 180000,
  "status": "owe",
  "toPay": 10000,
  "diff": 10000,
  "paid": true,
  "paidAmount": 170000,
  "available": true,
  "content": "BM 70FB8C LAN",
  "qr": "00020101021238540010A000000727…6304ABCD"
}
```
- `hasCosts: false` (chủ kèo chưa nhập khoản chi nào) → **chưa có mã QR**; `estimate` là chi phí dự kiến để tham khảo.
- `summary` chỉ tính **người tham gia qua app** phải trả > 0; `collected` = tổng `paidAmount` của người đã được đánh dấu.
- Chỉ có với **chủ kèo**: `canEditCosts` (kèo chưa hủy), `canMarkAttendance` (kèo chưa hủy và đã tới giờ bắt đầu).
- Chỉ có với **người tham gia**: `amount` (phần của mình), `status`, `toPay` (số còn phải chuyển), `diff`, `paid`, `paidAmount` (số tiền lúc được đánh dấu đã trả), `attended`, `available`, `content`, `qr`.
- Sau buổi chơi (US-28), chỉ có với **người tham gia**: `dispute` (phản hồi của mình khi bị ghi vắng: `{ note, at, resolution }` hoặc `null`; `resolution` = `accepted` / `rejected` khi quản trị viên đã xử lý, `null` khi đang chờ), `notHappenedAt` (lúc mình báo kèo không diễn ra hoặc `null`), `canReportNotHappened` (kèo chưa hủy, đã tới giờ bắt đầu, mình chưa báo). Với **chủ kèo**, mỗi người trong `participants` có thêm `disputed` (`true` khi người đó đang bị ghi vắng và đã phản hồi); chủ kèo không thấy nội dung phản hồi và không thấy ai báo kèo không diễn ra.
- `available`: còn tiền phải chuyển, kèo chưa hủy, chủ kèo đã nhập tài khoản. `qr` là chuỗi theo chuẩn **VietQR** (NAPAS / EMVCo) cho đúng số `toPay`; ứng dụng ngân hàng quét sẽ điền sẵn ngân hàng, số tài khoản, số tiền, nội dung.
- `content`: `BM <6 ký tự cuối mã kèo> <tên người chơi không dấu>`, tối đa 25 ký tự.
- Hệ thống **không giữ tiền và không tự biết ai đã chuyển**: chủ kèo đối chiếu tài khoản rồi đánh dấu bằng `PATCH …/payment`.

**Danh mục**

| Trường | Giá trị |
|---|---|
| `gender` | `male`, `female` |
| `level` (thấp → cao) | `YEU` (yếu / mới chơi), `TB_YEU`, `TB_MINUS` (TB-), `TB`, `TB_PLUS` (TB+ / TB khá), `KHA`, `GIOI` |
| `slot` | `male`, `female`, `any` (nam hoặc nữ) |
| `district` | Ba Đình, Hoàn Kiếm, Tây Hồ, Long Biên, Cầu Giấy, Đống Đa, Hai Bà Trưng, Hoàng Mai, Thanh Xuân, Nam Từ Liêm, Bắc Từ Liêm, Hà Đông, Khác |

## 2. Danh sách endpoint

![Hình 2. Danh sách endpoint theo nhóm: xác thực, người dùng, kèo, kho cầu, nhắn tin, quản trị, hệ thống; mỗi endpoint ghi quyền truy cập](diagrams/api-2-endpoint.png)

*Hình 2. 64 endpoint REST và 1 WebSocket theo nhóm, màu chữ bên phải là quyền: công khai, tùy chọn, đăng nhập, người trong kèo, chủ kèo, quản trị.*

| Phương thức | Đường dẫn | Đăng nhập | Mô tả |
|---|---|:-:|---|
| GET | `/health` | | Kiểm tra server đang chạy |
| POST | `/auth/register` | | Đăng ký (đăng nhập luôn) |
| POST | `/auth/login` | | Đăng nhập |
| PUT | `/auth/change-password` | Có | Đổi mật khẩu, trả token mới |
| POST | `/auth/forgot-password` | | Gửi mã 4 số qua email |
| POST | `/auth/reset-password` | | Đặt mật khẩu mới bằng email + mã 4 số |
| GET | `/users/me` | Có | Thông tin của mình |
| PUT | `/users/me` | Có | Sửa tên, giới tính, trình độ, số điện thoại |
| GET | `/users/me/posts` | Có | Kèo mình đã đăng và đã tham gia |
| GET | `/users/me/spending` | Có | Chi tiêu theo tháng (6 tháng gần nhất) |
| GET | `/users/me/reliability` | Có | Độ tin cậy của mình (US-29) |
| PUT | `/users/me/bank-account` | Có | Lưu / sửa tài khoản nhận tiền |
| DELETE | `/users/me/bank-account` | Có | Xóa tài khoản nhận tiền |
| PUT | `/users/me/avatar` | Có | Tải ảnh đại diện (multipart) |
| DELETE | `/users/me/avatar` | Có | Xóa ảnh đại diện |
| PUT | `/users/me/tab-bar` | Có | Chọn 3 tiện ích cho thanh dưới (điện thoại) |
| GET | `/posts` | | Danh sách kèo sắp diễn ra, có lọc |
| GET | `/posts/:id` | Tùy chọn | Chi tiết kèo; có token thì người trong kèo thấy thêm phần thanh toán |
| POST | `/posts` | Có | Đăng kèo |
| PATCH | `/posts/:id/contact-phone` | Có | Đổi / xóa số liên hệ của kèo (chỉ chủ kèo) |
| POST | `/posts/:id/join` | Có | Tham gia kèo |
| DELETE | `/posts/:id/join` | Có | Rời kèo |
| POST | `/posts/:id/cancel` | Có | Hủy kèo (chỉ chủ kèo) |
| PATCH | `/posts/:id/participants/:userId/payment` | Có | Đánh dấu đã / chưa trả tiền (chỉ chủ kèo) |
| PUT | `/posts/:id/costs` | Có | Lưu các khoản chi + bạn không dùng app (chỉ chủ kèo) |
| PUT | `/posts/:id/attendance` | Có | Điểm danh, từ giờ bắt đầu (chỉ chủ kèo) |
| POST | `/posts/:id/attendance/dispute` | Có | Người bị ghi vắng phản hồi là ghi sai (US-28) |
| POST | `/posts/:id/not-happened` | Có | Người tham gia báo kèo không diễn ra (US-28) |
| POST | `/posts/:id/report` | Có | Báo cáo kèo có dấu hiệu giả (US-25) |
| PUT | `/posts/:id/ratings` | Có | Đánh giá trình độ người cùng kèo sau buổi chơi (US-21) |
| PUT | `/posts/:id/cover` | Có | Tải ảnh bìa (multipart, chỉ chủ kèo) |
| DELETE | `/posts/:id/cover` | Có | Xóa ảnh bìa (chỉ chủ kèo) |
| POST | `/posts/:id/bills` | Có | Thêm ảnh bill (multipart, chỉ chủ kèo, tối đa 7) |
| POST | `/posts/:id/proofs` | Có | Người chơi gửi ảnh chuyển khoản (multipart, tối đa 3) |
| DELETE | `/posts/:id/proofs/:file` | Có | Người chơi xóa ảnh chuyển khoản của mình |
| DELETE | `/posts/:id/bills/:file` | Có | Xóa ảnh bill (chỉ chủ kèo) |
| GET | `/shuttles` | Có | Kho cầu của tôi |
| GET | `/shuttles/stats` | Có | Số quả đã dùng theo tuần / tháng |
| POST | `/shuttles` | Có | Thêm loại cầu + lần nhập đầu |
| POST | `/shuttles/:id/restock` | Có | Nhập thêm cầu |
| PATCH | `/shuttles/:id` | Có | Đổi tên / kiểm kê số quả |
| DELETE | `/shuttles/:id` | Có | Xóa loại cầu |
| GET | `/chats` | Có | Các cuộc trò chuyện của tôi |
| GET | `/chats/unread` | Có | Số tin chưa xem |
| GET | `/chats/direct/:userId` | Có | Khóa nhắn riêng với một người đã cùng chơi |
| GET | `/chats/:key` | Có | Mở cuộc trò chuyện (tin nhắn, thành viên) |
| POST | `/chats/:key/messages` | Có | Gửi tin |
| POST | `/chats/:key/read` | Có | Đánh dấu đã đọc |
| POST / DELETE | `/chats/blocks/:userId` | Có | Chặn / bỏ chặn nhắn riêng |
| WebSocket | `/ws` | Có | Nhận tin mới tức thì (xem mục 3.5) |
| GET | `/admin/me` | QT | Thông tin tài khoản quản trị đang đăng nhập |
| GET | `/admin/overview` | QT | Số người dùng, kèo, báo cáo đang chờ |
| GET | `/admin/research` | QT | Số liệu H1–H3 theo khoảng ngày (US-22) |
| GET | `/admin/research/download` | QT | Tải gói số liệu nghiên cứu (.zip) |
| GET | `/admin/reports` | QT | Báo cáo theo từng kèo (US-26) |
| POST | `/admin/reports/:id/accept` | QT | Chấp nhận phản hồi điểm danh |
| POST | `/admin/reports/:id/reject` | QT | Bác bỏ phản hồi điểm danh |
| POST | `/admin/posts/:id/restore` | QT | Khôi phục kèo đang bị ẩn |
| POST | `/admin/posts/:id/hide` | QT | Ẩn hẳn kèo vi phạm |
| GET | `/admin/users` | QT | Danh sách tài khoản người chơi, tìm / lọc |
| GET | `/admin/users/:id` | QT | Một tài khoản và lịch sử đăng kèo |
| POST | `/admin/users/:id/lock` | QT | Khóa tài khoản |
| POST | `/admin/users/:id/unlock` | QT | Mở khóa tài khoản |
| GET | `/admin/actions` | QT | Nhật ký thao tác quản trị |

Cột "Đăng nhập": **Có** = token người chơi · **QT** = token quản trị (mục 1.3, 3.6).

Ảnh tải lên được phục vụ tĩnh tại `/uploads/avatars/<file>`, `/uploads/covers/<file>`, `/uploads/bills/<file>` và `/uploads/proofs/<file>` (không qua `/api`; máy chủ chạy thật do Nginx phục vụ).

### 2.1 Sơ đồ tuần tự

![Hình 3. Luồng ghép kèo: chủ kèo đăng kèo, người chơi tìm và tham gia; transaction giữ chỗ, hai người cùng lấy chỗ cuối](diagrams/api-3-ghep-keo.png)

*Hình 3. Ghép kèo: đăng → tìm → tham gia. Tham gia chạy trong transaction; hai người cùng lấy chỗ cuối thì transaction sau bị xung đột, chạy lại và nhận `409 NO_SLOT`.*

![Hình 4. Luồng chia chi phí và thu tiền bằng mã QR: lưu khoản chi, xem phần của mình và chuỗi VietQR, gửi ảnh chuyển khoản, chủ kèo đánh dấu đã trả](diagrams/api-4-chi-phi-thu-tien.png)

*Hình 4. Chi phí và thu tiền: chủ kèo lưu khoản chi → người chơi thấy phần của mình kèm mã VietQR → gửi ảnh chuyển khoản (chủ kèo nhận email) → chủ kèo đánh dấu đã trả. Hệ thống không giữ tiền.*

![Hình 5. Luồng báo cáo kèo và xử lý của quản trị viên: báo cáo, tự ẩn khi đủ 3 người, quản trị viên xem và khóa tài khoản trong một transaction](diagrams/api-5-bao-cao-quan-tri.png)

*Hình 5. Báo cáo và quản trị: đủ 3 người báo cáo thì kèo tự ẩn (BR-20); quản trị viên xem báo cáo trên trang `/quan-tri` (hoặc bằng lệnh), xử lý kèm lý do, mọi thao tác ghi vào `adminactions`.*

### 2.2 Phụ thuộc giữa các module

![Hình 6. Phụ thuộc giữa các module backend: post ở giữa gọi rating, reliability, report, chat, shuttle; user, auth, admin, research và các mũi tên gọi service](diagrams/api-6-phu-thuoc-module.png)

*Hình 6. Phụ thuộc giữa các module (theo các `require` trong `backend/src/modules`, v1.4.0). Mũi tên xanh: module gọi service hoặc hàm của module kia; `post` là trung tâm, gọi 5 module khác. Dòng "đọc model" trong mỗi khối: module đó truy vấn thẳng collection của module khác trong cùng CSDL, không qua service. Đây là đánh đổi của modular monolith: transaction gọn trong một CSDL; muốn tách một module thành dịch vụ riêng thì phải thay các chỗ đọc model đó bằng lời gọi service hoặc API.*

## 3. Chi tiết endpoint

### 3.1 Xác thực

#### `POST /auth/register`
| Trường | Bắt buộc | Ràng buộc |
|---|:-:|---|
| `email` | Có | Email hợp lệ, ≤ 254 ký tự; tự bỏ khoảng trắng và chuyển chữ thường |
| `password` | Có | 8 ký tự – 72 byte; không thuộc danh sách mật khẩu phổ biến |
| `displayName` | Có | 2 – 50 ký tự |
| `gender` | Có | `male` / `female` |
| `level` | Có | Một giá trị trong danh mục trình độ |

- `201` → `data: { token, user }`
- `400 VALIDATION_ERROR` · `409 DUPLICATE` (email đã đăng ký, kể cả email của tài khoản quản trị; `errors: [{ field: "email" }]`) · `429 RATE_LIMITED`

#### `POST /auth/login`
Body: `{ email, password }`
- `200` → người chơi: `data: { role: "user", token, user }` · tài khoản quản trị (WBS 4.20): `data: { role: "admin", token, admin: { id, email, displayName } }`. Frontend đọc `role` để mở trang quản trị `/quan-tri` hay phần người chơi.
- `401 INVALID_CREDENTIALS`: dùng **chung** cho sai email và sai mật khẩu, cho cả hai loại tài khoản, thời gian phản hồi như nhau, nên không dò được email nào đã đăng ký hay email nào là quản trị.
- `403 ACCOUNT_LOCKED`: tài khoản bị quản trị viên khóa (US-26); chỉ báo khi đã đúng mật khẩu. Token cấp trước lúc khóa trả `401 TOKEN_EXPIRED` ở mọi API.
- `400 VALIDATION_ERROR` · `429 RATE_LIMITED`

#### `PUT /auth/change-password`
Body: `{ currentPassword, newPassword }` (`newPassword` theo cùng chính sách như khi đăng ký)
- `200` → `data: { token }`: **mọi token cũ hết hiệu lực ngay**; client phải lưu token mới.
- `400 INVALID_PASSWORD` (sai mật khẩu hiện tại) · `400 VALIDATION_ERROR` · `401` · `429 RATE_LIMITED`

#### `POST /auth/forgot-password`
Body: `{ "email": "…" }`. Luôn `200` với **cùng một câu**, dù email có tồn tại hay không (không lộ email đã đăng ký). Có tài khoản thì gửi thư chứa **mã OTP 4 số** (ngẫu nhiên an toàn), hiệu lực **10 phút**, dùng **một lần**; yêu cầu mã mới thì mã cũ hết hiệu lực. CSDL chỉ lưu mã băm HMAC-SHA256 gắn với tài khoản. Cùng email: tối đa 1 thư / phút. Tối đa 5 yêu cầu / giờ / IP → `429`. (27/11/2026: đổi từ link sang mã 4 số.)

#### `POST /auth/reset-password`
Body: `{ "email": "…", "code": "1234", "password": "…" }` (mã đúng 4 chữ số; mật khẩu theo chính sách như đăng ký).
- `200` → mật khẩu mới có hiệu lực, **mọi token cũ hết hiệu lực** (tăng `tokenVersion`), mã bị xóa.
- **Sai mã 5 lần thì mã bị hủy** (kể cả nhập đúng sau đó), phải yêu cầu mã mới. Số lần sai đếm ngay trong lệnh ghi CSDL.
- `400 INVALID_RESET_CODE` (email không có, chưa yêu cầu mã, mã sai, hết hạn, đã dùng, đã sai quá 5 lần — cùng một lỗi) · `400 VALIDATION_ERROR` · `429` (quá 10 lần / 15 phút / IP)

### 3.2 Người dùng

#### `GET /users/me`
`200` → `data: User`

#### `PUT /users/me`
Body (đều không bắt buộc): `{ displayName?, gender?, level? }`. Các trường khác (`email`, `password`…) bị bỏ qua.
- `200` → `data: User` · `400 VALIDATION_ERROR`

#### `GET /users/me/posts`
`200` → `data: { authored: PostSummary[], joined: PostSummary[] }`
- Mỗi danh sách tối đa 50 kèo, mới nhất trước, **gồm cả kèo đã qua và đã hủy**.
- `joined[]` của kèo chưa kết thúc, chưa hủy có thêm `hostPhone` (WBS 4.16): số liên hệ của chủ kèo, `null` nếu chủ kèo không để số.

#### `GET /users/me/spending`
`200` → `data: { months: [{ month: "2026-12", total, posts, estimated }], total }` (6 tháng, cũ → mới, theo giờ VN; US-36)
- Tính kèo **đã diễn ra, chưa hủy** mà mình đăng hoặc tham gia. Kèo có khoản chi: phần của mình theo từng khoản (chủ kèo: phần của chính mình). Kèo chưa có khoản chi: giá dự kiến mỗi người, đếm vào `estimated`.

#### `GET /users/me/reliability`
`200` → `data: { marked, played, absent, lateLeaves, rate, minMarked, restrictedUntil }` (US-29; `restrictedUntil`: đang bị hạn chế tham gia kèo mới tới lúc này, `null` = không, US-30), cùng `levelRating` (`{ verdict, count, total }` hoặc `null`), `levelRatingCount`, `minRatings` (US-21)
- `marked` = số kèo được điểm danh (có mặt + vắng), `played` = số kèo có mặt, `lateLeaves` = số lần rời trong vòng 2 giờ trước giờ chơi (US-31).
- `rate` = (có mặt + 0,5 × rời sát giờ) / (có mặt + vắng + rời sát giờ), làm tròn %; `null` khi `marked` < `minMarked` (3).
- Không tính kèo đã hủy; lần vắng đang có phản hồi chờ quản trị viên xử lý chưa tính (bị bác bỏ mới tính).

#### `PUT /users/me/bank-account`
| Trường | Bắt buộc | Ràng buộc |
|---|:-:|---|
| `bankBin` | Có | Mã BIN 6 số, thuộc danh sách ngân hàng (`backend/src/utils/banks.js`, theo danh sách của Ngân hàng Nhà nước) |
| `accountNumber` | Có | 6 – 19 chữ số; khoảng trắng, dấu chấm, gạch ngang được tự bỏ |
| `accountName` | Có | 2 – 50 chữ cái; server tự đổi sang **in hoa không dấu** (`Nguyễn Văn Minh` → `NGUYEN VAN MINH`) |

- `200` → `data: User` (có `bankAccount` đã chuẩn hóa) · `400 VALIDATION_ERROR` · `401`

#### `DELETE /users/me/bank-account`
- `200` → `data: User` (không còn `bankAccount`) · `401`

#### `PUT /users/me/avatar`
Gửi `multipart/form-data`, một file ở trường **`image`**.
- Nhận **JPEG, PNG, WebP**, tối đa **5 MB**. Định dạng được kiểm tra theo **nội dung file**, không tin phần mở rộng hay `Content-Type`.
- Server xoay ảnh theo EXIF, cắt vuông **256×256** (ưu tiên vùng nổi bật), đổi sang **WebP** chất lượng 80 và **bỏ toàn bộ metadata (EXIF, GPS)**. Tên file ngẫu nhiên 32 ký tự hex; ảnh cũ bị xóa.
- `200` → `data: User` (có `avatarUrl` mới) · `400 INVALID_IMAGE` (không có file, không phải ảnh, GIF…) · `413 FILE_TOO_LARGE` · `401`

#### `PUT /users/me/tab-bar`
Body: `{ "items": ["search", "shuttles", "mine"] }` hoặc `{ "items": null }` (về mặc định).
- Đúng **3** mã **khác nhau** trong: `search` (Tìm kèo), `mine` (Lịch sử), `shuttles` (Kho cầu). "Hôm nay" đã thành bộ lọc của Tìm kèo (27/11/2026); tài khoản còn lưu `today` được tự đưa về mặc định khi máy chủ khởi động. "Đăng kèo" và "Tổng quan" luôn cố định trên thanh nên không chọn được.
- `200` → `data: User` (có / không có `tabBar`) · `400 VALIDATION_ERROR` · `401`

#### `DELETE /users/me/avatar`
- `200` → `data: User` (`avatarUrl: null`), xóa file ảnh · `401`

### 3.3 Kèo

#### `GET /posts`
| Tham số | Ví dụ | Ý nghĩa |
|---|---|---|
| `district` | `Cầu Giấy` | Khu vực |
| `date` | `2026-11-14` | Ngày theo **lịch Việt Nam** (UTC+7) |
| `level` | `TB` | Trình độ người xem: chỉ lấy kèo có `levelMin ≤ level ≤ levelMax` (BR-09) |

- Chỉ kèo **chưa bắt đầu**, **chưa hủy** và **không bị tạm ẩn** (BR-20); sắp theo giờ bắt đầu tăng dần; tối đa 100 kèo.
- `200` → `data: PostSummary[]` · `400 VALIDATION_ERROR` (tham số sai)

#### `GET /posts/:id`
- Không bắt buộc đăng nhập. Gửi kèm token thì: chủ kèo và người đã tham gia nhận thêm `participants[].paid` và `payment`; token hỏng hoặc hết hạn thì coi như khách (không báo 401).
- `200` → `data: PostDetail` · `404 NOT_FOUND`

- Người trong kèo thấy thêm `participants[].levelRating`: `{ verdict, count, total }` (ý kiến nhiều nhất của người cùng chơi về trình độ, US-21) hoặc `null` khi chưa đủ 3 lượt ở trình độ hiện tại; và `rating: { canRate, targets: [{ id, displayName, avatarUrl, level, isHost }], mine: { <userId>: verdict } }` (`mine` chỉ là lượt chính mình đã chấm).
- Người trong kèo thấy thêm `participants[].reliability`: `{ played, rate }` (US-29, cách tính như `GET /users/me/reliability`) hoặc `null` khi người đó chưa đủ 3 kèo được điểm danh; khách và người ngoài kèo không có trường này.
- Chủ kèo có thêm `lateLeaves: [{ userId, displayName, slot, at }]`: người đã rời trong vòng 2 giờ trước giờ chơi (US-31).
- Người đã đăng nhập, **không phải chủ kèo**, có thêm `myReport`: báo cáo kèo của chính mình `{ reason, note, at }` hoặc `null` (US-25). Chủ kèo và khách không có trường này; không ai thấy báo cáo của người khác.
#### `POST /posts`
| Trường | Bắt buộc | Ràng buộc |
|---|:-:|---|
| `courtName` | Có | 1 – 100 ký tự |
| `district` | Có | Một khu vực trong danh mục |
| `address` | | ≤ 200 ký tự |
| `startsAt`, `endsAt` | Có | ISO 8601; BR-01, BR-02 |
| `levelMin`, `levelMax` | Có | Danh mục trình độ; BR-03 |
| `pricePerPerson` | Có | Số nguyên 0 – 1.000.000; BR-04. Là **chi phí dự kiến** mỗi người (để tham khảo) |
| `slots.male`, `slots.female`, `slots.any` | | Số nguyên 0 – 20, mặc định 0; tổng 1 – 20 (BR-05) |
| `note` | | ≤ 1000 ký tự |
| `contactPhone` | | Số liên hệ của kèo (WBS 4.16), chuẩn hóa như `phone`; `""` = không để số; không gửi = dùng số trong hồ sơ |
| `savePhone` | | `true`: lưu `contactPhone` vào hồ sơ, **chỉ khi hồ sơ chưa có số** |

- `201` → `data: PostDetail` (`status: "open"`, `participants: []`)
- `400 VALIDATION_ERROR` · `401`
- `409` (BR-19, US-24): `DUPLICATE_POST` (đã có kèo cùng sân, giờ bắt đầu cách dưới 1 giờ, chưa hủy; tên sân không phân biệt hoa thường / dấu cách; `message` có giờ của kèo trùng) · `POST_LIMIT` (đã có 3 kèo chưa diễn ra, chưa hủy) · `DAILY_POST_LIMIT` (đã đăng 5 kèo hôm nay theo giờ VN, tính cả kèo đã hủy)
- Chủ kèo, trạng thái, người tham gia luôn do server đặt; client gửi lên sẽ bị bỏ qua.

#### `PATCH /posts/:id/contact-phone`
Body: `{ "contactPhone": "0912345678" }` hoặc `{ "contactPhone": "" }` (xóa số).
- Chủ kèo đổi số liên hệ của kèo (WBS 4.16); chỉ đổi số của kèo này, không đổi hồ sơ.
- `200` → `data: PostDetail` (`author.phone` là số mới) · `400 VALIDATION_ERROR` · `403 NOT_AUTHOR` · `409 POST_NOT_OPEN` (kèo đã hủy) · `401` · `404 NOT_FOUND`

#### `POST /posts/:id/join`
- `200` → `data: PostDetail` (đã thêm mình)
- `409`: `POST_NOT_OPEN` · `POST_STARTED` · `IS_AUTHOR` · `ALREADY_JOINED` · `LEVEL_MISMATCH` · `NO_SLOT` (BR-06…BR-10) · `POST_HIDDEN` (BR-20)
- `409 JOIN_RESTRICTED` (BR-21, US-30): đã vắng 2 lần trong 30 ngày; `message` ghi giờ mở lại, ví dụ "… Mở lại lúc 19:00 ngày 15/12/2026."
- `409 SYSTEM_BUSY`: xung đột ghi kéo dài bất thường; thử lại được
- `401` · `404 NOT_FOUND`

#### `DELETE /posts/:id/join`
- `200` → `data: PostDetail` (kèo `full` sẽ mở lại `open`, BR-12)
- Rời trong vòng **2 giờ trước giờ bắt đầu** (US-31): nhật ký ghi `meta.late: true`, nhóm chat của kèo có tin tự động (`kind: "system"`) báo chủ kèo và người còn lại.
- `409`: `NOT_JOINED` · `POST_STARTED` · `POST_NOT_OPEN` (kèo đã hủy)
- `401` · `404 NOT_FOUND`

#### `POST /posts/:id/cancel`
- `200` → `data: PostDetail` (`status: "closed"`)
- `403 NOT_AUTHOR` · `409 POST_STARTED` · `409 POST_NOT_OPEN` (đã hủy trước đó) · `401` · `404 NOT_FOUND`

#### `PATCH /posts/:id/participants/:userId/payment`
Body: `{ "paid": true }` hoặc `{ "paid": false }` (đúng kiểu boolean).
- Chủ kèo đánh dấu người tham gia `userId` đã / chưa chuyển tiền (BR-14). Làm được cả sau giờ chơi, trừ khi kèo đã hủy. Khi đánh dấu đã trả, server lưu số tiền phải trả lúc đó (`paidAmount`) để sau này tính "còn thiếu" / "trả dư" (BR-18).
- `200` → `data: PostDetail` (đã cập nhật `paid`, `payment.summary`)
- `403 NOT_AUTHOR` · `409 NOT_JOINED` (người đó không tham gia kèo) · `409 POST_NOT_OPEN` (kèo đã hủy) · `400 VALIDATION_ERROR` · `401` · `404 NOT_FOUND`

#### `PUT /posts/:id/costs`
Lưu **toàn bộ** chi phí của kèo trong một lần (thay danh sách cũ):
```json
{
  "guests": [{ "key": "6b05…", "name": "Tuấn" }, { "key": "moi-1", "name": "Hòa" }],
  "expenses": [
    { "kind": "court", "amount": 320000, "everyone": true },
    { "kind": "food", "amount": 300000, "everyone": false, "sharedBy": ["host", "u:665f…", "g:moi-1"] },
    { "kind": "other", "label": "Gửi xe", "amount": 20000, "everyone": true }
  ]
}
```
| Trường | Ràng buộc |
|---|---|
| `guests[].key` | Id cũ (giữ nguyên) hoặc khóa tạm do client đặt cho người mới thêm; khoản chi tham chiếu bằng `g:<key>`, server cấp id thật và đổi lại tham chiếu |
| `guests[].name` | 1 – 30 ký tự; tối đa 20 người |
| `expenses[].kind` | `court`, `shuttle`, `water`, `food`, `other` (khoản `other` bắt buộc có `label` ≤ 40 ký tự) |
| `expenses[].amount` | Số nguyên 0 – 10.000.000; tối đa 30 khoản |
| `expenses[].everyone` | `true` = "Chọn tất cả" (gồm cả người vào sau) |
| `expenses[].sharedBy` | Khi `everyone: false`: ít nhất 1 mã người, đều phải có trong kèo |
| `expenses[].quantity` | Chỉ khoản `shuttle` (WBS 4.10): số quả 1 – 500. Có trường này thì **server tự tính** `amount` = số quả × `unitPrice`, làm tròn lên 1.000đ (bỏ qua `amount` client gửi) |
| `expenses[].unitPrice` | Bắt buộc khi có `quantity`: giá mỗi quả 0 – 1.000.000đ |
| `expenses[].shuttleId` | Không bắt buộc: loại cầu trong kho **của chủ kèo**. Có thì kho bị **trừ / hoàn** theo chênh lệch số quả so với lần lưu trước (kho không đủ thì dừng ở 0, vẫn lưu); mã của người khác bị bỏ qua (coi như nhập giá tay) |

Ví dụ khoản cầu theo số quả: `{ "kind": "shuttle", "quantity": 6, "unitPrice": 23333, "shuttleId": "6650…", "everyone": true }` → `amount: 140000`. Trong `costs.expenses[]` trả về có thêm `quantity`, `unitPrice`, `shuttleId`, `shuttleName` (tên chép lúc lưu, vẫn còn khi loại cầu bị xóa khỏi kho); khoản thường các trường này là `null`.

- Chỉ chủ kèo, **bất cứ lúc nào** (trước, trong, sau buổi chơi), trừ kèo đã hủy (BR-16).
- `200` → `data: PostDetail` (có `costs`, `payment` theo số tiền mới)
- `403 NOT_AUTHOR` · `409 POST_NOT_OPEN` (kèo đã hủy) · `400 VALIDATION_ERROR` (trường `expenses[i]` hoặc `guests`) · `401` · `404 NOT_FOUND`

#### `PUT /posts/:id/attendance`
Body: `{ "attendance": [{ "userId": "665f…", "attended": false }] }` (chỉ những người cần đổi; mỗi người một lần).
- Chỉ chủ kèo, từ **giờ bắt đầu** trở đi, kèo chưa hủy. Điểm danh là số liệu bùng kèo; **không** tự đổi phần chia tiền (muốn người vắng không chịu khoản nào thì bỏ họ khỏi khoản đó).
- `200` → `data: PostDetail` · `403 NOT_AUTHOR` · `409 NOT_STARTED` · `409 POST_NOT_OPEN` · `400 VALIDATION_ERROR` · `401` · `404 NOT_FOUND`

#### `POST /posts/:id/attendance/dispute`
Body: `{ "note": "Tôi có đến, chỉ muộn 15 phút" }` (bắt buộc, tối đa 300 ký tự).
- Chỉ người tham gia đang bị chủ kèo ghi vắng (`attended: false`); mỗi kèo **một lần**. Phản hồi lưu ở `reports` (chờ quản trị viên xem, US-26), nhật ký ghi sự kiện `attendance_dispute` (không có nội dung).
- `201` → `data: PostDetail` (có `payment.dispute`) · `403 NOT_PARTICIPANT` · `409 NOT_ABSENT` · `409 ALREADY_REPORTED` · `400 VALIDATION_ERROR` · `401` · `404 NOT_FOUND`

#### `POST /posts/:id/not-happened`
Body: `{ "note": "Sân đóng cửa" }` (không bắt buộc, tối đa 300 ký tự).
- Chỉ người tham gia (không phải chủ kèo), kèo chưa hủy, từ **giờ bắt đầu** trở đi; mỗi kèo **một lần**. Tính như một báo cáo kèo giả (US-25); chủ kèo không biết ai đã báo.
- `201` → `data: PostDetail` (có `payment.notHappenedAt`) · `403 NOT_PARTICIPANT` · `409 NOT_STARTED` · `409 POST_NOT_OPEN` · `409 ALREADY_REPORTED` · `400 VALIDATION_ERROR` · `401` · `404 NOT_FOUND`

#### `PUT /posts/:id/ratings`
Body: `{ "ratings": [{ "userId": "665f…", "verdict": "higher" }] }`. `verdict`: `right` (đúng trình độ) · `higher` (chơi tốt hơn mức đăng ký) · `lower` (chưa tới mức đăng ký); tối đa 30 người mỗi lần.
- Người chấm: chủ kèo hoặc người tham gia **không bị ghi vắng**, sau **giờ kết thúc**, kèo chưa hủy. Người được chấm: chủ kèo và người tham gia không bị ghi vắng, trừ chính mình. Gửi lại thì sửa lượt cũ (mỗi người chấm mỗi người một lần trong một kèo).
- Lượt chấm lưu kèm trình độ người được chấm lúc đó; người đó đổi trình độ thì các lượt cũ không tính vào kết quả.
- `200` → `data: PostDetail` (có `rating.mine`) · `403 NOT_PARTICIPANT` · `403 ABSENT` (mình bị ghi vắng) · `409 NOT_ENDED` · `409 POST_NOT_OPEN` · `400 VALIDATION_ERROR` (tự chấm, người ngoài / vắng, trùng người, `verdict` sai) · `401` · `404 NOT_FOUND`

#### `POST /posts/:id/report`
Body: `{ "reason": "scam", "note": "Nhắn riêng đòi chuyển cọc trước" }`. `reason`: `fake` (kèo giả) · `wrong_info` (sai thông tin) · `spam` (quảng cáo) · `scam` (lừa đảo, thu tiền trước); `note` không bắt buộc, tối đa 300 ký tự.
- Ai đã đăng nhập cũng báo được (cả khi đã tham gia hay kèo đã hủy), trừ chủ kèo; mỗi kèo **một lần**. Báo cáo lưu ở `reports` chờ quản trị viên (US-26); nhật ký ghi sự kiện `post_report` với mã lý do (không có ghi chú).
- **BR-20:** khi số người **khác nhau** có báo cáo `post_report` hoặc `not_happened` đang chờ xử lý đạt **3**, kèo tạm ẩn (`hidden: true`, nhật ký `hidden`); một người báo cả hai loại chỉ tính một.
- `201` → `data: PostDetail` (có `myReport`) · `403 IS_AUTHOR` · `409 ALREADY_REPORTED` · `400 VALIDATION_ERROR` (thiếu / sai `reason`, ghi chú quá dài) · `401` · `404 NOT_FOUND`
- `POST /posts/:id/join` vào kèo đang ẩn → `409 POST_HIDDEN`.
- Quản trị viên xử lý báo cáo bằng lệnh máy chủ `npm run admin` (US-26, [DEPLOY.md](DEPLOY.md) mục 10), không có API.

#### `PUT /posts/:id/cover`
Gửi `multipart/form-data`, một file ở trường **`image`**; ràng buộc và cách xử lý giống ảnh đại diện, nhưng cắt theo khung **1200×630**.
- Chỉ chủ kèo, kèo chưa hủy (đăng xong mới tải ảnh: giao diện tạo kèo rồi gửi ảnh ngay sau đó).
- `200` → `data: PostDetail` (có `coverUrl` mới) · `403 NOT_AUTHOR` · `409 POST_NOT_OPEN` (kèo đã hủy) · `400 INVALID_IMAGE` · `413 FILE_TOO_LARGE` · `401` · `404 NOT_FOUND`

#### `DELETE /posts/:id/cover`
- `200` → `data: PostDetail` (`coverUrl: null`) · `403 NOT_AUTHOR` · `409 POST_NOT_OPEN` · `401` · `404 NOT_FOUND`

#### `POST /posts/:id/bills`
Gửi `multipart/form-data`, một file ở trường **`image`** (JPEG / PNG / WebP, ≤ 5 MB). Ảnh giữ nguyên tỉ lệ, cạnh dài tối đa 1600 px (không phóng to ảnh nhỏ), đổi WebP, xóa EXIF / GPS.
- Chỉ chủ kèo, kèo chưa hủy; tối đa **7 ảnh** mỗi kèo (kiểm tra ngay trong lệnh ghi).
- `PostDetail.bills` = `[{ "file": "<32 hex>.webp", "url": "/uploads/bills/<file>" }]`, **chỉ trả cho người trong kèo** (như `costs`).
- `200` → `data: PostDetail` · `409 BILL_LIMIT` · `403 NOT_AUTHOR` · `409 POST_NOT_OPEN` · `400 INVALID_IMAGE` · `413 FILE_TOO_LARGE` · `401` · `404 NOT_FOUND`

#### `POST /posts/:id/proofs`
Người chơi (đang tham gia kèo, kèo chưa hủy) gửi ảnh chụp màn hình chuyển khoản: `multipart/form-data`, trường `image`, xử lý như ảnh bill. Tối đa **3 ảnh** mỗi người.
- Không tự đánh dấu đã trả. Chủ kèo nhận **email** "<tên> đã gửi ảnh chuyển khoản" kèm link kèo.
- Trong PostDetail: chủ kèo thấy `participants[].proofs` (`[{ file, url }]`) và `pendingProof` (đã gửi ảnh, chưa "Đã trả") của mọi người; người chơi chỉ thấy của mình (`payment.myProofs`).
- `200` → `data: PostDetail` · `403 NOT_JOINED` · `409 PROOF_LIMIT` · `409 POST_NOT_OPEN` · `400 INVALID_IMAGE` · `413 FILE_TOO_LARGE` · `401` · `404`

#### `DELETE /posts/:id/proofs/:file`
Người gửi xóa ảnh của mình. `200` · `404` (không phải ảnh của mình)

`payment.qrOpen` (WBS 4.14): mã VietQR **không ghi số tiền** (người quét tự nhập), có khi chủ kèo đã nhập số tài khoản và kèo chưa hủy; in lên hóa đơn của chủ kèo / người đã trả đủ.

#### `DELETE /posts/:id/bills/:file`
- `200` → `data: PostDetail` (đã bỏ ảnh, xóa file) · `404 NOT_FOUND` (tên không có trong kèo) · `403 NOT_AUTHOR` · `409 POST_NOT_OPEN` · `401`

### 3.4 Kho cầu (WBS 4.10)

**Shuttle**
```json
{ "id": "6650…", "name": "Thành Công 77", "quantity": 18, "unitPrice": 23333, "fullLevel": 24, "updatedAt": "2026-11-25T08:00:00.000Z" }
```
- `quantity`: số quả còn (không âm); `unitPrice`: giá mỗi quả (đồng, bình quân); `fullLevel`: số quả ngay sau lần nhập gần nhất (100% của thanh mức cầu).
- Chỉ chủ kho xem / sửa; loại cầu của người khác trả `404 NOT_FOUND`.

#### `GET /shuttles`
`200` → `data: Shuttle[]` (cũ → mới)

#### `GET /shuttles/stats`
`200` → `data: { thisWeek, thisMonth, weeks: [{ start: "YYYY-MM-DD", quantity }] × 8, months: [{ month: "YYYY-MM", quantity }] × 6 }`
- Cộng số quả của khoản `shuttle` có `quantity` trong các kèo **mình làm chủ**, **đã bắt đầu**, **chưa hủy**, theo ngày diễn ra (lịch Việt Nam, tuần bắt đầu thứ Hai). Khoản cầu nhập thẳng số tiền không có số quả nên không được tính.

#### `POST /shuttles`
Body: `{ "name": "Thành Công 77", "quantity": 24, "totalPrice": 560000 }`
| Trường | Ràng buộc |
|---|---|
| `name` | 1 – 40 ký tự (bỏ khoảng trắng hai đầu) |
| `quantity` | Số nguyên 1 – 1.000 (giao diện có nút 12 / 24 / 36) |
| `totalPrice` | Tổng tiền đã trả, số nguyên 0 – 100.000.000 |
- Giá mỗi quả = `round(totalPrice / quantity)` (560.000 / 24 = 23.333đ). Tối đa 20 loại cầu mỗi người.
- `201` → `data: Shuttle` · `400 VALIDATION_ERROR` · `409 SHUTTLE_LIMIT` · `401`

#### `POST /shuttles/:id/restock`
Body: `{ "quantity": 12, "totalPrice": 300000 }` (ràng buộc như trên).
- Số quả cộng thêm (tối đa 10.000); giá mới = `round((giá cũ × số còn + totalPrice) / tổng số quả)`; kho đang hết thì lấy giá của lần nhập này. `fullLevel` = số quả mới.
- `200` → `data: Shuttle` · `400` · `404` · `401`

#### `PATCH /shuttles/:id`
Body (đều không bắt buộc): `{ name?, quantity? }` — kiểm kê lại số quả thực tế (0 – 10.000); giá giữ nguyên.
- `200` → `data: Shuttle` · `400` · `404` · `401`

#### `DELETE /shuttles/:id`
- `200` · `404` · `401`. Khoản cầu đã lưu trong kèo giữ nguyên tên và giá.

### 3.5 Nhắn tin (WBS 4.13)

**Khóa cuộc trò chuyện:** `p-<postId>` (nhóm của kèo) · `d-<userIdA>-<userIdB>` (nhắn riêng, hai id xếp tăng dần). Sai dạng → `404`.

**Quyền** (tính lại ở mỗi request):
- Nhóm: chủ kèo hoặc người **đang** tham gia (người đã rời mất quyền). Người khác → `403 NOT_CONNECTED`.
- Nhắn riêng: hai người cùng ở trong ít nhất một kèo (một người là chủ kèo, hoặc cả hai cùng tham gia). Người thứ ba mở → `404`.
- Gửi được tới **2 giờ sau giờ kết thúc** (nhắn riêng: của kèo chung kết thúc muộn nhất); sau đó chỉ xem lại → `409 CHAT_CLOSED`. Bị chặn (một trong hai bên) → `409 CHAT_CLOSED` với lý do tương ứng.

**ChatMessage:** `{ "id": "…", "kind": "user", "text": "Mình đến muộn 10 phút", "at": "2026-11-25T12:00:00.000Z", "sender": { "id", "displayName", "avatarUrl" } }` `kind: "system"`: tin tự động (rời kèo sát giờ), `sender` là người liên quan.

#### `GET /chats`
`200` → `data: ChatSummary[]`: `{ key, kind: "post" | "direct", title, subtitle, postId?, startsAt?, coverUrl?, other?, canSend?, lastMessage: { text, at, mine } | null, unread }` (`unread` = số tin chưa xem của cuộc đó).
- Gồm nhóm của mọi kèo tôi đang ở trong (kèo đã quá hạn mà chưa ai nhắn thì không hiện) và các cuộc nhắn riêng đã có tin. Cuộc có tin trước (mới nhất ở trên), nhóm chưa có tin sau (kèo gần nhất ở trên).

#### `GET /chats/unread`
`200` → `data: { count, conversations }`: `count` = tổng số tin của người khác mới hơn lần đọc cuối (giao diện hiện số này, quá 99 ghi "99+"), `conversations` = số cuộc trò chuyện có tin chưa xem. Gửi tin cũng tính là đã đọc tới lúc gửi.

#### `GET /chats/direct/:userId`
`200` → `data: { key }` · `403 NOT_CONNECTED` (chưa từng cùng kèo) · `404` (chính mình / id sai)

#### `GET /chats/:key?before=<ISO>`
`200` → `data: { conversation: { key, kind, title, subtitle, postId?, other?, blockedByMe?, canSend, openUntil, reason }, members?: [{ id, displayName, avatarUrl, isHost }], messages: ChatMessage[], hasMore }`
- `messages`: tối đa 50 tin, cũ → mới; `before` để tải các tin cũ hơn.
- Chat riêng: `other.phone` (WBS 4.16) là số của người kia khi hai người còn chung một kèo chưa hủy, chưa quá 2 giờ sau giờ kết thúc, và không ai chặn ai (người kia là chủ kèo của kèo đó thì là số liên hệ của kèo); còn lại `null`.

#### `POST /chats/:key/messages`
Body: `{ "text": "…" }` (1 – 1.000 ký tự sau khi bỏ khoảng trắng hai đầu).
- `201` → `data: ChatMessage`; tin được đẩy ngay tới các thành viên đang kết nối WebSocket.
- `400 VALIDATION_ERROR` · `403 NOT_CONNECTED` · `409 CHAT_CLOSED` · `429 RATE_LIMITED` (quá 20 tin / phút) · `401` · `404`

#### `POST /chats/:key/read`
`200` — đánh dấu đã đọc tới bây giờ.

#### `POST /chats/blocks/:userId` · `DELETE /chats/blocks/:userId`
`200` — chặn / bỏ chặn nhắn riêng với người đó (không ảnh hưởng nhóm của kèo).

#### WebSocket `/api/ws`
- Mở `wss://<tên miền>/api/ws` (máy chủ chỉ nhận từ đúng địa chỉ web `CLIENT_URL`), rồi gửi tin đầu tiên `{ "type": "auth", "token": "<JWT>" }` trong 5 giây. Thành công → `{ "type": "ready" }`; token sai → đóng mã `4003`.
- Sau đó server đẩy `{ "type": "message", "key", "message": ChatMessage }` khi có tin mới trong cuộc trò chuyện của mình. Gửi tin vẫn dùng REST.
- Server ping 30 giây một lần; gói tin tối đa 4 KB.

### 3.6 Quản trị (WBS 4.20)

Mọi endpoint cần `Authorization: Bearer <token quản trị>` (lấy từ `POST /auth/login` với email quản trị). Tài khoản quản trị tạo bằng `ADMIN_EMAIL` / `ADMIN_PASSWORD` trong `.env` hoặc lệnh `npm run admin -- create-admin` (DEPLOY.md mục 10). Thao tác ghi cần `reason` (1–300 ký tự) và ghi một dòng vào nhật ký `adminactions` với `by` = email quản trị, `actor` = mã tài khoản quản trị. Lỗi nghiệp vụ trả `ADMIN_ACTION_FAILED` kèm câu tiếng Việt ở `message` để trang quản trị hiện nguyên văn.

#### `GET /admin/me`
- `200` → `data: { id, email, displayName }`. Trang quản trị gọi khi mở lại để kiểm tra phiên.

#### `GET /admin/overview`
- `200` → `data: { users: { total, test, newThisWeek, locked }, posts: { upcoming, playedThisWeek, createdThisWeek, hidden }, reports: { openPosts }, generatedAt }`. `test` = tài khoản demo / thử (đuôi `@example.com`, `@test.com`); "7 ngày" tính lùi từ lúc gọi.

#### `GET /admin/research?from=YYYY-MM-DD&to=YYYY-MM-DD`
- Khoảng ngày chơi theo giờ Việt Nam; thiếu `to` = hôm nay; tối đa 366 ngày.
- `200` → `data: { from, to, posts, excludedPosts, metrics: { h1, h2, h3 }, thresholds, files: [{ name, rows }], summary }`: cùng cách tính và cùng nội dung `summary.txt` với lệnh `npm run export:research` (US-22).
- `400 VALIDATION_ERROR` (ngày sai, `from` > `to`, quá 366 ngày) · `503 RESEARCH_NOT_CONFIGURED` (máy chủ chưa đặt `RESEARCH_SALT`).

#### `GET /admin/research/download?from&to`
- `200` → file `so-lieu-nghien-cuu_<from>_<to>.zip` (`Content-Type: application/zip`, `Cache-Control: no-store`) gồm 5 CSV đã ẩn danh, `summary.txt`, `README.txt`. Ghi nhật ký `export_research` (meta: `from`, `to`, `posts`).
- Lỗi như `GET /admin/research`.

#### `GET /admin/reports?all=1&limit=N`
- Mặc định chỉ báo cáo đang chờ; `all=1`: cả báo cáo đã xử lý. `limit` 1–100 kèo (mặc định 30), kèo có báo cáo mới nhất lên trước.
- `200` → `data: [{ post: { id, courtName, district, startsAt, status, hiddenBy }, host: { id, displayName, email, locked, history: { posts, cancelled, reported, hidden } }, reports: [{ id, type, reason, note, status, resolution, reporter: { displayName, email }, at }] }]`

#### `POST /admin/posts/:id/restore` · `POST /admin/posts/:id/hide`
Body: `{ reason }`
- restore: kèo đang bị ẩn hiện lại; báo cáo kèo giả đang chờ đóng với `resolution: "restored"`.
- hide: ẩn hẳn (`hiddenBy: "admin"`), không ai tham gia được; báo cáo đang chờ đóng với `resolution: "removed"`.
- `200` → `data: { resolved }` (số báo cáo đã đóng)
- `400 ADMIN_ACTION_FAILED` (thiếu lý do, mã sai) · `404 ADMIN_ACTION_FAILED` (không có kèo) · `409 ADMIN_ACTION_FAILED` ("Kèo này không bị ẩn", "Kèo này đã bị quản trị viên ẩn")

#### `POST /admin/reports/:id/accept` · `POST /admin/reports/:id/reject`
Body: `{ reason }`. Chỉ với phản hồi điểm danh (US-28).
- accept: người phản hồi được ghi lại "Có đến"; reject: giữ nguyên ghi nhận vắng.
- `200` → `data: { resolution: "accepted" | "rejected" }`
- `404 ADMIN_ACTION_FAILED` (không phải phản hồi điểm danh) · `409 ADMIN_ACTION_FAILED` ("Phản hồi này đã được xử lý")

#### `GET /admin/users?q=&locked=1&page=N`
- `q`: tìm trong email và tên (không phân biệt hoa thường, tối đa 100 ký tự); `locked=1`: chỉ tài khoản đang khóa; 20 tài khoản mỗi trang, mới đăng ký trước.
- `200` → `data: { total, page, limit, items: [{ id, email, displayName, createdAt, lockedAt, test, history }] }`
- `400 VALIDATION_ERROR` (`page` sai)

#### `GET /admin/users/:id`
- `200` → như một dòng ở trên, thêm `posts`: 10 kèo gần nhất `{ id, courtName, startsAt, status, hiddenBy }`.
- `404 ADMIN_ACTION_FAILED`

#### `POST /admin/users/:id/lock` · `POST /admin/users/:id/unlock`
Body: `{ reason }`
- lock: không đăng nhập được (`403 ACCOUNT_LOCKED`), mọi token cũ hết hiệu lực; kèo chưa diễn ra, chưa hủy của người này bị ẩn hẳn. `200` → `data: { email, hiddenPosts }`
- unlock: đăng nhập lại được; kèo đã bị ẩn không tự hiện lại. `200` → `data: { email }`
- `404 ADMIN_ACTION_FAILED` · `409 ADMIN_ACTION_FAILED` ("Tài khoản này đã bị khóa" / "không bị khóa")

#### `GET /admin/actions?before=<ISO>&limit=N`
- Mới nhất trước; `limit` 1–100 (mặc định 30); `before`: chỉ lấy dòng có `at` trước mốc này (xem thêm).
- `200` → `data: [{ id, action, by, reason, post, user, report, admin, meta, at }]`: `user` / `admin` là email của tài khoản người chơi / quản trị bị tác động.
- `400 VALIDATION_ERROR` (`before` sai)

## 4. Mã lỗi

| `code` | HTTP | Ý nghĩa | Thông báo hiển thị ở frontend |
|---|---|---|---|
| `VALIDATION_ERROR` | 400 | Dữ liệu sai / JSON hỏng | Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại. |
| `INVALID_IMAGE` | 400 | Không gửi file, hoặc file không phải JPEG / PNG / WebP | Chỉ nhận ảnh JPEG, PNG hoặc WebP. |
| `INVALID_PASSWORD` | 400 | Sai mật khẩu hiện tại khi đổi mật khẩu | Mật khẩu hiện tại không đúng. |
| `UNAUTHORIZED` | 401 | Không gửi token | Vui lòng đăng nhập để tiếp tục. |
| `TOKEN_EXPIRED` | 401 | Token sai, hết hạn, hoặc đã đổi mật khẩu | Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại. |
| `INVALID_CREDENTIALS` | 401 | Sai email hoặc mật khẩu | Email hoặc mật khẩu không đúng. |
| `NOT_ADMIN` | 403 | Token người chơi gọi nhóm `/admin/*` | Chỉ quản trị viên mới dùng được chức năng này. |
| `ADMIN_ACTION_FAILED` | 400 / 404 / 409 | Thao tác quản trị không làm được (thiếu lý do, không tìm thấy, trạng thái không hợp) | (câu của server) |
| `RESEARCH_NOT_CONFIGURED` | 503 | Máy chủ chưa đặt `RESEARCH_SALT` | Máy chủ chưa đặt RESEARCH_SALT nên chưa xuất được số liệu (docs/DEPLOY.md mục 9). |
| `NOT_AUTHOR` | 403 | Không phải chủ kèo (hủy kèo, đánh dấu đã trả, sửa chi phí, điểm danh, ảnh bìa, ảnh bill) | Chỉ chủ kèo mới làm được thao tác này. |
| `NOT_FOUND` | 404 | Không tìm thấy / đường dẫn sai | Không tìm thấy dữ liệu. |
| `DUPLICATE` | 409 | Trùng dữ liệu duy nhất (email) | Email này đã được đăng ký. |
| `POST_NOT_OPEN` | 409 | Kèo đủ người hoặc đã hủy | Kèo đã đủ người hoặc đã bị hủy. |
| `POST_STARTED` | 409 | Kèo đã bắt đầu | Kèo đã bắt đầu, không thể thay đổi. |
| `IS_AUTHOR` | 409 | Chủ kèo tự tham gia | Bạn là chủ kèo này. |
| `ALREADY_JOINED` | 409 | Đã tham gia rồi | Bạn đã tham gia kèo này rồi. |
| `NOT_JOINED` | 409 | Rời kèo chưa tham gia; đánh dấu đã trả cho người không trong kèo | Bạn chưa tham gia kèo này. |
| `NOT_STARTED` | 409 | Điểm danh trước giờ bắt đầu | Chỉ điểm danh được từ giờ bắt đầu kèo. |
| `LEVEL_MISMATCH` | 409 | Trình độ ngoài khoảng của kèo | Trình độ của bạn không nằm trong khoảng kèo yêu cầu. |
| `NO_SLOT` | 409 | Hết chỗ hợp giới tính | Kèo không còn chỗ phù hợp với giới tính của bạn. |
| `SYSTEM_BUSY` | 409 | Xung đột ghi CSDL | Hệ thống đang bận, vui lòng thử lại. |
| `PAYLOAD_TOO_LARGE` | 413 | Body quá lớn | Nội dung gửi lên quá lớn. |
| `FILE_TOO_LARGE` | 413 | Ảnh lớn hơn 5 MB | Ảnh tối đa 5 MB. |
| `SHUTTLE_LIMIT` | 409 | Đã có 20 loại cầu | Tối đa 20 loại cầu. |
| `BILL_LIMIT` | 409 | Kèo đã có 7 ảnh bill | Tối đa 7 ảnh bill mỗi kèo. |
| `INVALID_RESET_CODE` | 400 | Mã đặt lại mật khẩu sai / hết hạn / đã dùng / sai quá 5 lần | Mã không đúng hoặc đã hết hạn. Kiểm tra lại, hoặc bấm "Gửi lại mã". |
| `PROOF_LIMIT` | 409 | Đã gửi đủ 3 ảnh chuyển khoản | Tối đa 3 ảnh chuyển khoản. |
| `DUPLICATE_POST` | 409 | Kèo trùng (BR-19) | (câu của server, có giờ của kèo trùng) |
| `POST_LIMIT` | 409 | Đã có 3 kèo chưa diễn ra (BR-19) | Bạn đang có 3 kèo chưa diễn ra. Hủy bớt hoặc chờ kèo diễn ra rồi đăng tiếp. |
| `DAILY_POST_LIMIT` | 409 | Đã đăng 5 kèo hôm nay (BR-19) | Mỗi ngày đăng tối đa 5 kèo. Mai bạn đăng tiếp nhé. |
| `NOT_CONNECTED` | 403 | Nhắn tin với người / nhóm chưa cùng ở trong kèo | Chỉ nhắn được cho người đã cùng chơi một kèo. |
| `CHAT_CLOSED` | 409 | Quá 2 giờ sau kèo, hoặc bị chặn | (lý do do server gửi kèm) |
| `RATE_LIMITED` | 429 | Thử quá nhiều lần | Bạn thử quá nhiều lần, vui lòng đợi ít phút rồi thử lại. |
| `INTERNAL_ERROR` | 500 | Lỗi không lường trước | Máy chủ gặp lỗi, vui lòng thử lại sau. |

Bảng ánh xạ ở frontend: `frontend/src/api/client.ts` (`CODE_MESSAGES`). Thêm mã lỗi mới thì cập nhật **cả hai nơi**.
