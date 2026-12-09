# Triển khai máy chủ chạy thật — Badminton Matching

> Cập nhật: 08/12/2026. Địa chỉ chạy thật: **https://sv26.bcse-vju.com** (web) · **https://sv26.bcse-vju.com/api** (API).
> Từ 08/12/2026 chạy trên máy chủ mới (sv26), thay cho máy cũ sv22 bị sập ngày 08/12/2026; database bắt đầu lại từ trống (chưa có người dùng thật).
> Tài liệu liên quan: [GIT.md](GIT.md) (nhánh, tag phát hành) · [RISKS.md](RISKS.md) (R15) · [database.md](database.md)

## 1. Kiến trúc

```
Người dùng (trình duyệt / app)
   │  HTTPS
   ▼
Cloudflare ──(đường hầm)──► Nginx :80 trên máy chủ
                              ├─ /api/ws ──► WebSocket tin nhắn (cùng tiến trình Node :8080)
                              ├─ /api/*  ──► Node 24 + Express :8080 (PM2: badminton-backend)
                              │                 └─► MongoDB 8 :27017 (127.0.0.1, replica set rs0)
                              │                        database: badminton_matching
                              ├─ /uploads/* ─► /var/lib/badminton/uploads (ảnh đại diện, ảnh bìa)
                              └─ /*      ──► /var/www/badminton (bản build của frontend)
```

- HTTPS do Cloudflare đảm nhận; máy chủ chỉ có IP nội bộ, không mở cổng nào ra Internet.
- Frontend và API **cùng tên miền** nên không phát sinh CORS; frontend được build với `VITE_API_URL=/api`.
- MongoDB chỉ nghe `127.0.0.1`. Replica set `rs0` là bắt buộc vì tham gia / rời / hủy kèo chạy trong transaction ([database.md](database.md)).

| File trong repo | Vai trò |
|---|---|
| [backend/ecosystem.config.cjs](../backend/ecosystem.config.cjs) | Cấu hình PM2: tên tiến trình, Node 24, `NODE_ENV=production` |
| [deploy/nginx-badminton.conf](../deploy/nginx-badminton.conf) | Site Nginx: web tĩnh, ảnh tải lên (`/uploads`), chuyển `/api` vào backend, lấy IP thật từ Cloudflare |
| [deploy/deploy.sh](../deploy/deploy.sh) | Lấy code, cài thư viện, build web, khởi động lại backend, kiểm tra `/api/health` |
| [deploy/backup.sh](../deploy/backup.sh) | Sao lưu database và thư mục ảnh, giữ 7 ngày |

## 2. Yêu cầu máy chủ

Ubuntu 24.04, có quyền `sudo`, đã cài: Nginx, MongoDB 8 (đã bật `replication: replSetName: rs0`), PM2, nvm, git. Khoảng 1 GB RAM và 1 GB ổ đĩa trống cho ứng dụng. Máy hiện tại có 2 GB RAM, 2 GB swap, ổ 19 GB.

Cài trên máy trống (Ubuntu 24.04, đã làm 08/12/2026):

```bash
# MongoDB 8 từ kho của MongoDB
curl -fsSL https://www.mongodb.org/static/pgp/server-8.0.asc | sudo gpg --yes -o /usr/share/keyrings/mongodb-server-8.0.gpg --dearmor
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg ] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/8.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-8.0.list
sudo apt-get update && sudo apt-get install -y mongodb-org nginx git
```

`/etc/mongod.conf` (bộ nhớ đệm 0,25 GB vì máy chỉ có 2 GB RAM; mặc định MongoDB lấy khoảng một nửa RAM):

```yaml
storage:
  dbPath: /var/lib/mongodb
  wiredTiger:
    engineConfig:
      cacheSizeGB: 0.25
systemLog:
  destination: file
  logAppend: true
  path: /var/log/mongodb/mongod.log
net:
  port: 27017
  bindIp: 127.0.0.1
processManagement:
  timeZoneInfo: /usr/share/zoneinfo
replication:
  replSetName: rs0
```

```bash
sudo systemctl enable --now mongod
mongosh --quiet --eval 'rs.initiate().ok'          # một lần; sau đó rs.status().members[0].stateStr = PRIMARY
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash
. ~/.nvm/nvm.sh && nvm install 24 && npm i -g pm2
sudo rm -f /etc/nginx/sites-enabled/default        # site mặc định tranh cổng 80 với site của ứng dụng
```

