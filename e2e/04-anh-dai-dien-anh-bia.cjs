const puppeteer = require('puppeteer-core');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── Ảnh đại diện + ảnh bìa + icon (WBS 4.9) trên giao diện thật ──

const FIX = path.join(__dirname, 'fixtures');
const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 10000 }, t);
  const shot = (name) => page.screenshot({ path: path.join(OUT, `img-${name}.png`), fullPage: true });
  const imgLoaded = (sel) =>
    page.waitForFunction((s) => {
      const i = document.querySelector(s);
      return i && i.complete && i.naturalWidth > 0 ? i.getAttribute('src') : false;
    }, { timeout: 10000 }, sel).then((h) => h.jsonValue()).catch(() => null);
  const setValue = (sel, v) =>
    page.$eval(sel, (el, val) => {
      const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }, v);

  // Đăng nhập Minh
  await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
  await page.type('#email', 'minh@example.com');
  await page.type('#password', 'Demo@123');
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });

  // 1. Ảnh đại diện
  await page.goto(URL + '/tai-khoan/ho-so', { waitUntil: 'networkidle0' });
  await shot('profile-before');
  const avatarInput = await page.$('input[aria-label="Chọn ảnh đại diện"]');
  await avatarInput.uploadFile(path.join(FIX, 'avatar.jpg'));
  await waitText('Đã đổi ảnh đại diện.');
  const navAvatar = await imgLoaded('[data-testid=user-menu-button] img.avatar');
  ok(navAvatar && navAvatar.startsWith('/uploads/avatars/'), `Ảnh đại diện ở nút tài khoản tải được: ${navAvatar}`);
  ok(!!(await imgLoaded('[data-testid=side-rail] img.avatar')), 'Ảnh đại diện ở thanh trái');
  ok(!!(await imgLoaded('[data-testid=avatar-uploader] img.avatar--lg')), 'Ảnh đại diện lớn ở thẻ hồ sơ');
  await shot('profile-after');

  // Ảnh sai định dạng bị chặn ngay trên trình duyệt
  await avatarInput.uploadFile(path.join(__dirname, 'package.json'));
  await waitText('Chỉ nhận ảnh JPEG, PNG hoặc WebP.');
  ok(true, 'Chọn file không phải ảnh → báo lỗi, không gửi');

  // 2. Đăng kèo có ảnh bìa
  await page.goto(URL + '/keo/moi', { waitUntil: 'networkidle0' });
  const tomorrow = new Date(Date.now() + 24 * 3600e3);
  const ymd = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  await page.type('#courtName', 'Sân thử ảnh bìa');
  await setValue('#district', 'Cầu Giấy');
  await setValue('#date', ymd);
  await (await page.$('input[aria-label="Chọn ảnh bìa"]')).uploadFile(path.join(FIX, 'cover.png'));
  ok(!!(await imgLoaded('.cover--picker img')), 'Xem trước ảnh bìa trước khi đăng');
  await shot('new-post');
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => /^\/keo\/[a-f0-9]{24}$/.test(location.pathname), { timeout: 10000 });
  const banner = await imgLoaded('.cover--banner img');
  ok(banner && banner.startsWith('/uploads/covers/'), `Ảnh bìa ở trang chi tiết: ${banner}`);
  const seats = await page.$$eval('[data-testid=seat-cell]', (a) => a.length);
  ok(!!(await page.$('[data-testid=detail-hero]')) && seats >= 1, `Đầu trang tóm tắt kèo và ô chỗ trống theo loại: ${seats} ô`);
  await shot('detail-cover');
  const detailUrl = page.url();

  // 3. Trang chủ: thẻ có ảnh bìa hiện ảnh nhỏ, thẻ chưa có ảnh thì không chừa chỗ ảnh
  await page.goto(URL + `/?date=${ymd}`, { waitUntil: 'networkidle0' });
  const cards = await page.$$eval('[data-testid=post-card]', (cs) =>
    cs.map((c) => ({ img: !!c.querySelector('img[src^="/uploads/covers/"]'), cover: !!c.querySelector('.cover'), title: !!c.querySelector('[data-testid=post-card-title]') })),
  );
  ok(cards.some((c) => c.img), 'Có thẻ kèo hiện ảnh bìa (ảnh nhỏ)');
  ok(cards.every((c) => c.img || !c.cover), 'Thẻ chưa có ảnh không chừa ô ảnh trống');
  ok(cards.every((c) => c.title), 'Mỗi thẻ kèo có tên sân');
  await shot('home');

  // 4. Xóa ảnh bìa
  await page.goto(detailUrl, { waitUntil: 'networkidle0' });
  const [del] = await page.$$('xpath/.//button[@aria-label="Xóa ảnh bìa"]');
  await del.click();
  await page.waitForSelector('.cover-banner .cover--empty', { timeout: 8000 });
  ok(true, 'Xóa ảnh bìa → quay về dải màu mặc định');

  // 5. Điện thoại
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await (await page.$('input[aria-label="Chọn ảnh bìa"]')).uploadFile(path.join(FIX, 'cover.png'));
  ok(!!(await imgLoaded('.cover--banner img')), 'Điện thoại: thêm lại ảnh bìa');
  await shot('m-detail');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok(!overflow, 'Điện thoại: không tràn ngang ở trang chi tiết');
  await page.goto(URL + `/?date=${ymd}`, { waitUntil: 'networkidle0' });
  await shot('m-home');
  await page.goto(URL + '/tai-khoan/ho-so', { waitUntil: 'networkidle0' });
  await shot('m-profile');
  await page.goto(URL + '/keo/moi', { waitUntil: 'networkidle0' });
  await shot('m-new');
  await page.goto(URL + '/tai-khoan', { waitUntil: 'networkidle0' });
  await shot('m-account');

  // 6. Xóa ảnh đại diện
  await page.setViewport({ width: 1366, height: 900 });
  await page.goto(URL + '/tai-khoan/ho-so', { waitUntil: 'networkidle0' });
  const [rm] = await page.$$('xpath/.//button[contains(., "Xóa")]');
  await rm.click();
  await waitText('Đã xóa ảnh đại diện.');
  ok(!(await page.$('[data-testid=user-menu-button] img.avatar')), 'Xóa ảnh đại diện → về chữ cái đầu');

  ok(errors.length === 0, `Không lỗi JS / console${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
})().catch((e) => {
  console.error('[LỖI]', e.message);
  process.exit(1);
});
