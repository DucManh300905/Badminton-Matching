const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── Kho cầu + khoản cầu theo số quả + ảnh bill + hóa đơn PDF (WBS 4.10, 4.11) trên giao diện thật ──

const FIX = path.join(__dirname, 'fixtures');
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
const tokenOf = async (name) =>
  (await call('POST', '/auth/login', { email: `${name}@example.com`, password: 'Demo@123' })).data.token;

(async () => {
  const minh = await tokenOf('minh');
  // Dọn kho cầu cũ của Minh (chạy lại nhiều lần)
  for (const s of (await call('GET', '/shuttles', null, minh)).data) await call('DELETE', `/shuttles/${s.id}`, null, minh);
  const start = new Date(Date.now() + 26 * 3600e3);
  const post = (
    await call(
      'POST',
      '/posts',
      {
        courtName: 'Sân thử kho cầu',
        district: 'Cầu Giấy',
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 2 * 3600e3).toISOString(),
        levelMin: 'YEU',
        levelMax: 'GIOI',
        pricePerPerson: 60000,
        slots: { any: 3 },
      },
      minh,
    )
  ).data;
  await call('POST', `/posts/${post.id}/join`, null, await tokenOf('lan'));
  const postUrl = `${URL}/keo/${post.id}`;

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
  const text = () => page.evaluate(() => document.body.innerText);
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  const clickText = async (tag, t) => {
    const [el] = await page.$$(`xpath/.//${tag}[contains(., "${t}")]`);
    if (!el) throw new Error(`Không thấy ${tag} "${t}"`);
    await el.click();
  };
  const shot = (name) => page.screenshot({ path: path.join(OUT, `stock-${name}.png`), fullPage: true });
  const login = async (name) => {
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.evaluate(() => localStorage.clear());
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.type('#email', `${name}@example.com`);
    await page.type('#password', 'Demo@123');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });
  };
  const level = () => page.$eval('[data-testid=stock-level]', (e) => [Number(e.getAttribute('aria-valuenow')), Number(e.getAttribute('aria-valuemax')), e.className]);

  // 1. Kho cầu: thêm loại cầu bằng nút chọn nhanh
  await login('minh');
  await page.goto(URL + '/kho-cau', { waitUntil: 'networkidle0' });
  await waitText('Kho chưa có cầu');
  ok(!!(await page.$('a[href="/kho-cau"]')), 'Có mục "Kho cầu" trong menu tài khoản');
  await clickText('button', 'Thêm loại cầu');
  await page.type('#new-name', 'Thành Công 77');
  await clickText('button', '24 quả');
  ok((await page.$eval('#new-qty', (e) => e.value)) === '24', 'Bấm "24 quả" → ô số quả = 24');
  await page.type('#new-total', '560000');
  await waitText('23.333đ mỗi quả');
  ok(true, 'Xem trước giá mỗi quả: 560.000đ / 24 = 23.333đ');
  await shot('1-them');
  await clickText('button', 'Thêm vào kho');
  await waitText('23.333đ / quả');
  ok(JSON.stringify((await level()).slice(0, 2)) === '[24,24]', 'Thanh mức cầu đầy: 24 / 24');

  // Nhập thêm 12 quả giá 300.000đ, kèm tự nhập
  await clickText('button', 'Nhập thêm');
  const restockQty = await page.$('input[id^="restock-"][id$="-qty"]');
  await restockQty.click({ clickCount: 3 });
  await restockQty.type('12');
  await page.type('input[id^="restock-"][id$="-total"]', '300000');
  await page.click('[data-testid=shuttle-card] form button[type=submit]');
  await waitText('23.889đ / quả');
  ok(JSON.stringify((await level()).slice(0, 2)) === '[36,36]', 'Nhập thêm 12 (tự nhập): 36 quả, giá bình quân 23.889đ, thanh về 100%');

  // 2. Khoản cầu theo số quả: chọn trong kho, 30 quả
  await page.goto(postUrl + '?muc=chi-phi', { waitUntil: 'networkidle0' });
  await clickText('button', 'Thêm chi phí');
  await page.waitForSelector('form[aria-label="Sửa chi phí"]');
  await page.click('button[aria-label="Thêm tiền cầu"]');
  await page.waitForSelector('#qty-0');
  ok(await page.$eval('#qty-0', (e) => e === document.activeElement), 'Bấm ô "Cầu" → con trỏ vào ô số quả');
  const opt = await page.$eval('#shuttle-0', (e) => e.options[e.selectedIndex].text);
  ok(opt.startsWith('Thành Công 77'), `Tự chọn loại cầu trong kho: "${opt}"`);
  await page.type('#qty-0', '30');
  await waitText('30 quả × 23.889đ = 717.000đ');
  ok(true, 'Tự tính: 30 quả × 23.889đ = 717.000đ (làm tròn lên 1.000đ)');
  await shot('2-khoan-cau');
  await clickText('button', 'Lưu chi phí');
  await page.waitForFunction(() => !document.querySelector('form[aria-label="Sửa chi phí"]'), { timeout: 8000 });
  ok((await text()).includes('Thành Công 77 · 30 quả × 23.889đ'), 'Thẻ chi phí ghi rõ loại cầu và số quả × giá');
  const st1 = (await call('GET', '/shuttles', null, minh)).data[0];
  ok(st1.quantity === 6, `Kho tự trừ: 36 → ${st1.quantity}`);

  // Sửa lên 40 quả: kho (6 + 30 đã trừ = 36) không đủ → cảnh báo nhỏ, vẫn lưu
  await clickText('button', 'Sửa chi phí');
  await page.waitForSelector('#qty-0');
  await page.click('#qty-0', { clickCount: 3 });
  await page.type('#qty-0', '40');
  await waitText('Kho chỉ còn 36 quả');
  ok(true, 'Vượt kho → cảnh báo "Kho chỉ còn 36 quả", không chặn');
  await clickText('button', 'Lưu chi phí');
  await page.waitForFunction(() => !document.querySelector('form[aria-label="Sửa chi phí"]'), { timeout: 8000 });
  const st2 = (await call('GET', '/shuttles', null, minh)).data[0];
  ok(st2.quantity === 0, `Vẫn lưu được, kho dừng ở 0 (${st2.quantity})`);
  await page.goto(URL + '/kho-cau', { waitUntil: 'networkidle0' });
  ok((await level())[2].includes('stock-level--low') && (await text()).includes('Đã hết cầu'), 'Thanh mức cầu đỏ, "Đã hết cầu"');
  await shot('3-kho-het');

  // 3. Ảnh bill: chủ kèo tải 2 ảnh một lần
  await page.goto(postUrl + '?muc=chi-phi', { waitUntil: 'networkidle0' });
  const billInput = await page.$('input[aria-label="Chọn ảnh bill"]');
  await billInput.uploadFile(path.join(FIX, 'cover.png'), path.join(FIX, 'avatar.jpg'));
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=bill-thumb] img').length === 2, { timeout: 15000 });
  ok(true, 'Tải 2 ảnh bill cùng lúc → 2 ảnh');
  await page.click('[data-testid=bill-thumb]');
  await page.waitForSelector('[data-testid=lightbox] img');
  await page.keyboard.press('Escape');
  ok(!(await page.$('[data-testid=lightbox]')), 'Bấm ảnh → xem lớn; Esc để đóng');
  await shot('4-bill');

  // 4. Người chơi: xem bill, không có nút thêm; xuất hóa đơn
  await login('lan');
  await page.goto(postUrl + '?muc=chi-phi', { waitUntil: 'networkidle0' });
  const thumbs = await page.$$eval('[data-testid=bill-thumb] img', (x) => x.length);
  ok(thumbs === 2 && !(await page.$('input[aria-label="Chọn ảnh bill"]')), 'Người chơi thấy 2 ảnh bill, không có nút thêm ảnh');
  await clickText('a', 'Xuất hóa đơn');
  await page.waitForSelector('[data-testid=invoice]');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=invoice] img')].every((i) => i.complete && i.naturalWidth > 0));
  const inv = await page.$eval('[data-testid=invoice]', (e) => e.innerText);
  ok(
    inv.includes('40 quả × 23.889đ') && inv.includes('956.000đ') && inv.includes('Mỗi người phải trả') && inv.includes('Ảnh bill (2)'),
    'Hóa đơn: khoản cầu 40 quả × 23.889đ = 956.000đ, phần mỗi người, 2 ảnh bill',
  );
  ok((await page.title()).startsWith('Hoa-don-San-thu-kho-cau'), `Tên file PDF gợi ý: ${await page.title()}`);
  await shot('5-hoa-don');
  await page.emulateMediaType('print');
  await page.screenshot({ path: path.join(OUT, 'stock-6-ban-in.png'), fullPage: true });
  const hidden = await page.evaluate(() =>
    ['[data-testid=side-rail]', '[data-testid=invoice-toolbar]', '.page-header'].every((s) => !document.querySelector(s) || getComputedStyle(document.querySelector(s)).display === 'none'),
  );
  ok(hidden, 'Bản in chỉ còn tờ hóa đơn (ẩn thanh điều hướng, nút)');
  const pdf = path.join(OUT, 'hoa-don.pdf');
  await page.pdf({ path: pdf, format: 'A4', printBackground: true });
  const size = fs.statSync(pdf).size;
  ok(size > 20_000, `Tạo được PDF bằng chức năng in của Chrome (${Math.round(size / 1024)} KB)`);
  await page.emulateMediaType('screen');

  // 5. Điện thoại
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await login('minh');
  await page.goto(URL + '/kho-cau', { waitUntil: 'networkidle0' });
  await shot('m-kho');
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await page.goto(postUrl + '?muc=chi-phi', { waitUntil: 'networkidle0' });
  await clickText('button', 'Sửa chi phí');
  await page.waitForSelector('#qty-0');
  await shot('m-sua');
  overflow ||= await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await clickText('button', 'Hủy');
  await page.goto(`${postUrl}/hoa-don`, { waitUntil: 'networkidle0' });
  await shot('m-hoa-don');
  overflow ||= await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok(!overflow, 'Điện thoại 390 px: kho cầu, sửa chi phí, hóa đơn không cuộn ngang');

  // 6. Khách không xem được hóa đơn
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${postUrl}/hoa-don`, { waitUntil: 'networkidle0' });
  ok(page.url().includes('/dang-nhap'), 'Khách mở link hóa đơn → chuyển sang đăng nhập');

  ok(errors.length === 0, `Không lỗi JS / console${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
})().catch((e) => {
  console.log('[LỖI]', e.message);
  process.exit(1);
});