Kiểm tra nhanh:

```bash
systemctl is-active nginx mongod
grep -A1 '^replication:' /etc/mongod.conf      # phải có replSetName: rs0
command -v pm2 git && . ~/.nvm/nvm.sh && nvm --version
```

## 3. Cài đặt lần đầu

### 3.1 Node 24

```bash
. ~/.nvm/nvm.sh
nvm install 24
```

Không cần đổi bản Node mặc định của máy: `deploy.sh` tự chọn Node 24 và báo PM2 dùng đúng bản này.

### 3.2 Lấy code

```bash
mkdir -p ~/apps
git clone https://github.com/DucManh300905/Badminton-Matching.git ~/apps/badminton-matching
cd ~/apps/badminton-matching
```

### 3.3 Biến môi trường backend

```bash
cp backend/.env.example backend/.env
chmod 600 backend/.env
openssl rand -hex 48          # chép kết quả làm JWT_SECRET
nano backend/.env
# Hoặc tạo file không cần mở nano, khóa sinh thẳng vào file, không hiện ra màn hình:
# umask 077; printf 'JWT_SECRET=%s\nRESEARCH_SALT=%s\n' "$(openssl rand -hex 48)" "$(openssl rand -hex 32)" >> backend/.env; umask 022
```

Giá trị cho máy chủ chạy thật:

```dotenv
PORT=8080
CLIENT_URL=https://sv26.bcse-vju.com
MONGODB_URI=mongodb://127.0.0.1:27017/badminton_matching?replicaSet=rs0
JWT_SECRET=<chuỗi 96 ký tự vừa tạo>
TRUST_PROXY=1
UPLOAD_DIR=/var/lib/badminton/uploads
SMTP_USER=<gmail riêng của app>@gmail.com
SMTP_PASS=<mật khẩu ứng dụng 16 ký tự, viết liền>
MAIL_FROM=Badminton Matching <gmail riêng của app>@gmail.com
RESEARCH_SALT=<chuỗi 64 ký tự từ openssl rand -hex 32>
ADMIN_EMAIL=<email đăng nhập trang quản trị>
ADMIN_PASSWORD='<mật khẩu quản trị>'
ADMIN_DISPLAY_NAME=<tên hiển thị>
```

- `JWT_SECRET` chỉ nằm trên máy chủ; **không** commit, không gửi qua chat. Đổi giá trị này làm mọi người dùng phải đăng nhập lại.
- `TRUST_PROXY=1`: Nginx đã đặt `X-Forwarded-For` = IP thật của người dùng (lấy từ header `CF-Connecting-IP` của Cloudflare), nên giới hạn số lần đăng nhập sai đếm đúng theo từng người.
- `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (WBS 4.14): gửi thư quên mật khẩu (mã 4 số) và thư báo chủ kèo có ảnh chuyển khoản qua Gmail. Gửi thành công, log ghi `[mail] đã gửi "…" tới m***@gmail.com` (che email và mã). Cách lấy mật khẩu ứng dụng:
  1. Tạo một tài khoản Gmail **riêng cho app** (không dùng Gmail cá nhân).
  2. Bật **Xác minh 2 bước**: Tài khoản Google → Bảo mật → Xác minh 2 bước.
  3. Mở https://myaccount.google.com/apppasswords, đặt tên "Badminton Matching", bấm Tạo → chép 16 ký tự (bỏ khoảng trắng) vào `SMTP_PASS`.
  4. `pm2 restart badminton-backend --update-env`, rồi thử "Quên mật khẩu" trên web với email của bạn: phải nhận được thư có mã 4 số.
  Không điền thì app vẫn chạy, chỉ không gửi được thư (log ghi "chưa cấu hình SMTP"). Gmail cho tối đa khoảng 500 thư / ngày.
- `UPLOAD_DIR`: nơi backend ghi ảnh đại diện / ảnh bìa (đã cắt, đổi WebP, xóa EXIF / GPS). Nằm ngoài thư mục repo để `deploy.sh` không xóa mất; tạo ở mục 3.4.
- `RESEARCH_SALT` (US-22): khóa tạo mã giả khi xuất số liệu nghiên cứu (mục 9). Tạo **một lần** bằng `openssl rand -hex 32` và **giữ nguyên**: đổi khóa thì mã giả của các lần xuất sau không ghép được với lần trước. Không commit, không gửi qua chat. Thiếu khóa thì app vẫn chạy, chỉ phần xuất số liệu (lệnh và trang quản trị) báo lỗi.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME` (WBS 4.20): tài khoản đăng nhập trang quản trị `/quan-tri`. Backend tạo tài khoản lúc khởi động **nếu email đó chưa có**, rồi ghi vào log `Đã tạo tài khoản quản trị … hãy xóa ADMIN_PASSWORD khỏi .env` (không in mật khẩu). Đặt mật khẩu trong dấu nháy đơn (ký tự `#` không có nháy bị hiểu là ghi chú). Email **không được trùng** tài khoản người chơi; mật khẩu theo cùng chính sách với người chơi. Sau lần khởi động đầu tiên, **xóa dòng `ADMIN_PASSWORD`** (`sed -i '/^ADMIN_PASSWORD=/d' backend/.env`): tài khoản vẫn còn trong CSDL, sửa mật khẩu trong `.env` cũng không đổi được mật khẩu đã có (dùng lệnh `admin-password`, mục 10). Không điền thì tạo bằng lệnh `create-admin` (mục 10).
- Bỏ dòng `DEMO_PASSWORD`: **không chạy `npm run seed:demo` trên máy chủ chạy thật**, để số liệu thử nghiệm không lẫn dữ liệu mẫu.

