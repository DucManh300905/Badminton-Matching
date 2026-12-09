# Giao diện các màn hình chính

**Sinh viên thực hiện:** An Đức Mạnh – MSSV 23110310 · Đồ án cá nhân
> Cập nhật: 09/12/2026, bản `v1.4.0` (thêm trang quản trị, WBS 4.20). WBS 3.4: dùng ảnh chụp giao diện thật thay cho wireframe vẽ tay.
> Ảnh chụp tự động trên dữ liệu mẫu (tài khoản demo, tên và số tài khoản giả) bằng `cd e2e && npm run chup`; giao diện đổi thì chạy lại để có ảnh mới. Ảnh nằm ở [`docs/ui/`](ui).

## 1. Quy ước giao diện

| Hạng mục | Quy ước |
|---|---|
| Cỡ màn hình | Cùng một bộ màn hình kiểu app cho mọi cỡ, nội dung một cột rộng tối đa 680 px, nút hành động chính dính ở đáy trang chi tiết. Dưới 1024 px (điện thoại, máy tính bảng): **thanh tiện ích** cố định ở đáy. Từ 1024 px (máy tính): **thanh điều hướng bên trái** (Đăng kèo, Tìm kèo, Lịch sử, Kho cầu, Tổng quan, tài khoản ở đáy) |
| Thanh tiện ích (điện thoại) | Tìm kèo · ô tự chọn · **Đăng kèo** (giữa) · ô tự chọn · Tổng quan; 3 ô tự chọn đổi được trong Cài đặt, lưu theo tài khoản |
| Màu | Xanh lá chủ đạo; chế độ **Sáng / Tối / Theo máy**, mọi màu đi qua biến CSS nên đổi chế độ không cần sửa từng trang; khi tạo PDF luôn dùng màu sáng |
| Icon | SVG nét mảnh tự vẽ, luôn đứng cạnh chữ; không dùng emoji |
| Ngôn ngữ | Toàn bộ tiếng Việt; thông báo lỗi theo mã lỗi của API ([API.md](API.md) mục 4) |
| Quyền riêng tư | Số điện thoại, số tài khoản, chi phí, ảnh bill chỉ hiện cho người trong kèo |
| Cài như app | PWA: "Thêm vào màn hình chính" trên Android, mở không có thanh địa chỉ |

## 2. Sơ đồ điều hướng

```mermaid
flowchart LR
    Tab["Thanh tiện ích / thanh trái"] --> Tim[Tìm kèo]
    Tab --> Dang[Đăng kèo]
    Tab --> LS[Lịch sử]
    Tab --> KC[Kho cầu]
    Tab --> TQ[Tổng quan]
    Tim -->|bấm thẻ kèo| CT[Chi tiết kèo]
    Tim -->|nút Bộ lọc| BL[Bảng lọc]
    Dang -->|đăng xong| CT
    CT --> HD[Hóa đơn / PDF]
    CT --> TN[Tin nhắn nhóm / riêng]
    LS -->|Đã tham gia, Đã đăng| CT
    LS -->|Tin nhắn| TN
    TQ --> HS[Hồ sơ cá nhân]
    TK["Menu tài khoản (góc phải / đáy thanh trái)"] --> CD[Cài đặt]
    CD --> HS
    CD --> DMK[Đổi mật khẩu]
    DN[Đăng nhập] --> DK[Đăng ký]
    DN --> QMK[Quên mật khẩu]
    DN -->|email quản trị| QT["Trang quản trị /quan-tri"]
    QT --> QBC[Báo cáo]
    QT --> QND[Người dùng] --> QCT[Chi tiết người dùng]
    QT --> QNK[Nhật ký]
    QT --> QSL[Số liệu nghiên cứu]
```

Trang cần đăng nhập (Đăng kèo, Lịch sử, Kho cầu, Hóa đơn, Cài đặt…) chuyển khách sang Đăng nhập, đăng nhập xong quay lại đúng trang đang mở.

## 3. Các màn hình

### 3.1 Tìm kèo

