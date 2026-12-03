# Phân tích giải pháp hiện có

**Sinh viên thực hiện:** An Đức Mạnh – MSSV 23110310 · Đồ án cá nhân
> Cập nhật: 03/12/2026. Mã WBS: **2.3**. Liên quan: [Charter](01-project-charter.md) mục 14 (lý do đổi trọng tâm), [project.md](project.md) mục 5 (chức năng).

## 1. Bối cảnh

Một buổi cầu lông vãng lai thường đi qua hai việc:

1. **Tìm đủ người:** chủ kèo đã thuê sân nhưng thiếu 1 – 4 người, cần đúng giới tính và trình độ, thường sát giờ.
2. **Chia và thu tiền sau buổi chơi:** tiền sân, cầu, nước, ăn uống; không phải ai cũng chịu mọi khoản (người không ăn, bạn của chủ kèo không dùng app); chủ kèo phải tự tính, gửi số tài khoản, nhắc người chưa chuyển.

Tài liệu này so sánh các cách người chơi đang dùng cho hai việc trên với Badminton Matching.

## 2. Cách đánh giá

- Đánh giá theo **mô tả công khai** (trang trên App Store, trang chủ, trang tin của nhà phát triển), truy cập ngày **03/12/2026**; **chưa cài đặt dùng thử**. Nguồn ở mục 5.
- **Có:** mô tả nêu rõ tính năng. **Một phần:** có nhưng hẹp hơn tiêu chí. **Không thấy:** mô tả không nhắc tới (ứng dụng có thể có mà không ghi). **—:** không áp dụng cho loại giải pháp này.
- Nhóm A là cách làm phổ biến, không phải sản phẩm; đánh giá theo quan sát của sinh viên.
- Không đưa vào bảng ứng dụng chia tiền dành cho cầu lông mà dự án đã tham khảo ý tưởng.

## 3. Bảng so sánh

| Giải pháp | Đặt sân với chủ sân | Tìm và tham gia kèo vãng lai | Giữ chỗ theo giới tính, trình độ | Chia chi phí theo từng khoản, chọn người chịu | Tính cả người không dùng app | Mã QR ngân hàng Việt Nam đúng số tiền từng người | Trạng thái đã trả / còn thiếu | Nhắn tin trong kèo |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| **A1.** Hội nhóm Facebook, nhóm Zalo (đăng bài tự do) | Không | Một phần [^a1] | Không | Không | Có | Không | Không | Có |
| **A2.** App ngân hàng (chủ kèo tự tính rồi gửi số tài khoản / mã QR) | — | — | — | Không | Có | Một phần [^a2] | Không | — |
| **B1.** ALOBO – Sports Field Booking [^1] | Có | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy |
| **B2.** Datsan247 – Tìm sân [^2] | Một phần (tìm sân) | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy |
| **B3.** MeWin – Tìm kiếm & Đặt lịch [^3] | Có | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy | Không thấy |
| **B4.** Playtomic (quốc tế, padel / pickleball) [^4] | Có | Có (trận mở) | Một phần (trình độ) | Một phần (chia tiền sân) | Không thấy | Không thấy | Không thấy | Không thấy |
| **C1.** Splitwise [^5] | — | — | — | Có | Không thấy | Không thấy | Có | Không thấy |
| **C2.** Tricount [^6] | — | — | — | Có | Không thấy | Không thấy | Có | Không thấy |
| **C3.** MoMo: chia tiền bằng QR, Quỹ nhóm [^7] | — | — | — | Không thấy (chia theo số người) | Có | Có | Có | Không thấy |
| **Badminton Matching** | Không (ngoài phạm vi) | Có | Có | Có | Có | Có | Có | Có |

[^a1]: Đăng và đọc bài tự do; muốn tham gia phải nhắn tin hỏi từng chủ kèo, không biết chắc còn chỗ.
[^a2]: App ngân hàng tạo được mã QR nhận tiền, nhưng chủ kèo phải tự tính phần của từng người và tạo / gửi từng mã (quan sát của sinh viên).

Ghi chú theo từng giải pháp:

