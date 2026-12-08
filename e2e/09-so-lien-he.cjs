const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── WBS 4.16: số liên hệ của kèo, nhắc thêm số khi tham gia, chat riêng, Lịch sử, hóa đơn, Tổng quan ──

const SHOTS = path.join(OUT);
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
const tokenOf = async (n) => (await call('POST', '/auth/login', { email: `${n}@example.com`, password: 'Demo@123' })).data.token;

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const errors = [];
  const open = async (name, viewport) => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport(viewport);
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    // 400 của Thu: cố ý nhập số sai ở hộp mời
    page.on('console', (m) => m.type() === 'error' && !(name === 'thu' && /status of 400/.test(m.text())) && errors.push(`${name}: ${m.text()}`));
    page.on('dialog', (d) => d.accept());
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.type('#email', `${name}@example.com`);
    await page.type('#password', 'Demo@123');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => location.pathname === '/');
    return page;
  };
  const MOBILE = { width: 390, height: 844, isMobile: true, hasTouch: true };
  const DESK = { width: 1366, height: 900 };
  const shot = (p, n) => p.screenshot({ path: path.join(SHOTS, `416-${n}.png`), fullPage: true });
  const text = (p) => p.evaluate(() => document.body.innerText);
  const waitText = (p, t, timeout = 6000) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout }, t);
  const clickText = async (p, tag, t) => {
    const all = await p.$$(`xpath/.//${tag}[contains(., "${t}")]`);
    let el = null;
    for (const x of all) if (await x.evaluate((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')) { el = x; break; }
    if (!el) throw new Error(`Không thấy ${tag} "${t}"`);
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await el.click();
  };
  const fillPost = async (p, court) => {
    await p.type('#courtName', court);
    await p.select('#district', 'Ba Đình');
    // Cuộn ô ra giữa màn hình để thanh nút dính ở đáy form không che
    await p.$eval('#slotsAny', (e) => e.scrollIntoView({ block: 'center' }));
    await p.click('#slotsAny', { clickCount: 3 });
    await p.type('#slotsAny', '3');
    const d = new Date(Date.now() + 2 * 86400e3);
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await p.$eval('#date', (el, v) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, ymd);
  };
  const clearType = async (p, sel, v) => {
    await p.click(sel, { clickCount: 3 });
    await p.keyboard.press('Backspace');
    if (v) await p.type(sel, v);
  };

  try {
    // 1. Hùng (hồ sơ chưa có số), máy tính: ô trống + nhắc; nhập số → ô "Lưu vào hồ sơ" bật sẵn
    const hung = await open('hung', DESK);
    await hung.goto(URL + '/keo/moi', { waitUntil: 'networkidle0' });
    ok((await hung.$eval('#contactPhone', (e) => e.value)) === '', 'Hồ sơ chưa có số: ô số liên hệ để trống');
    ok((await text(hung)).includes('Người tham gia sẽ không gọi được cho bạn'), 'Để trống: có dòng nhắc');
    await hung.type('#contactPhone', '0977 111 222');
    const saveBox = await hung.$('label.checkbox input[type=checkbox]');
    ok(saveBox && (await saveBox.evaluate((e) => e.checked)), 'Có ô "Lưu số này vào hồ sơ", bật sẵn');
    await fillPost(hung, 'Sân thử số liên hệ H');
    await shot(hung, '1-dang-keo-may-tinh');
    await hung.click('form button[type=submit]');
    await hung.waitForFunction(() => /^\/keo\/[a-f0-9]{24}$/.test(location.pathname));
    await waitText(hung, '0977 111 222');
    ok((await text(hung)).includes('Sửa'), 'Chủ kèo thấy số liên hệ kèm nút Sửa');
    const hungMe = (await call('GET', '/users/me', null, await tokenOf('hung'))).data;
    ok(hungMe.phone === '0977111222', 'Số đã lưu vào hồ sơ của Hùng');
    await hung.goto(URL + '/keo/moi', { waitUntil: 'networkidle0' });
    ok((await hung.$eval('#contactPhone', (e) => e.value)) === '0977111222', 'Lần đăng sau tự điền số vừa lưu');

    // 2. Minh (hồ sơ có số), điện thoại: điền sẵn, đổi số khác chỉ cho kèo này, rồi sửa ở trang chi tiết
    const minh = await open('minh', MOBILE);
    await minh.goto(URL + '/keo/moi', { waitUntil: 'networkidle0' });
    ok((await minh.$eval('#contactPhone', (e) => e.value)) === '0912000001', 'Hồ sơ có số: điền sẵn số hồ sơ');
    ok(!(await minh.$('label.checkbox input[type=checkbox]')), 'Hồ sơ có số: không có ô "Lưu vào hồ sơ"');
    await clearType(minh, '#contactPhone', '0987654321');
    ok((await text(minh)).includes('Số này chỉ dùng cho kèo này'), 'Số khác hồ sơ: ghi rõ chỉ dùng cho kèo này');
    await fillPost(minh, 'Sân thử số liên hệ M');
    await shot(minh, '2-dang-keo-dien-thoai');
    await minh.click('form button[type=submit]');
    await minh.waitForFunction(() => /^\/keo\/[a-f0-9]{24}$/.test(location.pathname));
    const postId = minh.url().split('/keo/')[1];
    await waitText(minh, '0987 654 321');
    await clickText(minh, 'button', 'Sửa');
    await clearType(minh, '#contact-phone-edit', '0901 234 567');
    await shot(minh, '3-sua-so');
    await clickText(minh, 'button', 'Lưu');
    await waitText(minh, '0901 234 567');
    ok(true, 'Chủ kèo đổi số liên hệ ở trang chi tiết');
    const minhMe = (await call('GET', '/users/me', null, await tokenOf('minh'))).data;
    ok(minhMe.phone === '0912000001', 'Số trong hồ sơ của Minh giữ nguyên');

    // 3. Thu (chưa có số), điện thoại: khách chưa tham gia không thấy số; tham gia → hộp mời thêm số; Bỏ qua
    const thu = await open('thu', MOBILE);
    await thu.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    ok(!(await text(thu)).includes('0901 234 567'), 'Chưa tham gia: không thấy số chủ kèo');
    await clickText(thu, 'button', 'Tham gia kèo');
    await waitText(thu, 'Thêm số điện thoại để chủ kèo liên lạc');
    await shot(thu, '4-moi-them-so');
    ok((await text(thu)).includes('0901 234 567'), 'Đã tham gia: thấy số liên hệ mới của kèo');
    await clickText(thu, 'button', 'Bỏ qua');
    await sleep(300);
    ok(!(await text(thu)).includes('Thêm số điện thoại để chủ kèo liên lạc'), 'Bỏ qua: hộp mời biến mất');

    // Lan (đã có số) tham gia kèo của Hùng: không hiện hộp mời
    const lan = await open('lan', DESK);
    const hungPost = (await call('GET', '/users/me/posts', null, await tokenOf('hung'))).data.authored[0];
    await lan.goto(`${URL}/keo/${hungPost.id}`, { waitUntil: 'networkidle0' });
    await clickText(lan, 'button', 'Tham gia kèo');
    await waitText(lan, 'Rời kèo');
    ok(!(await text(lan)).includes('Thêm số điện thoại để chủ kèo liên lạc'), 'Đã có số: không hiện hộp mời');

    // Thu thử lưu số qua hộp mời ở kèo của Hùng: số sai báo lỗi, số đúng lưu vào hồ sơ
    await thu.goto(`${URL}/keo/${hungPost.id}`, { waitUntil: 'networkidle0' });
    await clickText(thu, 'button', 'Tham gia kèo');
    await waitText(thu, 'Thêm số điện thoại để chủ kèo liên lạc');
    await thu.type('#prompt-phone', '12345');
    await clickText(thu, 'button', 'Lưu');
    await waitText(thu, 'Số điện thoại di động Việt Nam');
    ok(true, 'Hộp mời: số sai báo lỗi');
    await clearType(thu, '#prompt-phone', '0933 444 555');
    await clickText(thu, 'button', 'Lưu');
    await thu.waitForFunction(() => !document.body.innerText.includes('Thêm số điện thoại để chủ kèo liên lạc'));
    ok((await call('GET', '/users/me', null, await tokenOf('thu'))).data.phone === '0933444555', 'Hộp mời: số đúng lưu vào hồ sơ');

    // 4. Lịch sử → Đã tham gia: nút gọi nhanh chủ kèo
    await thu.goto(URL + '/lich-su', { waitUntil: 'networkidle0' });
    await waitText(thu, '0901 234 567');
    const callLinks = await thu.$$eval('.post-card__call a[href^="tel:"]', (as) => as.map((a) => a.getAttribute('href')));
    ok(callLinks.includes('tel:0901234567') && callLinks.includes('tel:0977111222'), 'Lịch sử: gọi nhanh chủ kèo (số của từng kèo)');
    await shot(thu, '5-lich-su');

    // 5. Chat riêng Thu → Minh: thấy số liên hệ của kèo chung
    await thu.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await thu.$eval('button[aria-label^="Nhắn riêng cho"]', (e) => e.scrollIntoView({ block: 'center' }));
    await thu.click('button[aria-label^="Nhắn riêng cho"]');
    await thu.waitForFunction(() => location.pathname.startsWith('/lich-su/tin-nhan/d-'));
    await waitText(thu, '0901 234 567');
    ok(!!(await thu.$('.chat__call a[href="tel:0901234567"]')), 'Chat riêng: nút gọi số liên hệ của kèo chung');
    await shot(thu, '6-chat-rieng');
    // Minh nhắn riêng Thu: thấy số hồ sơ vừa lưu của Thu
    await minh.goto(`${URL}/keo/${postId}?muc=nhom`, { waitUntil: 'networkidle0' });
    await minh.$eval('button[aria-label="Nhắn riêng cho Thu"]', (e) => e.scrollIntoView({ block: 'center' }));
    await minh.click('button[aria-label="Nhắn riêng cho Thu"]');
    await minh.waitForFunction(() => location.pathname.startsWith('/lich-su/tin-nhan/d-'));
    await waitText(minh, '0933 444 555');
    ok(true, 'Chat riêng phía chủ kèo: thấy số của người tham gia');

    // 6. Hóa đơn: có số liên hệ của chủ kèo
    await call('PUT', `/posts/${postId}/costs`, { guests: [], expenses: [{ kind: 'court', amount: 200000, everyone: true }] }, await tokenOf('minh'));
    await thu.goto(`${URL}/keo/${postId}/hoa-don`, { waitUntil: 'networkidle0' });
    await waitText(thu, 'Hóa đơn kèo cầu lông');
    ok((await thu.$eval('[data-testid=invoice-info]', (e) => e.innerText)).includes('0901 234 567'), 'Hóa đơn: có số liên hệ của chủ kèo');
    await shot(thu, '7-hoa-don');

    // 7. Tổng quan: gõ "so dien thoai" ra Hồ sơ cá nhân; chế độ tối
    await lan.goto(URL + '/tong-quan', { waitUntil: 'networkidle0' });
    await lan.type('input.input', 'so dien thoai');
    await sleep(300);
    const found = await lan.$eval('main', (e) => e.innerText);
    ok(found.includes('Hồ sơ cá nhân') && !found.includes('Kho cầu'), 'Tổng quan: tìm "so dien thoai" ra Hồ sơ cá nhân');
    await shot(lan, '8-tong-quan');
    await minh.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await minh.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    await minh.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await shot(minh, '9-chi-tiet-toi');

    // Không tràn ngang ở 390 px
    for (const [p, n] of [[minh, 'minh'], [thu, 'thu']]) {
      const over = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      ok(!over, `Không tràn ngang ở 390 px (${n})`);
    }
  } catch (e) {
    ok(false, `Dừng giữa chừng: ${e.message}`);
  }
  ok(errors.length === 0, `Không có lỗi console${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await browser.close();
})();
