const path = require('path');
const puppeteer = require('puppeteer-core');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── US-28: người bị ghi "Không đến" phản hồi; người tham gia báo "Kèo không diễn ra" ──
// Dùng kèo mẫu "Sân Tây Hồ" đã diễn ra 2 ngày trước (chủ kèo Minh; Lan, Hùng tham gia).

const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);
const call = async (method, p, body, token) => {
  const res = await fetch(API + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return res.json();
};
const tokenOf = async (n) => (await call('POST', '/auth/login', { email: `${n}@example.com`, password: 'Demo@123' })).data.token;

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const errors = [];
  const open = async (name, viewport) => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport(viewport);
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.type('#email', `${name}@example.com`);
    await page.type('#password', 'Demo@123');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => location.pathname === '/');
    return page;
  };
  const MOBILE = { width: 390, height: 844, isMobile: true, hasTouch: true };
  const DESK = { width: 1366, height: 900 };
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `12-${n}.png`), fullPage: true });
  const text = (p) => p.evaluate(() => document.body.innerText);
  const waitText = (p, t) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  // Bấm nút theo chữ, cuộn ra giữa màn hình trước (thanh dính ở đáy có thể che)
  const tap = async (p, label) => {
    const btn = await p.waitForSelector(`xpath/.//button[normalize-space(.)="${label}"]`, { timeout: 8000 });
    await btn.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await btn.click();
  };

  try {
    const minhTok = await tokenOf('minh');
    const authored = (await call('GET', '/users/me/posts', null, minhTok)).data.authored;
    const postId = authored.find((p) => p.courtName === 'Sân Tây Hồ').id;

    // 1. Chủ kèo ghi Hùng vắng
    const minh = await open('minh', DESK);
    await minh.goto(`${URL}/keo/${postId}?muc=chi-phi`, { waitUntil: 'networkidle0' });
    await minh.waitForSelector('[aria-label="Điểm danh"]');
    const hungBox = await minh.waitForSelector('xpath/.//section[@aria-label="Điểm danh"]//label[contains(., "Hùng")]//input');
    await hungBox.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await hungBox.click();
    await tap(minh, 'Lưu điểm danh');
    await waitText(minh, 'Đã lưu điểm danh.');
    ok(true, 'Chủ kèo bỏ tích Hùng, lưu điểm danh');

    // 2. Hùng (điện thoại) thấy mình bị ghi vắng, phản hồi; trống lý do thì báo lỗi
    const hung = await open('hung', MOBILE);
    await hung.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await hung.waitForSelector('[data-testid=after-game]');
    ok((await text(hung)).includes('Chủ kèo ghi bạn không đến buổi này.'), 'Hùng thấy "Chủ kèo ghi bạn không đến buổi này." ở mục Thông tin');
    await tap(hung, 'Phản hồi');
    await tap(hung, 'Gửi phản hồi');
    await waitText(hung, 'Hãy ghi ngắn lý do.');
    ok(true, 'Gửi phản hồi trống → "Hãy ghi ngắn lý do."');
    await hung.type('#after-game-note', 'Tôi có đến, chỉ muộn 15 phút');
    await shot(hung, 'phan-hoi');
    await tap(hung, 'Gửi phản hồi');
    await hung.waitForSelector('[data-testid=dispute-sent]');
    const sent = await hung.$eval('[data-testid=dispute-sent]', (e) => e.innerText);
    ok(sent.includes('Tôi có đến, chỉ muộn 15 phút') && !(await text(hung)).includes('Gửi phản hồi'), 'Đã gửi phản hồi: hiện nội dung, không còn nút gửi lại');

    // 3. Hùng báo kèo không diễn ra (ghi chú không bắt buộc)
    await tap(hung, 'Kèo không diễn ra?');
    await waitText(hung, 'Chủ kèo không biết ai đã báo.');
    await tap(hung, 'Gửi báo cáo');
    await hung.waitForSelector('[data-testid=not-happened-sent]');
    ok(!(await text(hung)).includes('Kèo không diễn ra?'), 'Báo "Kèo không diễn ra" một lần, sau đó chỉ còn dòng xác nhận');
    await shot(hung, 'sau-buoi-choi');
    const over = await hung.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!over, 'Không tràn ngang ở 390 px');

    // 4. Chủ kèo thấy nhãn "Có phản hồi", không thấy nội dung, không thấy ai báo kèo không diễn ra
    await minh.goto(`${URL}/keo/${postId}?muc=chi-phi`, { waitUntil: 'networkidle0' });
    await minh.waitForSelector('[data-testid=dispute-badge]');
    const hostText = await text(minh);
    ok(!hostText.includes('muộn 15 phút') && !/không diễn ra/i.test(hostText), 'Chủ kèo thấy nhãn "Có phản hồi", không thấy nội dung phản hồi và báo cáo');
    await minh.goto(`${URL}/keo/${postId}?muc=nhom`, { waitUntil: 'networkidle0' });
    await waitText(minh, 'vắng (có phản hồi)');
    ok(true, 'Mục Nhóm của chủ kèo: "Hùng … vắng (có phản hồi)"');
    await shot(minh, 'chu-keo');

    // 5. Lan (người tham gia khác) không thấy gì của Hùng, vẫn có nút báo kèo không diễn ra
    const lan = await open('lan', MOBILE);
    await lan.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await lan.waitForSelector('[data-testid=after-game]');
    const lanText = await text(lan);
    ok(lanText.includes('Kèo không diễn ra?') && !lanText.includes('muộn 15 phút') && !lanText.includes('có phản hồi'), 'Lan chỉ thấy nút "Kèo không diễn ra?", không thấy phản hồi của Hùng');
  } catch (e) {
    ok(false, `Dừng giữa chừng: ${e.message}`);
  }
  ok(errors.length === 0, `Không có lỗi console${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await browser.close();
})();