### 3.4 Thư mục ảnh và Nginx

```bash
sudo mkdir -p /var/lib/badminton/uploads
sudo chown -R "$USER":"$USER" /var/lib/badminton
sudo chmod 755 /var/lib/badminton /var/lib/badminton/uploads
sudo cp deploy/nginx-badminton.conf /etc/nginx/sites-available/badminton
sudo ln -sf /etc/nginx/sites-available/badminton /etc/nginx/sites-enabled/badminton
sudo nginx -t && sudo systemctl reload nginx
```

`nginx -t` báo lỗi thì **không** reload; sửa file rồi chạy lại.

Backend (chạy bằng tài khoản của bạn qua PM2) ghi ảnh vào thư mục này với quyền 644; Nginx (`www-data`) chỉ cần quyền đọc. Mỗi lần sửa `deploy/nginx-badminton.conf` trong repo, chép lại và reload bằng 3 lệnh cuối ở trên.

### 3.5 Triển khai lần đầu

```bash
bash deploy/deploy.sh main
```

Script in từng bước và kết thúc bằng `[ĐẠT] Triển khai xong: <commit>`. Lần đầu mất vài phút vì phải cài thư viện và build frontend.

### 3.6 Tự chạy lại khi máy khởi động lại, xoay vòng log

```bash
sudo env PATH="$PATH" "$(command -v pm2)" startup systemd -u "$USER" --hp "$HOME"
pm2 save
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 5
```

### 3.7 Sao lưu tự động

```bash
mkdir -p ~/backups
(crontab -l 2>/dev/null | grep -v badminton-matching/deploy/backup.sh; echo "0 3 * * * bash $HOME/apps/badminton-matching/deploy/backup.sh >> $HOME/backups/backup.log 2>&1") | crontab -
crontab -l | tail -1
```

Dòng cron chạy sao lưu lúc 3 giờ sáng mỗi ngày.

Chạy thử ngay: `bash deploy/backup.sh` → in `sao lưu xong: ...`.

## 4. Kiểm tra sau khi triển khai

```bash
curl -s http://127.0.0.1:8080/api/health                 # trên máy chủ
curl -s https://sv26.bcse-vju.com/api/health             # từ bất kỳ máy nào
cd ~/apps/badminton-matching/backend
SMOKE_API_URL=https://sv26.bcse-vju.com/api npm run smoke # 16 bước, tự dọn tài khoản thử
```

- `npm run smoke` tự tạo 4 tài khoản tạm và xóa ở cuối, nên chạy được trên CSDL trống. Giới hạn 10 tài khoản / giờ / IP → **tối đa 2 lần mỗi giờ**.
- Mở https://sv26.bcse-vju.com trên điện thoại: đăng ký, đăng kèo, tham gia bằng tài khoản thứ hai.
- Đăng nhập bằng email quản trị ở trang đăng nhập thường: phải chuyển sang `/quan-tri` (mục 10).

## 5. Cập nhật phiên bản mới

Theo [GIT.md](GIT.md): code đã merge vào `main` (và gắn tag nếu là mốc) thì trên máy chủ:

```bash
cd ~/apps/badminton-matching
bash deploy/deploy.sh main
```

