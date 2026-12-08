const puppeteer = require('puppeteer-core');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── Chi phí theo từng khoản + thu tiền QR (WBS 4.8.1, 4.8.2) trên giao diện thật ──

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
  // Chuẩn bị qua API: Minh đăng kèo 4 chỗ, Lan và Hùng tham gia
  const minh = await tokenOf('minh');
  const start = new Date(Date.now() + 24 * 3600e3);
  const post = (
    await call(
      'POST',
      '/posts',
      {
        courtName: 'Sân thử chia tiền',
        district: 'Thanh Xuân',
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 2 * 3600e3).toISOString(),
        levelMin: 'YEU',
        levelMax: 'GIOI',
        pricePerPerson: 50000,
        slots: { any: 4 },
      },
      minh,
    )
  ).data;
  for (const name of ['lan', 'hung']) await call('POST', `/posts/${post.id}/join`, null, await tokenOf(name));
  const postUrl = `${URL}/keo/${post.id}`;

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  const text = () => page.evaluate(() => document.body.innerText);
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  const openTab = async (label) => {
    const [b] = await page.$$(`xpath/.//div[@data-testid="detail-tabs"]/button[contains(., "${label}")]`);
    await b.click();
    await page.waitForFunction((l) => document.querySelector('[data-testid=detail-tabs] [aria-selected=true]')?.textContent.includes(l), {}, label);
  };
  const clickText = async (tag, t) => {
    const [el] = await page.$$(`xpath/.//${tag}[contains(., "${t}")]`);
    if (!el) throw new Error(`Không thấy ${tag} "${t}"`);
    await el.click();
  };
  const shot = (name) => page.screenshot({ path: path.join(OUT, `costs-${name}.png`), fullPage: true });
  const login = async (name) => {
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.evaluate(() => localStorage.clear());
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.type('#email', `${name}@example.com`);
    await page.type('#password', 'Demo@123');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });
  };

  // 1. Minh nhập tài khoản nhận tiền
  await login('minh');
  await page.goto(URL + '/tai-khoan/ho-so', { waitUntil: 'networkidle0' });
  await page.select('#bankBin', '970436');
  await page.click('#accountNumber', { clickCount: 3 });
  await page.type('#accountNumber', '0123456789');
  await page.click('#accountName', { clickCount: 3 });
  await page.type('#accountName', 'Nguyễn Văn Minh');
  await clickText('button', 'Lưu tài khoản');
  await waitText('Đã lưu tài khoản nhận tiền');

  // 2. Lan xem trước khi có chi phí: chưa có mã QR
  await login('lan');
  await page.goto(postUrl + '?muc=thanh-toan', { waitUntil: 'networkidle0' });
  await waitText('Chủ kèo chưa nhập chi phí');
  ok(!(await page.$('[data-testid=pay-qr] img')), 'Chưa có khoản chi: người tham gia chưa thấy mã QR, thấy chi phí dự kiến');

  // 3. Minh nhập chi phí: bạn Tuấn (không dùng app); sân 320k tất cả; ăn 300k chỉ Minh, Lan, Tuấn
  await login('minh');
  await page.goto(postUrl + '?muc=chi-phi', { waitUntil: 'networkidle0' });
  await clickText('button', 'Thêm chi phí');
  await page.waitForSelector('form[aria-label="Sửa chi phí"]');
  await page.click('[data-testid=person-tile-add]');
  await page.type('[data-testid=inline-add] input', 'Tuấn');
  await page.click('[data-testid=inline-add] button');
  const tiles = await page.$$eval('[data-testid=person-tile], [data-testid=person-tile-add]', (t) => t.length);
  ok(tiles === 5, `Ô người: Minh, Lan, Hùng, Tuấn + ô Thêm (${tiles})`);
  await page.click('button[aria-label="Thêm tiền sân"]');
  await page.type('#amount-0', '320000');
  await page.click('button[aria-label="Thêm tiền ăn"]');
  ok(await page.$eval('#amount-1', (e) => e === document.activeElement), 'Bấm ô "Ăn" → con trỏ vào ô số tiền khoản mới');
  await page.type('#amount-1', '300000');
  // Khoản ăn đang "Tất cả": bấm Hùng → bỏ Hùng
  const [hungChip] = await page.$$(
    'xpath/(//div[@data-testid="expense-edit"])[2]//button[@data-testid="sharer-chip" and contains(., "Hùng")]',
  );
  await hungChip.click();
  await sleep(200);
  const preview = await page.$eval('[data-testid=due-preview]', (e) => e.innerText);
  ok(
    /Hùng\s*80\.000đ/.test(preview) && /Lan\s*180\.000đ/.test(preview) && /Tuấn\s*180\.000đ/.test(preview),
    'Xem trước: Lan, Tuấn, Minh 180.000đ (sân + ăn); Hùng chỉ đánh 80.000đ',
  );
  await shot('1-sua');
  await clickText('button', 'Lưu chi phí');
  await page.waitForFunction(() => !document.querySelector('form[aria-label="Sửa chi phí"]'), { timeout: 8000 });
  const t1 = await text();
  ok(t1.includes('620.000đ') && t1.includes('Tiền ăn') && t1.includes('Không dùng app'), 'Đã lưu: tổng 620.000đ, có khoản ăn, có bạn không dùng app');
  await openTab('Thanh toán');
  ok((await text()).includes('Đã thu 0/2'), 'Chủ kèo, mục Thanh toán: "Đã thu 0/2 người" (chỉ tính người qua app phải trả)');
  await shot('2-chu-keo');

  // 4. Lan thấy toàn bộ chi phí và mã QR 180.000đ của riêng mình
  await login('lan');
  await page.goto(postUrl + '?muc=chi-phi', { waitUntil: 'networkidle0' });
  await waitText('Mỗi người phải trả');
  const t2 = await text();
  ok(t2.includes('Tiền sân') && t2.includes('Tiền ăn') && t2.includes('Mỗi người phải trả'), 'Lan xem được toàn bộ khoản chi (mục Chi phí)');
  ok(!t2.includes('Sửa chi phí') && !t2.includes('Thêm chi phí'), 'Lan không có nút sửa chi phí');
  await openTab('Thanh toán');
  await page.waitForSelector('[data-testid=pay-qr] img', { timeout: 8000 });
  ok((await page.$eval('[data-testid=pay-amount]', (e) => e.textContent)) === '180.000đ', 'Mã QR của Lan: 180.000đ');
  await shot('3-nguoi-choi');

  // 5. Minh đánh dấu Lan đã trả, rồi thêm tiền nước 40k chia tất cả → Lan còn thiếu 10.000đ
  await login('minh');
  await page.goto(postUrl + '?muc=thanh-toan', { waitUntil: 'networkidle0' });
  const [lanToggle] = await page.$$('xpath/.//li[contains(., "Lan")]//button[@data-testid="paid-toggle"]');
  await lanToggle.click();
  await waitText('Đã thu 1/2');
  await openTab('Chi phí');
  await clickText('button', 'Sửa chi phí');
  await page.click('button[aria-label="Thêm tiền nước"]');
  await page.type('#amount-2', '40000');
  await clickText('button', 'Lưu chi phí');
  await waitText('660.000đ');

  await login('lan');
  await page.goto(postUrl + '?muc=thanh-toan', { waitUntil: 'networkidle0' });
  await waitText('Còn thiếu');
  await page.waitForSelector('[data-testid=pay-qr] img', { timeout: 8000 });
  ok((await page.$eval('[data-testid=pay-amount]', (e) => e.textContent)) === '10.000đ', 'Chi phí tăng sau khi trả: Lan "Còn thiếu" 10.000đ, mã QR 10.000đ');
  await shot('4-con-thieu');

  // 5b. Điện thoại: vuốt trái một khoản → hiện nút Xóa → bấm → khoản biến mất (không lưu)
  await login('minh');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(postUrl + '?muc=chi-phi', { waitUntil: 'networkidle0' });
  await clickText('button', 'Sửa chi phí');
  await page.waitForSelector('form[aria-label="Sửa chi phí"]');
  await page.click('button[aria-label="Thêm tiền cầu"]');
  const before = await page.$$eval('[data-testid=swipe-row]', (r) => r.length);
  const rowEl = (await page.$$('[data-testid=swipe-content]'))[before - 1];
  await rowEl.scrollIntoView();
  const box = await rowEl.boundingBox();
  const y = box.y + box.height - 12; // dòng "x đ / người", không phải ô nhập
  const cdp = await page.createCDPSession();
  const touch = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', box.x + box.width - 60);
  for (let dx = 10; dx <= 140; dx += 10) await touch('touchMove', box.x + box.width - 60 - dx);
  await touch('touchEnd');
  await page.waitForSelector('[data-testid=swipe-row][data-open] [data-testid=swipe-delete]', { timeout: 3000 });
  await shot('5-vuot-xoa');
  await page.click('[data-testid=swipe-row][data-open] [data-testid=swipe-delete]');
  const after = await page.$$eval('[data-testid=swipe-row]', (r) => r.length);
  ok(after === before - 1, `Điện thoại: vuốt trái hiện nút Xóa, bấm thì xóa khoản (${before} → ${after})`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('6-dien-thoai');
  await clickText('button', 'Hủy');
  await page.setViewport({ width: 1366, height: 900 });

  // 6. Khách không thấy chi phí
  await page.evaluate(() => localStorage.clear());
  await page.goto(postUrl, { waitUntil: 'networkidle0' });
  const guest = await text();
  ok(!guest.includes('Chi phí kèo') && !guest.includes('Tiền ăn') && !(await page.$('[data-testid=detail-tabs]')), 'Khách: không thấy chi phí, không có thanh mục');

  ok(errors.length === 0, `Không có lỗi JavaScript${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
})().catch((e) => {
  console.log('[LỖI]', e.message);
  process.exit(1);
});
