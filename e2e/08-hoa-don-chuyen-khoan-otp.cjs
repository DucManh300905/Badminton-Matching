const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── Hóa đơn PDF + QR, ảnh chuyển khoản + email, quên mật khẩu, số điện thoại, "Hôm nay" thành bộ lọc ──

const FIX = path.join(__dirname, 'fixtures');
const DL = path.join(OUT, 'downloads');
const BACKEND_LOG = process.env.BACKEND_LOG;
const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const call = async (method, p, body, token) => {
  const res = await fetch(API + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return res.json();
};
const tokenOf = async (n, pw = 'Demo@123') =>
  (await call('POST', '/auth/login', { email: `${n}@example.com`, password: pw })).data?.token ?? null;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

(async () => {
  fs.rmSync(DL, { recursive: true, force: true });
  fs.mkdirSync(DL, { recursive: true });
  const minh = await tokenOf('minh');
  const lan = await tokenOf('lan');
  for (const t of [minh, lan]) await call('PUT', '/users/me/tab-bar', { items: null }, t);
  await call('PUT', '/users/me/bank-account', { bankBin: '970436', accountNumber: '0123456789', accountName: 'Nguyen Van Minh' }, minh);
  const start = new Date(Date.now() + 26 * 3600e3);
  const post = (
    await call(
      'POST',
      '/posts',
      {
        courtName: 'Sân thử hóa đơn',
        district: 'Ba Đình',
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 2 * 3600e3).toISOString(),
        levelMin: 'YEU',
        levelMax: 'GIOI',
        pricePerPerson: 50000,
        slots: { any: 3 },
      },
      minh,
    )
  ).data;
  await call('POST', `/posts/${post.id}/join`, null, lan);
  await call('PUT', `/posts/${post.id}/costs`, { guests: [], expenses: [{ kind: 'court', amount: 240000, everyone: true }] }, minh);
  const postUrl = `${URL}/keo/${post.id}`;

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
  });
  const errors = [];
  const open = async (name, viewport, login = true) => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport(viewport);
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    // Bỏ qua phản hồi 400 cố ý: dùng lại link đặt lại mật khẩu lần 2
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      if (name === 'thu' && /status of 400/.test(m.text())) return; // nhập sai mã cố ý
      errors.push(`${name}: ${m.text()}`);
    });
    page.on('dialog', (d) => d.accept());
    // Chrome chạy ẩn không có bảng chia sẻ thật: giả lập, ghi lại file được chia sẻ để kiểm tra
    await page.evaluateOnNewDocument(() => {
      window.__picker = 0;
      HTMLInputElement.prototype.showPicker = function showPicker() {
        window.__picker += 1;
      };
      window.__shared = [];
      navigator.canShare = (d) => !!(d && d.files && d.files.length);
      navigator.share = async (d) => {
        const f = d.files[0];
        const head = new TextDecoder().decode(await f.slice(0, 4).arrayBuffer());
        window.__shared.push({ name: f.name, type: f.type, size: f.size, head });
      };
    });
    const cdp = await page.createCDPSession();
    await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
    if (login) {
      await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
      await page.type('#email', `${name}@example.com`);
      await page.type('#password', 'Demo@123');
      await page.click('form button[type=submit]');
      await page.waitForFunction(() => location.pathname === '/');
    }
    return page;
  };
  const MOBILE = { width: 390, height: 844, isMobile: true, hasTouch: true };
  const A = await open('minh', { width: 1366, height: 900 });
  const B = await open('lan', MOBILE);
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `414-${n}.png`), fullPage: true });
  const waitText = (p, t, timeout = 6000) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout }, t);
  const clickText = async (p, tag, t) => {
    const [el] = await p.$$(`xpath/.//${tag}[contains(., "${t}")]`);
    if (!el) throw new Error(`Không thấy ${tag} "${t}"`);
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await el.click();
  };
  const logText = () => (BACKEND_LOG ? fs.readFileSync(BACKEND_LOG, 'utf8') : '');

  // 1. Thanh dưới, thanh trên
  const tabs = await B.$$eval('[data-testid=tabbar] [data-testid=tab-label]', (x) => x.map((e) => e.textContent));
  ok(JSON.stringify(tabs) === JSON.stringify(['Tìm kèo', 'Lịch sử', 'Đăng kèo', 'Kho cầu', 'Tổng quan']), `Thanh dưới mặc định: ${tabs.join(', ')}`);
  const nav = await A.$$eval('[data-testid=rail-link]', (x) => x.map((e) => e.textContent.trim()));
  ok(!nav.includes('Hôm nay'), `Thanh trái máy tính không có "Hôm nay": ${nav.join(', ')}`);
  // Bộ lọc ngày (chip "Hôm nay", "Chọn ngày") nay nằm trong bảng "Bộ lọc": xem 10-tim-keo-bo-loc.cjs

  // 2. Số điện thoại: người chơi thấy số của chủ kèo (gọi, Zalo)
  await B.goto(postUrl, { waitUntil: 'networkidle0' });
  const call0 = await B.$eval('[data-testid=host-contact] [data-testid=phone-call]', (e) => e.getAttribute('href')).catch(() => null);
  const zalo = await B.$eval('[data-testid=host-contact] [data-testid=phone-zalo]', (e) => e.getAttribute('href')).catch(() => null);
  ok(call0 === 'tel:0912000001' && zalo === 'https://zalo.me/0912000001', `Người chơi thấy số chủ kèo: ${call0}, ${zalo}`);
  const guest = await open('guest', MOBILE, false);
  await guest.goto(postUrl, { waitUntil: 'networkidle0' });
  ok(!(await guest.$('[data-testid=phone-links]')), 'Khách không thấy số điện thoại');

  // 3. Ảnh chuyển khoản → chủ kèo nhận email, thấy "Chờ xác nhận"
  const before = logText().length;
  await B.goto(postUrl + '?muc=thanh-toan', { waitUntil: 'networkidle0' });
  const input = await B.$('input[aria-label="Chọn ảnh chuyển khoản"]');
  await input.uploadFile(path.join(FIX, 'avatar.jpg'));
  await waitText(B, 'Chờ chủ kèo xác nhận');
  ok((await B.$$('[data-testid=proofs-box] [data-testid=bill-thumb] img')).length === 1, 'Lan gửi ảnh chuyển khoản → "Chờ chủ kèo xác nhận"');
  await shot(B, 'm-gui-anh-ck');
  await sleep(500);
  const mailLog = logText().slice(before);
  ok(mailLog.includes('Lan đã gửi ảnh chuyển khoản') && mailLog.includes('m***@example.com') && !mailLog.includes('minh@example.com'), 'Chủ kèo được gửi email "Lan đã gửi ảnh chuyển khoản"; log che email (m***@example.com)');
  await A.goto(postUrl, { waitUntil: 'networkidle0' });
  const badge = await A.$eval('[data-testid=detail-tabs] [data-testid=unread-count]', (e) => e.textContent).catch(() => null);
  ok(badge === '1', `Mục "Thanh toán" của chủ kèo có số ảnh chờ xác nhận: ${badge}`);
  await A.goto(postUrl + '?muc=thanh-toan', { waitUntil: 'networkidle0' });
  ok(!!(await A.$('[data-testid=people-proofs] [data-testid=proof-pending]')), 'Chủ kèo thấy nhãn "Chờ xác nhận" cạnh Lan');
  await clickText(A, 'button', 'Xem ảnh chuyển khoản (1)');
  await A.waitForSelector('[data-testid=lightbox] img');
  await shot(A, 'd-xem-anh-ck');
  await A.keyboard.press('Escape');
  await A.click('.paid-toggle');
  await A.waitForFunction(() => !document.querySelector('[data-testid=people-proofs] [data-testid=proof-pending]'), { timeout: 4000 });
  ok(true, 'Chủ kèo bấm "Đã trả" → hết "Chờ xác nhận"');

  // 4. Hóa đơn: QR + tải PDF (cả khi đang ở chế độ tối)
  await A.evaluate(() => localStorage.setItem('bm-theme', 'dark'));
  await A.goto(`${postUrl}/hoa-don`, { waitUntil: 'networkidle0' });
  ok(!!(await A.$('[data-testid=invoice-qr] img')), 'Hóa đơn của chủ kèo có mã QR (không ghi số tiền)');
  const qrCaptionA = await A.$eval('[data-testid=invoice-qr] figcaption', (e) => e.textContent);
  await A.click('[data-testid=invoice-pdf]');
  const deadline = Date.now() + 20000;
  let pdfFile = null;
  while (Date.now() < deadline && !pdfFile) {
    pdfFile = fs.readdirSync(DL).find((f) => f.endsWith('.pdf'));
    if (!pdfFile) await sleep(300);
  }
  const buf = pdfFile ? fs.readFileSync(path.join(DL, pdfFile)) : Buffer.alloc(0);
  ok(
    buf.slice(0, 4).toString() === '%PDF' && buf.length > 30_000 && pdfFile.startsWith('Hoa-don-San-thu-hoa-don'),
    `Máy tính bấm "Tải PDF" → tải file ${pdfFile} (${Math.round(buf.length / 1024)} KB)`,
  );
  ok((await A.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'Tạo PDF xong vẫn giữ chế độ tối trên màn hình');
  await A.evaluate(() => localStorage.removeItem('bm-theme'));
  await B.goto(`${postUrl}/hoa-don`, { waitUntil: 'networkidle0' });
  const qrCaptionB = await B.$eval('[data-testid=invoice-qr] figcaption', (e) => e.textContent).catch(() => '');
  ok(qrCaptionA.includes('nhập số tiền') && qrCaptionB.includes('nhập số tiền'), `QR: chủ kèo "${qrCaptionA}"; Lan đã trả đủ → "${qrCaptionB}"`);
  ok(!(await B.$eval('[data-testid=invoice-print]', (e) => getComputedStyle(e).display !== 'none')), 'Điện thoại: không còn nút "In", chỉ có "Tải PDF"');
  const t0 = Date.now();
  await B.click('[data-testid=invoice-pdf]');
  await B.waitForFunction(() => window.__shared.length > 0 || /Đã tải|sẵn sàng|Không tạo/.test(document.querySelector('[data-testid=invoice-toolbar]').innerText), { timeout: 30000 });
  const shared = await B.evaluate(() => window.__shared[0]);
  ok(
    !!shared && shared.head === '%PDF' && shared.type === 'application/pdf' && shared.size > 30000,
    `Điện thoại bấm "Tải PDF" → mở bảng chia sẻ với file ${shared && shared.name} (${Math.round(((shared && shared.size) || 0) / 1024)} KB) sau ${Date.now() - t0} ms`,
  );
  await shot(B, 'm-hoa-don');

  // 5. Quên mật khẩu bằng mã 4 số (Thu)
  const C = await open('thu', MOBILE, false);
  await C.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
  await clickText(C, 'a', 'Quên mật khẩu?');
  await C.waitForSelector('#email');
  const before2 = logText().length;
  await C.type('#email', 'thu@example.com');
  await C.click('form button[type=submit]');
  await C.waitForSelector('#code');
  ok((await C.$eval('[data-testid=otp-resend]', (e) => e.textContent)).includes('Gửi lại mã sau'), 'Gửi mã → bước 2 (nhập mã), nút "Gửi lại mã" đếm ngược');
  await sleep(500);
  const m = /Mã đặt lại mật khẩu Badminton Matching của bạn là: (\d{4})/.exec(logText().slice(before2));
  ok(!!m, `Thư chứa mã 4 số (${m ? '****' : 'không thấy'})`);
  const wrong = String((Number(m[1]) + 1) % 10000).padStart(4, '0');
  await C.type('#code', wrong);
  await C.type('#password', 'ThuMoi@2026');
  await C.type('#confirm', 'ThuMoi@2026');
  await C.click('form button[type=submit]');
  await waitText(C, 'Mã không đúng hoặc đã hết hạn');
  ok(true, 'Nhập sai mã → báo "Mã không đúng hoặc đã hết hạn"');
  await C.click('#code', { clickCount: 3 });
  await C.type('#code', m[1]);
  await C.click('form button[type=submit]');
  await waitText(C, 'Đã đặt mật khẩu mới');
  ok(!!(await tokenOf('thu', 'ThuMoi@2026')) && !(await tokenOf('thu')), 'Nhập đúng mã → mật khẩu mới dùng được, mật khẩu cũ không còn');
  await shot(C, 'm-quen-mk-otp');
  await C.goto(URL + '/dat-lai-mat-khau?token=abc', { waitUntil: 'networkidle0' });
  ok(C.url().endsWith('/quen-mat-khau'), 'Link đặt lại cũ → chuyển sang trang nhập mã');

  // 6. Đăng ký có số điện thoại
  await C.goto(URL + '/dang-ky', { waitUntil: 'networkidle0' });
  const email = `sdt${Date.now()}@test.com`;
  await C.type('#email', email);
  await C.type('#displayName', 'Người mới');
  await C.type('#phone', '+84 912 345 999');
  await C.type('#password', 'NguoiMoi@2026');
  await C.click('form button[type=submit]');
  await C.waitForFunction(() => location.pathname === '/', { timeout: 6000 });
  const token = await C.evaluate(() => localStorage.getItem('bm-token'));
  const me = (await call('GET', '/users/me', null, token)).data;
  ok(me.phone === '0912345999', `Đăng ký kèm số điện thoại → lưu "${me.phone}"`);
  await C.goto(URL + '/tai-khoan/ho-so', { waitUntil: 'networkidle0' });
  ok((await C.$eval('#phone', (e) => e.value)) === '0912345999', 'Hồ sơ hiện số điện thoại để sửa');

  const wide = await B.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok(!wide, 'Điện thoại: hóa đơn không cuộn ngang');
  ok(errors.length === 0, `Không lỗi JS / console${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
})().catch((e) => {
  console.log('[LỖI]', e.message);
  process.exit(1);
});