`deploy.sh` lấy đúng bản trên GitHub (bỏ mọi sửa tay trong thư mục repo, trừ `backend/.env`), nên **không sửa code trực tiếp trên máy chủ**.

**Quay về bản trước** khi bản mới lỗi:

```bash
bash deploy/deploy.sh v0.2.0      # tên tag hoặc mã commit
```

## 6. Sao lưu và khôi phục

Bản sao lưu, giữ 7 ngày:

- Database: `~/backups/badminton/badminton_matching-<ngày-giờ>.archive.gz`
- Ảnh tải lên: `~/backups/badminton/uploads-<ngày-giờ>.tar.gz` (database chỉ lưu tên file, nên khôi phục cả hai cùng mốc)

Khôi phục (ghi đè dữ liệu hiện tại của `badminton_matching`):

```bash
pm2 stop badminton-backend
mongorestore --gzip --archive=$HOME/backups/badminton/<tên-file>.archive.gz --nsInclude='badminton_matching.*' --drop
tar -xzf $HOME/backups/badminton/uploads-<ngày-giờ>.tar.gz -C /var/lib/badminton
pm2 start badminton-backend
```

Bản sao lưu nằm **trên cùng máy chủ**: máy hỏng thì mất cả bản sao lưu (đã xảy ra với máy sv22 ngày 08/12/2026). Khi đã có người dùng thật, chép bản mới nhất (`~/backups/badminton/`) về máy cá nhân mỗi tuần.

Trước khi phân tích số liệu thử nghiệm (RQ3), chép một bản sao lưu về máy cá nhân.

## 7. Xử lý sự cố

| Hiện tượng | Kiểm tra |
|---|---|
| Web báo lỗi 500, `error.log` có `Permission denied` / `internal redirection cycle` | Nginx không đọc được thư mục web: `sudo chmod -R a+rX /var/www/badminton` (`deploy.sh` đã tự làm bước này) |
| Trình duyệt vẫn hiện trang cũ của tên miền | Bản lưu trong trình duyệt (cache / service worker), không phải máy chủ: mở cửa sổ ẩn danh để kiểm tra; xóa bằng DevTools → Application → Storage → **Clear site data** |
| Console báo 404 `/cdn-cgi/rum` | Script thống kê do Cloudflare chèn vào, không thuộc ứng dụng; bỏ qua |
| Tải ảnh báo "Nội dung gửi lên quá lớn" (413) | Nginx còn cấu hình cũ (`client_max_body_size 1m`): chép lại `deploy/nginx-badminton.conf`, mục 3.4 |
| Ảnh đại diện / ảnh bìa không hiện (404 / 403) | `UPLOAD_DIR` trong `backend/.env` phải là `/var/lib/badminton/uploads`; thư mục có quyền 755 (mục 3.4); `pm2 restart badminton-backend --update-env` |
| Không nhận được thư quên mật khẩu / thư báo ảnh chuyển khoản | `pm2 logs badminton-backend --lines 50 | grep mail`: "chưa cấu hình SMTP" → điền `SMTP_USER`, `SMTP_PASS` (mục 3.3) rồi `pm2 restart badminton-backend --update-env`; "Invalid login" → mật khẩu ứng dụng sai hoặc chưa bật xác minh 2 bước; thư vào mục Spam → đánh dấu "Không phải spam" một lần |
| Tin nhắn không đến ngay (phải đợi khoảng 10 giây) | Kênh WebSocket không kết nối được, app tự chuyển sang tải lại định kỳ: kiểm tra đã chép `deploy/nginx-badminton.conf` mới (có `location = /api/ws`) và reload Nginx; `CLIENT_URL` trong `backend/.env` phải đúng `https://sv26.bcse-vju.com`; xem `pm2 logs badminton-backend` |
| Web báo lỗi 502 | Backend không chạy: `pm2 ls`, `pm2 logs badminton-backend --lines 50` |
| Lỗi 52x trang Cloudflare | Nginx không chạy hoặc máy chủ tắt: `systemctl status nginx` |
| Ngay sau khi cập nhật, tab mở từ trước báo "Không tạo được file PDF" | Tab đó còn chạy bản cũ, thư viện PDF của bản cũ đã bị thay. Từ 29/11/2026: `deploy.sh` giữ file của bản trước 7 ngày, trang tự tải lại khi thiếu file; nếu vẫn gặp, tải lại trang (Ctrl + F5) |
| `deploy.sh` dừng ở "Thiếu backend/.env" | Làm lại mục 3.3 |
| Backend khởi động rồi tắt ngay | Thường do `.env`: thiếu `JWT_SECRET` / `MONGODB_URI` hoặc `JWT_SECRET` quá ngắn; xem `pm2 logs` |
| Tham gia kèo báo lỗi 500 | MongoDB không phải replica set: xem log khi khởi động, mục 2 |
| Ổ đĩa đầy | `df -h /`; dọn `~/.npm/_cacache` (`npm cache clean --force`), giảm `KEEP_DAYS` trong `backup.sh` |