Danh sách kèo sắp diễn ra, ai cũng xem được, nhóm theo ngày (Hôm nay, Ngày mai…). **Dải 7 ngày** ở đầu để chọn nhanh một ngày. Mỗi thẻ kèo: cột giờ (giờ bắt đầu, thời lượng), tên sân, khu vực, chủ kèo, vạch số chỗ, trình độ, giá mỗi người; ảnh bìa chỉ hiện nhỏ khi chủ kèo có tải ảnh. Ô **tìm tên sân / địa chỉ** (gõ không dấu vẫn ra) và nút **"Bộ lọc"**: bảng lọc ngày, khu vực, "hợp trình độ của tôi"; bấm "Áp dụng" mới lọc; bộ lọc đang bật hiện thành nhãn có dấu ×. Bảng lọc trượt từ đáy trên điện thoại, là hộp thoại giữa màn hình trên máy tính. User story: US-06, US-07, US-08.

<table>
<tr><th>Điện thoại</th><th>Máy tính</th></tr>
<tr><td><img src="ui/01-tim-keo-dt.webp" width="260" alt="Tìm kèo trên điện thoại"></td><td><img src="ui/01-tim-keo-mt.webp" width="560" alt="Tìm kèo trên máy tính"></td></tr>
<tr><td><img src="ui/02-bo-loc-dt.webp" width="260" alt="Bảng Bộ lọc trượt từ đáy trên điện thoại"></td><td><img src="ui/02-bo-loc-mt.webp" width="560" alt="Bảng Bộ lọc dạng hộp thoại trên máy tính"></td></tr>
</table>

### 3.2 Chi tiết kèo

Đầu trang nền tối tóm tắt kèo: ngày, giờ chơi và thời lượng, địa chỉ, chi phí dự kiến, trình độ, tình trạng. Ô **Chỗ trống** theo Nam / Nữ / Chung (số còn, chấm cho từng chỗ), thông tin chủ kèo và ghi chú, người tham gia; nút Tham gia / Rời kèo (chủ kèo: Hủy kèo) ở thanh dính đáy trang; chia sẻ kèo, gửi tin thu tiền. Ảnh bìa chỉ hiện khi có ảnh (chủ kèo thấy dải thấp kèm nút thêm ảnh). Chủ kèo và người đã tham gia có thanh mục **Thông tin / Chi phí / Thanh toán / Nhóm** (mục đang mở ghi trên đường dẫn, ví dụ `?muc=thanh-toan`, nên tải lại vẫn giữ): Chi phí gồm các khoản, bill, điểm danh; Thanh toán là mã QR của người chơi, hoặc khối "Thu tiền" của chủ kèo (đã thu / phải thu, thanh tiến độ, nút Đã trả / Chưa trả, ảnh chuyển khoản; mục có số ảnh đang chờ xác nhận); Nhóm là danh sách người chơi, số liên hệ, nhắn nhóm / nhắn riêng. Khách và người chưa tham gia thấy một trang, không có thanh mục. Người trong kèo thấy thêm số liên hệ (gọi, Zalo), nhắn tin, chi phí, thanh toán. User story: US-09, US-14 – US-17, US-43.

<table>
<tr><th>Điện thoại (người tham gia)</th><th>Máy tính (người tham gia)</th></tr>
<tr><td><img src="ui/03-chi-tiet-keo-dt.webp" width="260" alt="Chi tiết kèo trên điện thoại"></td><td><img src="ui/03-chi-tiet-keo-mt.webp" width="560" alt="Chi tiết kèo trên máy tính"></td></tr>
</table>

### 3.3 Thanh toán bằng mã QR

Mục "Thanh toán" của người tham gia: số cần chuyển hiện to ở đầu thẻ, mã VietQR (luôn nền trắng, cả chế độ tối) có sẵn số tiền và nội dung chuyển khoản (mã kèo + tên), thông tin tài khoản để đối chiếu, gửi ảnh chuyển khoản; trạng thái Chưa trả / Đã trả / Còn thiếu. User story: US-32, US-41.

<img src="ui/04-thanh-toan-qr-dt.webp" width="260" alt="Thẻ Thanh toán có mã QR trên điện thoại">

### 3.4 Đăng kèo

Ba nhóm đánh số: (1) sân, khu vực, địa chỉ, ngày, giờ bắt đầu / kết thúc; (2) số chỗ cần thêm theo Nam / Nữ / Chung với nút − / +, dải trình độ (bấm để nới / thu khoảng, kèm hai ô chọn), chi phí dự kiến; (3) không bắt buộc: số liên hệ (điền sẵn từ hồ sơ), ảnh bìa, ghi chú. Lỗi hiện ngay dưới ô sai. User story: US-11, US-43.

