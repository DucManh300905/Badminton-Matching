const path = require('path');
const puppeteer = require('puppeteer-core');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── US-21: người cùng kèo đánh giá trình độ của nhau sau buổi chơi ──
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
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `14-${n}.png`), fullPage: true });
  const text = (p) => p.evaluate(() => document.body.innerText);
  const waitText = (p, t) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  // Bấm theo chữ, cuộn ra giữa màn hình trước (thanh dính ở đáy có thể che)
  const tap = async (p, label, tag = 'button') => {
    const el = await p.waitForSelector(`xpath/.//${tag}[normalize-space(.)="${label}"]`, { timeout: 8000 });
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await el.click();
  };

  try {
    const minhTok = await tokenOf('minh');
    const postId = (await call('GET', '/users/me/posts', null, minhTok)).data.authored.find((p) => p.courtName === 'Sân Tây Hồ').id;

    // 1. Lan (điện thoại) thấy thẻ đánh giá với chủ kèo Minh và Hùng, chưa chọn gì thì chưa lưu được
    const lan = await open('lan', MOBILE);
    await lan.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await lan.waitForSelector('[data-testid=level-rating]');
    const card = await lan.$eval('[data-testid=level-rating]', (e) => e.innerText);
    ok(card.includes('Minh') && card.includes('Chủ kèo') && card.includes('Hùng') && !card.includes('Lan'), 'Thẻ "Đánh giá trình độ": Minh (chủ kèo) và Hùng, không có chính mình');
    const disabled = await lan.$eval('[data-testid=level-rating] .btn--primary', (b) => b.disabled);
    ok(disabled, 'Chưa chọn gì: nút "Lưu đánh giá" bị khóa');

    // 2. Chấm Minh "Đúng trình độ", Hùng "Cao hơn", lưu
    const pick = async (name, label) => {
      const el = await lan.waitForSelector(`xpath/.//fieldset[legend[normalize-space(.)="Trình độ của ${name}"]]//label[normalize-space(.)="${label}"]`);
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await el.click();
    };
    await pick('Minh', 'Đúng trình độ');
    await pick('Hùng', 'Cao hơn');
    await shot(lan, 'danh-gia');
    await tap(lan, 'Lưu đánh giá');
    await waitText(lan, 'Đã lưu đánh giá.');
    ok(true, 'Lưu đánh giá → "Đã lưu đánh giá."');

    // 3. Mở lại: vẫn giữ lựa chọn; sửa Hùng thành "Đúng trình độ" được
    await lan.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await lan.waitForSelector('[data-testid=level-rating]');
    const kept = await lan.$$eval('[data-testid=level-rating] .chip--on', (els) => els.map((e) => e.innerText.trim()));
    ok(kept.join(',') === 'Đúng trình độ,Cao hơn', 'Mở lại trang vẫn thấy lựa chọn đã lưu');
    await pick('Hùng', 'Đúng trình độ');
    await tap(lan, 'Lưu đánh giá');
    await waitText(lan, 'Đã lưu đánh giá.');
    const over = await lan.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!over, 'Không tràn ngang ở 390 px');

    // 4. Hùng không thấy Lan đã chấm mình thế nào
    const hung = await open('hung', MOBILE);
    await hung.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await hung.waitForSelector('[data-testid=level-rating]');
    const hungOn = await hung.$$eval('[data-testid=level-rating] .chip--on', (els) => els.length);
    ok(hungOn === 0 && !(await text(hung)).includes('Người cùng chơi đánh giá'), 'Hùng chưa chấm ai, không thấy ai chấm mình (chưa đủ 3 lượt nên chưa có kết quả)');

    // 5. Chủ kèo cũng chấm được người tham gia
    const minh = await open('minh', DESK);
    await minh.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await minh.waitForSelector('[data-testid=level-rating]');
    const hostCard = await minh.$eval('[data-testid=level-rating]', (e) => e.innerText);
    ok(hostCard.includes('Lan') && hostCard.includes('Hùng') && !hostCard.includes('Chủ kèo ·'), 'Chủ kèo chấm được Lan và Hùng');
    await shot(minh, 'chu-keo');
  } catch (e) {
    ok(false, `Dừng giữa chừng: ${e.message}`);
  }
  ok(errors.length === 0, `Không có lỗi console${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await browser.close();
})();
