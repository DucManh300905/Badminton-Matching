const puppeteer = require('puppeteer-core');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── Tổng quan, nút tài khoản góc phải, Cài đặt (sáng / tối, thanh dưới) — WBS 4.12 ──

const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);

const call = async (method, p, body, token) => {
  const res = await fetch(API + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return res.json();
};

(async () => {
  const minh = (await call('POST', '/auth/login', { email: 'minh@example.com', password: 'Demo@123' })).data.token;
  await call('PUT', '/users/me/tab-bar', { items: null }, minh);
  const anyPost = (await call('GET', '/posts')).data[0];

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  const mobile = () => page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const desktop = () => page.setViewport({ width: 1366, height: 900 });
  const shot = (name) => page.screenshot({ path: path.join(OUT, `412-${name}.png`), fullPage: true });
  const go = (p) => page.goto(URL + p, { waitUntil: 'networkidle0' });
  const tabs = () => page.$$eval('[data-testid=tabbar] [data-testid=tab-label]', (x) => x.map((e) => e.textContent));
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const bodyBg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  const clickText = async (tag, t) => {
    const [el] = await page.$$(`xpath/.//${tag}[contains(., "${t}")]`);
    if (!el) throw new Error(`Không thấy ${tag} "${t}"`);
    // Đưa ra giữa màn hình: tránh thanh tab cố định ở đáy che mất (điện thoại)
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await el.click();
  };
  let wide = false;

  // 1. Khách, điện thoại
  await mobile();
  await go('/');
  await page.evaluate(() => localStorage.clear());
  await go('/');
  ok(JSON.stringify(await tabs()) === JSON.stringify(['Tìm kèo', 'Lịch sử', 'Đăng kèo', 'Kho cầu', 'Tổng quan']), `Thanh dưới: ${(await tabs()).join(', ')}`);
  ok(!!(await page.$('[data-testid=header-account] a[href="/dang-nhap"]')), 'Khách: nút "Đăng nhập" ở góc phải trang chủ');
  await page.click('[data-testid=tabbar] a[href="/tong-quan"]');
  await page.waitForSelector('[data-testid=feature-tile]');
  ok((await page.$$('[data-testid=feature-tile]')).length === 5 && !(await page.$('[data-testid=mini-stats]')), 'Tổng quan (khách): 5 tiện ích (gồm Hồ sơ cá nhân, WBS 4.16), không có số liệu cá nhân');
  await page.type('[data-testid=feature-search] input', 'kho cau');
  const found = await page.$$eval('[data-testid=feature-tile-label]', (x) => x.map((e) => e.textContent));
  ok(found.length === 1 && found[0] === 'Kho cầu', 'Tìm "kho cau" (không dấu) → Kho cầu');
  await page.click('[data-testid=feature-tile]');
  await page.waitForFunction(() => location.pathname === '/dang-nhap');
  ok(true, 'Khách bấm tiện ích cần đăng nhập → trang Đăng nhập');

  // 2. Đăng nhập → quay lại Kho cầu; nút tài khoản góc phải
  await page.type('#email', 'minh@example.com');
  await page.type('#password', 'Demo@123');
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => location.pathname === '/kho-cau', { timeout: 8000 });
  ok(true, 'Đăng nhập xong quay lại đúng Kho cầu');
  await page.waitForSelector('[aria-current=page] [data-testid=tab-label]');
  ok((await page.$eval('[aria-current=page] [data-testid=tab-label]', (e) => e.textContent)) === 'Kho cầu', 'Kho cầu có trên thanh mặc định → sáng ô "Kho cầu"');
  await go('/lich-su');
  const btn = await page.$('[data-testid=header-account] [data-testid=user-menu-button]');
  const box = await btn.boundingBox();
  ok(box.x + box.width > 350 && box.y < 60, `Nút tài khoản ở góc phải trên cùng (x=${Math.round(box.x)}, y=${Math.round(box.y)})`);
  await btn.click();
  const items = await page.$$eval('[data-testid=user-menu-panel] [role=menuitem]', (x) => x.map((e) => e.textContent.trim()));
  ok(JSON.stringify(items) === JSON.stringify(['Cài đặt', 'Đăng xuất']), `Menu tài khoản chỉ có: ${items.join(', ')}`);
  await shot('m-menu');
  await page.click('[data-testid=header-account] [data-testid=user-menu-panel] a[href="/tai-khoan/cai-dat"]');
  await page.waitForFunction(() => location.pathname === '/tai-khoan/cai-dat');
  ok(true, 'Bấm Cài đặt → /tai-khoan/cai-dat');
  await go('/tong-quan');
  ok(!!(await page.$('[data-testid=mini-stats]')), 'Tổng quan (đã đăng nhập): có hàng số liệu nhỏ');
  wide ||= await overflow();
  await shot('m-tong-quan');

  // 3. Tiện ích: đưa Kho cầu lên trước
  await go('/tai-khoan/cai-dat');
  await shot('m-cai-dat');
  const toggle = async (label, want) => {
    await clickText('button[@role="checkbox"]', label);
    await page.waitForFunction(
      (l, w) => [...document.querySelectorAll('[data-testid=tab-picker-toggle]')].some((e) => e.textContent.includes(l) && e.getAttribute('aria-checked') === w),
      { timeout: 3000 },
      label,
      want,
    );
  };
  await page.evaluate(() => window.scrollTo(0, 0));
  // Chỉ còn 3 tiện ích (Tìm kèo, Lịch sử, Kho cầu): kiểm tra đổi thứ tự
  const up = await page.$('button[aria-label="Đưa Kho cầu lên trước"]');
  await up.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await up.click();
  await clickText('button', 'Lưu tiện ích');
  await page.waitForFunction(() => document.body.innerText.includes('Đã lưu tiện ích.'));
  const t1 = await tabs();
  ok(JSON.stringify(t1) === JSON.stringify(['Tìm kèo', 'Kho cầu', 'Đăng kèo', 'Lịch sử', 'Tổng quan']), `Thanh dưới sau khi chọn: ${t1.join(', ')}`);
  const me = (await call('GET', '/users/me', null, minh)).data;
  ok(JSON.stringify(me.tabBar) === JSON.stringify(['search', 'shuttles', 'mine']), `Lưu theo tài khoản: ${me.tabBar}`);
  await page.reload({ waitUntil: 'networkidle0' });
  ok(JSON.stringify(await tabs()) === JSON.stringify(t1), 'Tải lại trang vẫn giữ thanh dưới');
  await go('/kho-cau');
  await page.waitForSelector('[aria-current=page] [data-testid=tab-label]');
  ok((await page.$eval('[aria-current=page] [data-testid=tab-label]', (e) => e.textContent)) === 'Kho cầu', 'Đang ở Kho cầu → ô "Kho cầu" sáng');

  // 4. Chế độ tối
  await go('/tai-khoan/cai-dat');
  const lightBg = await bodyBg();
  await clickText('button[@role="radio"]', 'Tối');
  ok((await theme()) === 'dark' && (await bodyBg()) !== lightBg, `Bấm "Tối" → đổi ngay (nền ${await bodyBg()})`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  ok((await theme()) === 'dark', 'Tải lại: vẫn tối ngay từ đầu (không nháy trắng)');
  await page.waitForNetworkIdle();
  await shot('m-cai-dat-toi');
  for (const p of ['/', '/tong-quan', '/kho-cau', '/lich-su', `/keo/${anyPost.id}`]) {
    await go(p);
    wide ||= await overflow();
    await shot(`m-toi${p.replace(/\//g, '-') || '-home'}`);
  }
  // In hóa đơn khi đang tối: nền trắng
  const own = (await call('GET', '/users/me/posts', null, minh)).data.authored[0];
  await go(`/keo/${own.id}/hoa-don`);
  await page.emulateMediaType('print');
  const printBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok(printBg === 'rgb(255, 255, 255)', `Đang tối nhưng bản in hóa đơn nền trắng (${printBg})`);
  await page.emulateMediaType('screen');

  // Theo máy
  await go('/tai-khoan/cai-dat');
  await clickText('button[@role="radio"]', 'Theo máy');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.reload({ waitUntil: 'networkidle0' });
  ok((await theme()) === 'light', 'Theo máy + máy đang sáng → sáng');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', { timeout: 3000 });
  ok(true, 'Theo máy: máy đổi sang tối → trang đổi ngay, không cần tải lại');

  // 5. Máy tính (đang tối theo máy)
  await desktop();
  await go('/tai-khoan/ho-so');
  const navLinks = await page.$$eval('[data-testid=rail-link]', (x) => x.map((e) => e.textContent));
  ok(JSON.stringify(navLinks) === JSON.stringify(['Tìm kèo', 'Lịch sử', 'Kho cầu', 'Tổng quan']), `Thanh trái: ${navLinks.join(', ')}`);
  ok(!(await page.$('[data-testid=side-rail] [aria-current=page]')) && !(await page.$('[data-testid=tabbar]').then((t) => t && t.boundingBox())), 'Máy tính: ở Hồ sơ không mục nào sáng, không có thanh dưới');
  await shot('d-ho-so-toi');
  await page.click('[data-testid=side-rail] [data-testid=user-menu-button]');
  const dItems = await page.$$eval('[data-testid=side-rail] [data-testid=user-menu-panel] [role=menuitem]', (x) => x.map((e) => e.textContent.trim()));
  ok(JSON.stringify(dItems) === JSON.stringify(['Cài đặt', 'Đăng xuất']), `Máy tính, menu tài khoản: ${dItems.join(', ')}`);
  await go('/tai-khoan');
  ok(page.url().endsWith('/tong-quan'), 'Đường dẫn cũ /tai-khoan → chuyển sang /tong-quan');
  await shot('d-tong-quan-toi');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await go('/tong-quan');
  await shot('d-tong-quan-sang');

  // 6. Khôi phục mặc định thanh dưới
  await mobile();
  await go('/tai-khoan/cai-dat');
  await clickText('button', 'Khôi phục mặc định');
  await page.waitForFunction(() => document.body.innerText.includes('Đã khôi phục'));
  ok(JSON.stringify(await tabs()) === JSON.stringify(['Tìm kèo', 'Lịch sử', 'Đăng kèo', 'Kho cầu', 'Tổng quan']), 'Khôi phục mặc định thanh dưới');

  ok(!wide, 'Điện thoại 390 px: không trang nào cuộn ngang (sáng và tối)');
  ok(errors.length === 0, `Không lỗi JS / console${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await page.evaluate(() => localStorage.clear());
  await browser.close();
})().catch((e) => {
  console.log('[LỖI]', e.message);
  process.exit(1);
});