Log Nginx: `/var/log/nginx/access.log`, `/var/log/nginx/error.log`.

## 8. Gỡ ứng dụng

```bash
pm2 delete badminton-backend && pm2 save
sudo rm -f /etc/nginx/sites-enabled/badminton /etc/nginx/sites-available/badminton
sudo systemctl reload nginx
sudo rm -rf /var/www/badminton
sudo rm -rf /var/lib/badminton    # ảnh người dùng tải lên
crontab -e                        # xóa dòng backup.sh
# Xóa dữ liệu (không khôi phục được nếu không có bản sao lưu):
# mongosh --quiet --eval 'db.getSiblingDB("badminton_matching").dropDatabase()'
```

## 9. Xuất số liệu nghiên cứu (US-22, WBS 6.3)

**Cách nhanh (WBS 4.20):** đăng nhập trang quản trị → **Số liệu nghiên cứu** → chọn khoảng ngày → **Xem số liệu** (H1–H3 so với ngưỡng) → **Tải số liệu (.zip)**. File zip giống hệt kết quả của lệnh dưới đây (5 CSV, `summary.txt`, `README.txt`), cùng mã giả; mỗi lần tải ghi vào nhật ký quản trị. Mỗi lần tối đa 366 ngày. Máy chủ chưa đặt `RESEARCH_SALT` thì trang báo lỗi.

Cách bằng lệnh, chạy **trên máy chủ**:

```bash
cd ~/apps/badminton-matching/backend
grep -c '^RESEARCH_SALT=.\+' .env      # phải in 1; in 0 thì thêm khóa theo mục 3.3
npm run export:research -- --from 2026-12-01 --to 2026-12-14
```

- `--from` (bắt buộc) / `--to` (mặc định hôm nay): lọc theo **ngày diễn ra kèo**, giờ Việt Nam, tính cả hai đầu. `--out <thư mục>` đổi nơi ghi (mặc định `~/research-exports`).
- Lệnh in số kèo đã xuất, số kèo đã loại và nội dung `summary.txt` (H1, H2, H3 so với ngưỡng trong Charter mục 4).
- Kết quả ở `~/research-exports/<ngày>-<giờ phút>/` (chỉ chủ tài khoản đọc được): `posts.csv`, `participants.csv`, `events.csv`, `expenses.csv`, `dues.csv`, `summary.txt`, `README.txt` (giải thích từng cột).
- Tự loại kèo có tài khoản demo / thử (`@example.com`, `@test.com`, `@smoke.local`) là chủ kèo hoặc người tham gia.
- **Ẩn danh:** không có tên, email, số điện thoại, số tài khoản, tên sân, địa chỉ, ghi chú, tên khoản "Khác", ảnh, tin nhắn; mã kèo / người là mã giả tạo từ `RESEARCH_SALT`.
- Thư mục này nằm ngoài repo và ngoài bản sao lưu tự động (mục 6); xóa khi đã phân tích xong.

Tải về máy Windows (PowerShell, nếu vào được máy chủ bằng SSH; thay `<máy-chủ>` và thư mục đúng như lệnh vừa in):

```powershell
scp -r student@<máy-chủ>:~/research-exports/<ngày>-<giờ phút> "$HOME\Desktop\"
```

## 10. Quản trị (US-26, WBS 4.20)

### 10.1 Trang quản trị

Mở https://sv26.bcse-vju.com/dang-nhap, đăng nhập bằng email quản trị (cùng trang với người chơi) → tự chuyển sang `/quan-tri`. Giao diện riêng, không có tính năng của người chơi; phiên đăng nhập 8 giờ.

