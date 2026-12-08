const puppeteer = require('puppeteer-core');
const { URL, CHROME } = require('./lib.cjs');

// ── Tài khoản: đăng ký (có số điện thoại), menu tài khoản, hồ sơ, đổi mật khẩu, đăng xuất / đăng nhập lại ──
// Điện thoại 390 px. Tài khoản tạo mới dùng tên miền @smoke.local (lệnh xuất số liệu nghiên cứu tự loại).

const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);
const EMAIL = `e2e${Date.now()}@smoke.local`;

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const text = () => page.evaluate(() => document.body.innerText);
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  // Phần tử đang hiện (điện thoại có cả nút tài khoản của thanh trên máy tính, đang ẩn)
  const visible = async (sel) => {
    for (let i = 0; i < 25; i += 1) {
      for (const el of await page.$$(sel)) if (await el.evaluate((e) => e.getBoundingClientRect().width > 0)) return el;
      await new Promise((r) => setTimeout(r, 200));
    }
    const found = await page.$$eval(sel, (els) => els.map((e) => `${e.closest('header, nav')?.className ?? '?'}:${e.getBoundingClientRect().width}`));
    throw new Error(`Không thấy ${sel} đang hiện (${found.join(', ') || 'không có phần tử'})`);
  };
  // Cuộn nút gửi ra giữa màn hình rồi mới bấm: trên điện thoại nút có thể nằm dưới thanh tiện ích cố định ở đáy
  const submit = async () => {
    const btn = await page.$('form button[type=submit]');
    await btn.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await btn.click();
  };
  const clearType = async (sel, v) => {
    await page.click(sel, { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type(sel, v);
  };

  // Đăng ký: số điện thoại sai → báo đúng ô; sửa đúng → vào trang chủ
  await page.goto(URL + '/dang-ky', { waitUntil: 'networkidle0' });
  await page.type('#displayName', 'An Đức Mạnh');
  await page.type('#phone', '12345');
  await page.type('#email', EMAIL);
  await page.type('#password', 'CauLong@2026');
  await page.select('#level', 'TB_MINUS');
  await submit();
  await waitText('Số điện thoại di động Việt Nam');
  ok(true, 'Đăng ký với số điện thoại sai → báo lỗi ở ô số điện thoại');
  await clearType('#phone', '0987 654 321');
  await submit();
  await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });
  ok(true, 'Đăng ký thành công → về trang chủ');

  // Menu tài khoản góc phải: chữ cái đầu, email, chỉ Cài đặt + Đăng xuất
  const menu = await visible('[data-testid=user-menu-button]');
  const initial = await menu.evaluate((e) => e.innerText.trim());
  ok(initial.startsWith('M'), `Nút tài khoản hiện chữ cái đầu của tên ("${initial}")`);
  await menu.click();
  const items = await page.$$eval('[data-testid=user-menu-panel] [role=menuitem]', (els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.innerText.trim()));
  ok((await text()).includes(EMAIL) && items.join('|') === 'Cài đặt|Đăng xuất', `Menu tài khoản: email + ${items.join(', ')}`);
  await menu.click();

  // Thanh dưới mặc định (điện thoại)
  const tabs = await page.$$eval('[data-testid=tabbar] [data-testid=tab-label]', (x) => x.map((e) => e.textContent.trim()));
  ok(tabs.join('|') === 'Tìm kèo|Lịch sử|Đăng kèo|Kho cầu|Tổng quan', `Thanh dưới: ${tabs.join(', ')}`);

  // Hồ sơ: số điện thoại đã lưu (chuẩn hóa), đổi trình độ
  await page.goto(URL + '/tai-khoan/ho-so', { waitUntil: 'networkidle0' });
  ok((await page.$eval('#phone', (e) => e.value)) === '0987654321', 'Hồ sơ: số điện thoại đã lưu, bỏ khoảng trắng');
  await page.select('#level', 'KHA');
  await submit();
  await waitText('Đã lưu hồ sơ');
  await page.reload({ waitUntil: 'networkidle0' });
  ok((await page.$eval('#level', (e) => e.value)) === 'KHA', 'Đổi trình độ thành Khá → tải lại vẫn giữ');

  // Đổi mật khẩu: nhập lại không khớp, sai mật khẩu hiện tại, rồi đúng
  await page.goto(URL + '/tai-khoan/doi-mat-khau', { waitUntil: 'networkidle0' });
  await page.type('#currentPassword', 'CauLong@2026');
  await page.type('#newPassword', 'CauLongMoi@2027');
  await page.type('#confirm', 'khac-hoan-toan');
  await submit();
  await waitText('Mật khẩu nhập lại không khớp');
  ok(true, 'Nhập lại mật khẩu không khớp → báo ngay, không gửi lên server');
  await clearType('#confirm', 'CauLongMoi@2027');
  await clearType('#currentPassword', 'sai-mat-khau');
  await submit();
  await waitText('Mật khẩu hiện tại không đúng');
  ok(true, 'Sai mật khẩu hiện tại → "Mật khẩu hiện tại không đúng."');
  await clearType('#currentPassword', 'CauLong@2026');
  await submit();
  await waitText('Đã đổi mật khẩu');
  await page.goto(URL + '/tai-khoan/ho-so', { waitUntil: 'networkidle0' });
  ok((await page.$eval('#email', (e) => e.value)) === EMAIL, 'Đổi mật khẩu thành công và vẫn đăng nhập (token mới được lưu)');

  // Đăng xuất qua menu ở trang chủ, đăng nhập lại bằng mật khẩu mới
  await page.goto(URL + '/', { waitUntil: 'networkidle0' });
  await (await visible('[data-testid=user-menu-button]')).click();
  await (await visible('[data-testid=user-menu-logout]')).click();
  await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid=user-menu-button]'), { timeout: 8000 });
  ok(true, 'Đăng xuất từ menu tài khoản → về trang chủ, không còn nút tài khoản');
  await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
  await page.type('#email', EMAIL);
  await page.type('#password', 'CauLongMoi@2027');
  await submit();
  await page.waitForFunction(() => location.pathname === '/', { timeout: 8000 });
  ok(true, 'Đăng nhập lại bằng mật khẩu mới');

  ok(errors.length === 0, `Không có lỗi JavaScript${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
})().catch((e) => {
  console.log('[LỖI]', e.message);
  process.exit(1);
});
