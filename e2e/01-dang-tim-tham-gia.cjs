const path = require('path');
const puppeteer = require('puppeteer-core');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-first-run'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // 401 của bước "token hết hạn" là cố ý; bỏ qua log mạng của trình duyệt
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on('dialog', (d) => d.accept());
  const text = () => page.evaluate(() => document.body.innerText);
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  const cards = async () => (await page.$$('a[aria-label^="Kèo "]')).length;
  const login = async (email) => {
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.type('#email', email);
    await page.type('#password', 'Demo@123');
    await page.click('button[type=submit]');
    await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });
  };

  await page.goto(URL, { waitUntil: 'networkidle0' });
  const n = await cards();
  ok(n >= 5, `Trang chủ hiện danh sách kèo (${n} kèo)`);

  // Lọc khu vực qua bảng "Bộ lọc" (WBS 4.17)
  await page.click('[data-testid=filter-toggle]');
  await page.waitForSelector('[data-testid=filter-panel]');
  const panel = await page.$('[data-testid=filter-panel]');
  const [areaBtn] = await panel.$$('xpath/.//button[normalize-space(.)="Đống Đa"]');
  await areaBtn.click();
  const [apply] = await panel.$$('xpath/.//button[normalize-space(.)="Áp dụng"]');
  await apply.click();
  await page.waitForFunction(() => location.search.includes('district='), { timeout: 8000 });
  await page.waitForNetworkIdle();
  ok((await cards()) === 1, 'Bộ lọc khu vực Đống Đa → 1 kèo');

  await page.goto(URL + '/keo/moi', { waitUntil: 'networkidle0' });
  ok(page.url().endsWith('/dang-nhap'), 'Chưa đăng nhập mà vào "Đăng kèo" → chuyển tới trang đăng nhập');

  await page.type('#email', 'hung@example.com');
  await page.type('#password', 'sai-mat-khau');
  await page.click('button[type=submit]');
  await waitText('Email hoặc mật khẩu không đúng');
  ok(true, 'Sai mật khẩu → hiện "Email hoặc mật khẩu không đúng."');

  await page.click('#password', { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.type('#password', 'Demo@123');
  await page.click('button[type=submit]');
  await page.waitForFunction(() => location.pathname === '/keo/moi', { timeout: 8000 });
  await waitText('Chi phí dự kiến mỗi người');
  const t0 = await text();
  ok(
    t0.includes('Đăng kèo mới') && !t0.includes('Dán bài') && !(await page.$('#rawText')),
    'Đăng nhập đúng → quay lại đúng trang Đăng kèo (không còn ô dán bài)',
  );
  // Điền tay: 2 nam, 1 nữ
  for (const [sel, val] of [['#slotsMale', '2'], ['#slotsFemale', '1'], ['#slotsAny', '0']]) {
    await page.click(sel, { clickCount: 3 });
    await page.type(sel, val);
  }
  // Nút + / − của ô số chỗ
  // Cuộn phần tử ra giữa màn hình trước khi bấm để thanh nút dính ở đáy form không che
  const tap = async (sel) => {
    await page.$eval(sel, (e) => e.scrollIntoView({ block: 'center' }));
    await page.click(sel);
  };
  await tap('button[aria-label="Thêm một chỗ Chung"]');
  await tap('button[aria-label="Thêm một chỗ Chung"]');
  await tap('button[aria-label="Bớt một chỗ Chung"]');
  ok((await page.$eval('#slotsAny', (e) => e.value)) === '1', 'Nút + / − đổi số chỗ (0 → 2 → 1)');
  await tap('button[aria-label="Bớt một chỗ Chung"]');
  // Dải trình độ (mặc định TB- → TB+): bấm "TB" trong khoảng → thu đầu dưới lên TB
  await tap('[data-testid=level-range] button[aria-label="TB"]');
  const lv = await page.$eval('#levelMin', (e) => e.value) + '-' + (await page.$eval('#levelMax', (e) => e.value));
  ok(lv === 'TB-TB_PLUS', `Dải trình độ cập nhật hai ô chọn: ${lv}`);

  // Đổi sang ngày mai để kèo chắc chắn ở tương lai
  const d = new Date(Date.now() + 86400e3);
  const dd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await page.$eval(
    '#date',
    (e, val) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, val);
      e.dispatchEvent(new Event('input', { bubbles: true }));
    },
    dd,
  );
  await page.type('#courtName', 'Sân E2E Trình Duyệt');
  await page.select('#district', 'Tây Hồ');
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => /\/keo\/[a-f0-9]{24}$/.test(location.pathname), { timeout: 8000 });
  await waitText('Đây là kèo của bạn');
  ok(
    (await text()).includes('Sân E2E Trình Duyệt') && (await text()).includes('Đây là kèo của bạn'),
    'Đăng kèo → chuyển tới trang chi tiết, hiện "Đây là kèo của bạn"',
  );
  const postUrl = page.url();

  // /tai-khoan cũ chuyển về Tổng quan (WBS 4.12)
  await page.goto(URL + '/tai-khoan', { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => location.pathname === '/tong-quan', { timeout: 8000 });
  ok((await text()).includes('Xin chào, Hùng'), 'Đường dẫn /tai-khoan cũ → Tổng quan, chào đúng tên');
  // Đăng xuất qua menu người dùng trên thanh điều hướng
  await page.click('[data-testid=side-rail] [data-testid=user-menu-button]');
  await page.click('[data-testid=side-rail] [data-testid=user-menu-logout]');
  await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });
  ok(!(await text()).includes('hung@example.com'), 'Đăng xuất từ menu người dùng trên thanh điều hướng → về trang chủ');
  await login('minh@example.com');
  await page.goto(postUrl, { waitUntil: 'networkidle0' });
  const [joinBtn] = await page.$$('xpath/.//button[contains(., "Tham gia kèo")]');
  await joinBtn.click();
  await waitText('Rời kèo');
  ok((await text()).includes('Minh'), 'Minh (nam, TB) tham gia → có tên trong danh sách, nút đổi thành "Rời kèo"');

  await page.goto(URL + '/keo-cua-toi', { waitUntil: 'networkidle0' });
  await waitText('Sân E2E Trình Duyệt');
  ok(true, 'Kèo của tôi (tab Đã tham gia) có kèo vừa tham gia');
  await page.goto(postUrl, { waitUntil: 'networkidle0' });
  await waitText('Rời kèo');

  // Giả lập token hết hạn giữa chừng
  await page.evaluate(() => localStorage.setItem('bm-token', 'token-gia'));
  const [leaveBtn] = await page.$$('xpath/.//button[contains(., "Rời kèo")]');
  await leaveBtn.click();
  await waitText('Phiên đăng nhập đã hết hạn');
  ok(true, 'Token hết hạn giữa chừng → tự đăng xuất, hiện "Phiên đăng nhập đã hết hạn"');

  await login('hung@example.com');
  await page.goto(postUrl, { waitUntil: 'networkidle0' });
  const [cancelBtn] = await page.$$('xpath/.//button[contains(., "Hủy kèo")]');
  await cancelBtn.click();
  await waitText('Chủ kèo đã hủy kèo này');
  ok(true, 'Hùng bấm "Hủy kèo" → hiện "Chủ kèo đã hủy kèo này"');

  await page.goto(URL + '/khong-co-trang-nay', { waitUntil: 'networkidle0' });
  await waitText('Không tìm thấy trang');
  ok(true, 'Đường dẫn sai → trang 404');

  ok(errors.length === 0, `Không có lỗi JavaScript${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
})().catch((e) => {
  console.log('[LỖI]', e.message);
  process.exit(1);
});