- **ALOBO, Datsan247, MeWin** (nhóm B) tập trung vào **đặt sân với chủ sân** (xem lịch trống, chọn khung giờ, đặt lịch; MeWin có đánh giá sân). Mô tả không nhắc tới ghép người chơi vãng lai hay chia tiền sau buổi chơi. ALOBO và MeWin còn có bản riêng cho chủ sân quản lý lịch, doanh thu.
- **Playtomic** gần ý tưởng ghép kèo nhất: tạo trận công khai cho người khác vào, kết nối người cùng trình độ, chia tiền sân giữa người chơi. Nhưng dành cho padel / pickleball, thanh toán qua app, không có mã QR ngân hàng Việt Nam.
- **Splitwise, Tricount** chia chi phí linh hoạt (chọn người được tính cho từng khoản, chia không đều theo phần, theo số tiền; Splitwise chia theo từng món trên hóa đơn) và theo dõi ai nợ ai, nhưng không gắn với kèo, không có mã QR ngân hàng Việt Nam.
- **MoMo** tạo mã QR chia tiền theo **số người** (chia đều), người dùng ngân hàng / ví khác quét được, tự cập nhật ai đã trả; Quỹ nhóm cho nhiều người góp chung. MoMo có thông báo tạm ngừng một phần tính năng chia tiền tại mục Nhận tiền từ 31/08/2025, nên hiện trạng cần kiểm tra lại trong ứng dụng.

## 4. Kết luận

- **Khoảng trống:** không giải pháp nào trong bảng gộp được cả hai việc của một buổi chơi vãng lai: **ghép người theo giới tính và trình độ** và **chia chi phí theo từng khoản rồi thu bằng mã QR ngân hàng Việt Nam có đúng số tiền**. Người chơi đang ghép từ ba nơi: hội nhóm để tìm người, app ngân hàng / ví để nhận tiền, và tự tính tay (hoặc app chia tiền quốc tế) để chia.
- **Đóng góp của đồ án:** gộp hai việc trong cùng một kèo: danh sách người tham gia chính là danh sách người chia tiền; mỗi khoản chọn người cùng chịu (kể cả bạn không dùng app); mã VietQR đúng phần từng người; trạng thái đã trả / còn thiếu khi chi phí thay đổi. Điều này khớp lý do 2 trong [Charter](01-project-charter.md) mục 14.
- **Điểm các giải pháp khác làm tốt hơn:**
  - Nhóm B đặt sân trực tiếp với chủ sân; Badminton Matching **không đặt sân** (ngoài phạm vi, Charter mục 5.2).
  - Hội nhóm Facebook / Zalo có sẵn rất nhiều người dùng; Badminton Matching **chưa có người dùng thật**.
  - Splitwise, Tricount dùng được cho mọi loại chi tiêu, nhiều đơn vị tiền tệ.
  - MoMo và app ngân hàng xác nhận đã nhận tiền tự động từ giao dịch; Badminton Matching để chủ kèo tự bấm "Đã trả" vì hệ thống không giữ tiền và không đọc giao dịch ngân hàng.
- **Giới hạn của bảng này:** đánh giá theo mô tả công khai, chưa dùng thử; tính năng không được ghi trong mô tả được xếp "Không thấy". Nên cài thử 2 – 3 ứng dụng trước khi dùng bảng trong báo cáo, và cập nhật nếu thấy khác.

## 5. Nguồn (truy cập 03/12/2026)

[^1]: ALOBO – Sports Field Booking, App Store: https://apps.apple.com/vn/app/id6479625228 · bản cho chủ sân "ALOBO - Quản lý sân thể thao": https://apps.apple.com/vn/app/id6479625204
[^2]: Datsan247 - Tìm sân, App Store: https://apps.apple.com/vn/app/datsan247-t%C3%ACm-s%C3%A2n/id1641420761?l=vi
[^3]: MeWin - Tìm Kiếm & Đặt Lịch, App Store: https://apps.apple.com/vn/app/id6744625351 · bản cho chủ sân: https://apps.apple.com/us/app/id6737214822
[^4]: Playtomic, App Store: https://apps.apple.com/us/app/-/id1242321076
[^5]: Splitwise, App Store: https://apps.apple.com/us/app/splitwise/id458023433
[^6]: Tricount, trang tính năng: https://tricount.com/expense-tracker-features/custom-split-expenses · thuật ngữ: https://tricount.com/glossary
[^7]: MoMo, "Chia tiền nhóm siêu nhanh và dễ dàng với QR": https://www.momo.vn/tin-tuc/thong-bao/chia-tien-nhom-sieu-nhanh-va-de-dang-voi-qr-tren-7811 · Quỹ nhóm: https://www.momo.vn/quy-nhom