<table>
<tr><th>Điện thoại</th><th>Máy tính</th></tr>
<tr><td><img src="ui/05-dang-keo-dt.webp" width="260" alt="Đăng kèo trên điện thoại"></td><td><img src="ui/05-dang-keo-mt.webp" width="560" alt="Đăng kèo trên máy tính"></td></tr>
</table>

### 3.5 Chi phí theo từng khoản

Chủ kèo tích người có chơi (gồm bạn không dùng app), bấm loại khoản (Sân, Cầu, Nước, Ăn, Khác) để thêm, chọn người cùng chịu từng khoản ("Tất cả" hoặc từng người), khoản Cầu lấy từ kho theo số quả; vuốt trái để xóa khoản. Mỗi khoản hiện phần chia mỗi người. Thẻ Chi phí mở đầu bằng khối tổng chi (số khoản, số người), sau đó là từng khoản và phần mỗi người phải trả. User story: US-33, US-37.

<table>
<tr><th>Điện thoại</th><th>Máy tính</th></tr>
<tr><td><img src="ui/06-chi-phi-theo-khoan-dt.webp" width="260" alt="Sửa chi phí theo khoản trên điện thoại"></td><td><img src="ui/06-chi-phi-theo-khoan-mt.webp" width="560" alt="Sửa chi phí theo khoản trên máy tính"></td></tr>
</table>

### 3.6 Hóa đơn

Phần đầu nền tối có mã kèo, ngày xuất và tổng chi phí; thông tin kèo, từng khoản chi, mỗi người phải trả (loại người ghi dưới tên, trạng thái trả tiền là nhãn màu), mã QR chuyển khoản cho chủ kèo, ảnh bill. Nút "Tải PDF" (màu chanh) tạo file ngay trong trình duyệt; trên điện thoại mở bảng chia sẻ (lưu máy, gửi Zalo). Bản in và file PDF giữ màu phần đầu, luôn nền sáng kể cả khi đang ở chế độ tối. User story: US-38.

<table>
<tr><th>Điện thoại</th><th>Máy tính</th></tr>
<tr><td><img src="ui/07-hoa-don-dt.webp" width="260" alt="Hóa đơn trên điện thoại"></td><td><img src="ui/07-hoa-don-mt.webp" width="560" alt="Hóa đơn trên máy tính"></td></tr>
</table>

### 3.7 Kho cầu, Lịch sử, Tin nhắn

- **Kho cầu:** số quả đã dùng theo tuần / tháng (biểu đồ thu gọn khi chưa có số liệu), các loại cầu với giá mỗi quả và thanh mức cầu, nhập thêm (12 / 24 / 36 quả), kiểm kê, nút thùng rác để xóa loại cầu. Là một mục chính nên không có nút quay lại. User story: US-37.
- **Lịch sử:** thẻ "Chi tiêu theo tháng" nền tối (số tiền tháng này, cột 6 tháng, tháng này màu chanh; phần của mình theo từng khoản), kèo đã tham gia / đã đăng chia hai nhóm "Sắp diễn ra" (gần nhất trước) và "Đã diễn ra" (mới nhất trước), nút gọi nhanh chủ kèo với kèo sắp diễn ra, tab Tin nhắn có số tin chưa đọc. User story: US-18, US-36, US-43.
- **Tin nhắn:** nhóm của kèo và nhắn riêng, khung chat chiếm trọn chiều cao dưới thanh đầu, tin của mình nền tối, nút gửi màu chanh; tin đến ngay không cần tải lại, gửi được tới 2 giờ sau giờ kết thúc; có tin tự động khi ai đó rời kèo sát giờ. User story: US-31, US-40.

<table>
<tr><th>Kho cầu</th><th>Lịch sử</th><th>Tin nhắn nhóm</th></tr>
<tr><td><img src="ui/08-kho-cau-dt.webp" width="240" alt="Kho cầu"></td><td><img src="ui/09-lich-su-dt.webp" width="240" alt="Lịch sử"></td><td><img src="ui/10-tin-nhan-dt.webp" width="240" alt="Tin nhắn nhóm của kèo"></td></tr>
</table>

### 3.8 Tổng quan, Cài đặt, Hồ sơ