| Mục | Làm được gì |
|---|---|
| Tổng quan | Số tài khoản (mới trong 7 ngày, tài khoản thử, đang khóa), số kèo (sắp diễn ra, đăng / chơi trong 7 ngày, đang ẩn), số kèo có báo cáo chờ xử lý |
| Báo cáo | Báo cáo theo từng kèo kèm chủ kèo và lịch sử; khôi phục / ẩn hẳn kèo; chấp nhận / bác bỏ phản hồi điểm danh |
| Người dùng | Tìm theo email / tên, lọc đang khóa; xem lịch sử, 10 kèo gần nhất; khóa / mở khóa |
| Nhật ký | Mọi thao tác quản trị (trên web và bằng lệnh), mới nhất trước |
| Số liệu nghiên cứu | Xem H1–H3 và tải zip (mục 9) |

Mọi thao tác ghi bắt buộc ghi lý do và được lưu vào nhật ký; người làm là email tài khoản quản trị. Khi đang đăng nhập quản trị, mọi trang của người chơi tự chuyển về `/quan-tri`; muốn dùng tài khoản người chơi thì **Đăng xuất** trước.

### 10.2 Tài khoản quản trị

Tạo bằng `ADMIN_EMAIL` / `ADMIN_PASSWORD` trong `.env` (mục 3.3), hoặc bằng lệnh (mật khẩu hỏi hai lần, không hiện ra màn hình):

```bash
cd ~/apps/badminton-matching/backend
npm run admin -- create-admin <email> --name "Tên hiển thị"
npm run admin -- admins                                 # danh sách, lần đăng nhập cuối
npm run admin -- admin-password <email>                 # đặt lại mật khẩu, đăng xuất mọi nơi
npm run admin -- remove-admin <email>
```

Một email chỉ thuộc một loại tài khoản: email quản trị không đăng ký người chơi được và ngược lại.

### 10.3 Lệnh quản trị

Các thao tác ở 10.1 cũng làm được bằng lệnh **trên máy chủ**, trong thư mục backend (vd khi không vào được web). Mọi lệnh có ghi đều bắt buộc `--reason` và được lưu vào cùng nhật ký (collection `adminactions`: ai, lúc nào, lý do).

```bash
cd ~/apps/badminton-matching/backend
npm run admin -- help                                   # danh sách lệnh
npm run admin -- reports                                # báo cáo đang chờ, theo từng kèo
npm run admin -- user <email>                           # tài khoản và lịch sử đăng kèo
npm run admin -- restore <mã kèo> --reason "Đã gọi sân, có lịch đặt thật"
npm run admin -- hide <mã kèo> --reason "Quảng cáo sân"
npm run admin -- lock <email> --reason "Đăng kèo giả nhiều lần"
npm run admin -- unlock <email> --reason "Đã xác minh"
npm run admin -- accept <mã phản hồi> --reason "Sân xác nhận có đến"
npm run admin -- reject <mã phản hồi> --reason "Không có bằng chứng"
npm run admin -- log                                    # nhật ký thao tác quản trị
```

- `reports`: mỗi kèo in mã kèo, sân, giờ, trạng thái ẩn, chủ kèo (tên, email, đã khóa chưa) và lịch sử của chủ kèo (đã đăng, đã hủy, bị báo cáo, đang ẩn), rồi từng báo cáo (loại, lý do, người báo, ghi chú). Phản hồi điểm danh có thêm **mã phản hồi** để dùng cho `accept` / `reject`. `--all` in cả báo cáo đã xử lý; `--limit N` giới hạn số kèo (mặc định 20).
- `restore`: bỏ ẩn kèo (tự tạm ẩn hay quản trị viên ẩn), đóng các báo cáo kèo đang chờ; phải có **3 người mới** báo thì kèo mới tự tạm ẩn lại.
- `hide`: ẩn hẳn kèo vi phạm (không hiện trong danh sách, không tham gia được, trang chi tiết ghi "Kèo đã bị quản trị viên ẩn"); báo cáo mới không làm đổi gì.
- `lock`: tài khoản không đăng nhập được (sai mật khẩu vẫn chỉ báo sai thông tin), **mọi phiên đang mở hết hiệu lực ngay**, kèo chưa diễn ra, chưa hủy của họ bị ẩn hẳn. `unlock` mở lại đăng nhập; kèo đã ẩn không tự hiện lại, dùng `restore` từng kèo nếu cần.
- `accept`: người phản hồi được ghi lại là "Có đến" và thấy kết quả ở trang chi tiết kèo; `reject`: giữ nguyên vắng.
- Người làm lấy từ `--by <tên>`, không có thì `ADMIN_NAME` trong `.env` (không bắt buộc), không có nữa thì tên tài khoản máy chủ.
