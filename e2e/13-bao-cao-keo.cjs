const path = require('path');
const puppeteer = require('puppeteer-core');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── US-25: báo cáo kèo có dấu hiệu giả; đủ 3 người khác nhau thì kèo tạm ẩn (BR-20) ──
// Dùng kèo mẫu "Sân Hoàng Mai Sport" (chủ kèo Thu, ngày mai). Lan báo trên giao diện, Minh và Hùng báo qua API.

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
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `13-${n}.png`), fullPage: true });
  const text = (p) => p.evaluate(() => document.body.innerText);
  const waitText = (p, t) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  // Bấm theo chữ, cuộn ra giữa màn hình trước (thanh dính ở đáy có thể che)
  const tap = async (p, label, tag = 'button') => {
    const el = await p.waitForSelector(`xpath/.//${tag}[normalize-space(.)="${label}"]`, { timeout: 8000 });
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await el.click();
  };
  const listed = async (id) => (await call('GET', '/posts')).data.some((p) => p.id === id);

  try {
    const thuTok = await tokenOf('thu');
    const postId = (await call('GET', '/users/me/posts', null, thuTok)).data.authored.find((p) => p.courtName === 'Sân Hoàng Mai Sport').id;

    // 1. Lan (điện thoại) mở báo cáo; chưa chọn lý do thì báo lỗi
    const lan = await open('lan', MOBILE);
    await lan.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await tap(lan, 'Báo cáo kèo này');
    await lan.waitForSelector('[data-testid=report-post]');
    await tap(lan, 'Gửi báo cáo');
    await waitText(lan, 'Hãy chọn lý do.');
    ok(true, 'Gửi báo cáo khi chưa chọn lý do → "Hãy chọn lý do."');

    // 2. Chọn "Lừa đảo, thu tiền trước", ghi chú, gửi
    await tap(lan, 'Lừa đảo, thu tiền trước', 'label');
    await lan.type('#report-note', 'Nhắn riêng đòi chuyển cọc trước');
    await shot(lan, 'bao-cao');
    await tap(lan, 'Gửi báo cáo');
    await lan.waitForSelector('[data-testid=report-sent]');
    const sent = await lan.$eval('[data-testid=report-sent]', (e) => e.innerText);
    ok(sent.includes('Lừa đảo, thu tiền trước') && !(await text(lan)).includes('Báo cáo kèo này'), 'Đã báo cáo: hiện lý do, không còn nút báo cáo');
    ok(await listed(postId), 'Mới 1 người báo: kèo vẫn ở danh sách');

    // 3. Minh và Hùng báo thêm → đủ 3 người, kèo tạm ẩn
    const again = await call('POST', `/posts/${postId}/report`, { reason: 'fake' }, await tokenOf('lan'));
    ok(again.code === 'ALREADY_REPORTED', 'Lan báo lần hai → ALREADY_REPORTED');
    await call('POST', `/posts/${postId}/report`, { reason: 'fake' }, await tokenOf('minh'));
    const third = await call('POST', `/posts/${postId}/report`, { reason: 'wrong_info' }, await tokenOf('hung'));
    ok(third.data?.hidden === true && !(await listed(postId)), 'Người thứ 3 báo → kèo tạm ẩn, không còn trong danh sách');

    // 4. Lan mở lại: thấy thông báo tạm ẩn, nút tham gia bị khóa
    await lan.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await lan.waitForSelector('[data-testid=hidden-notice]');
    const joinBtn = await lan.$eval('.action-bar button', (b) => ({ text: b.innerText.trim(), disabled: b.disabled }));
    ok(joinBtn.text === 'Đang tạm ẩn' && joinBtn.disabled, 'Người chưa tham gia: nút "Đang tạm ẩn" bị khóa');
    await shot(lan, 'tam-an');
    const over = await lan.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!over, 'Không tràn ngang ở 390 px');

    // 5. Chủ kèo Thu thấy kèo đang tạm ẩn, không thấy ai báo cáo, không có nút báo cáo kèo của mình
    const thu = await open('thu', DESK);
    await thu.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await thu.waitForSelector('[data-testid=hidden-notice]');
    const hostText = await text(thu);
    ok(
      !hostText.includes('Báo cáo kèo này') && !hostText.includes('cọc trước') && !hostText.includes('Lừa đảo'),
      'Chủ kèo thấy thông báo tạm ẩn, không thấy người báo, lý do hay nút báo cáo'
    );
    await shot(thu, 'chu-keo');
  } catch (e) {
    ok(false, `Dừng giữa chừng: ${e.message}`);
  }
  ok(errors.length === 0, `Không có lỗi console${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await browser.close();
})();