- **Tổng quan:** số liệu nhỏ của tài khoản (2 × 2 trên điện thoại), ô tìm tiện ích không dấu, mọi tiện ích theo nhóm (Kèo, Chi phí và cầu, Tài khoản) dạng lưới hai cột. User story: US-39.
- **Cài đặt:** Hồ sơ cá nhân, Đổi mật khẩu, giao diện Sáng / Tối / Theo máy, chọn 3 tiện ích cho thanh dưới.
- **Hồ sơ:** ảnh đại diện, tên, giới tính, trình độ, số điện thoại, tài khoản nhận tiền. User story: US-32, US-43.

<table>
<tr><th>Tổng quan</th><th>Cài đặt</th><th>Hồ sơ</th></tr>
<tr><td><img src="ui/11-tong-quan-dt.webp" width="240" alt="Tổng quan"></td><td><img src="ui/12-cai-dat-dt.webp" width="240" alt="Cài đặt"></td><td><img src="ui/13-ho-so-dt.webp" width="240" alt="Hồ sơ cá nhân"></td></tr>
</table>

### 3.9 Đăng nhập, Quên mật khẩu

Đăng nhập bằng email và mật khẩu; quên mật khẩu nhận **mã 4 số** qua email (10 phút), nhập mã và mật khẩu mới ngay trên cùng trang. Đăng nhập và Đăng ký một cột ở mọi cỡ màn hình: khối giới thiệu nền tối (lợi ích chính của ứng dụng) ở trên, biểu mẫu ở dưới, nút gửi màu chanh. Trang 404 có nút về trang chủ. User story: US-42.

<table>
<tr><th>Đăng nhập</th><th>Quên mật khẩu</th></tr>
<tr><td><img src="ui/14-dang-nhap-dt.webp" width="240" alt="Đăng nhập"></td><td><img src="ui/15-quen-mat-khau-dt.webp" width="240" alt="Quên mật khẩu"></td></tr>
</table>

### 3.10 Trang quản trị

Tài khoản quản trị tách riêng khỏi người chơi, đăng nhập ở cùng trang Đăng nhập; email quản trị được chuyển sang `/quan-tri`, không có tính năng của người chơi. Giao diện riêng: thanh điều hướng bên trái trên máy tính, dải thẻ cuộn ngang dưới đầu trang trên điện thoại. Năm mục:

- **Tổng quan**: số người dùng (tách tài khoản thử), kèo sắp diễn ra / đang bị ẩn, số kèo có báo cáo chờ xử lý; bấm số để sang trang tương ứng.
- **Báo cáo**: báo cáo gom theo kèo, kèm chủ kèo và lịch sử đăng kèo của chủ kèo. Kèo đủ 3 người báo cáo tự tạm ẩn (BR-20) và chờ ở đây: Khôi phục kèo hoặc Ẩn hẳn kèo; phản hồi điểm danh: Chấp nhận hoặc Bác bỏ.
- **Người dùng**: tìm theo email / tên, lọc đang bị khóa, 20 người mỗi trang; trang chi tiết có lịch sử đăng kèo, nút Khóa / Mở khóa.
- **Nhật ký**: mọi thao tác của quản trị viên (ai, lúc nào, lý do), xem thêm theo trang.
- **Số liệu nghiên cứu**: chọn khoảng ngày, xem H1–H3 so với ngưỡng, tải file zip đã ẩn danh.

Mọi thao tác ghi (ẩn / khôi phục kèo, khóa / mở khóa, xử lý phản hồi) bắt buộc nhập lý do và được ghi vào Nhật ký. User story: US-26, US-22.

<table>
<tr><th>Tổng quan</th><th>Báo cáo</th></tr>
<tr><td><img src="ui/16-quan-tri-tong-quan-mt.webp" width="420" alt="Tổng quan trang quản trị trên máy tính"></td><td><img src="ui/17-quan-tri-bao-cao-mt.webp" width="420" alt="Báo cáo gom theo kèo trên máy tính"></td></tr>
<tr><th>Người dùng</th><th>Số liệu nghiên cứu</th></tr>
<tr><td><img src="ui/18-quan-tri-nguoi-dung-mt.webp" width="420" alt="Danh sách người dùng trên máy tính"></td><td><img src="ui/19-quan-tri-so-lieu-mt.webp" width="420" alt="Số liệu nghiên cứu trên máy tính"></td></tr>
<tr><th>Báo cáo trên điện thoại</th><th></th></tr>
<tr><td><img src="ui/17-quan-tri-bao-cao-dt.webp" width="240" alt="Báo cáo trên điện thoại"></td><td></td></tr>
</table>
