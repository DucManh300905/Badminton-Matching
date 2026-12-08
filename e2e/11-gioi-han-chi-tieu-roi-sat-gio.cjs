const path = require('path');
const puppeteer = require('puppeteer-core');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── WBS 4.18: giới hạn đăng kèo (BR-19, US-24), chi tiêu theo tháng (US-36), rời kèo sát giờ (US-31) ──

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
const postBody = (court, startsAt, slots = { any: 2 }) => ({
  courtName: court,
  district: 'Ba Đình',
  startsAt: startsAt.toISOString(),
  endsAt: new Date(startsAt.getTime() + 2 * 3600e3).toISOString(),
  levelMin: 'YEU',
  levelMax: 'GIOI',
  pricePerPerson: 50000,
  slots,
});

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const errors = [];
  const open = async (name, viewport) => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport(viewport);
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    // 409 POST_LIMIT ở bước đăng kèo vượt giới hạn là cố ý
    page.on('console', (m) => m.type() === 'error' && !/status of 409/.test(m.text()) && errors.push(`${name}: ${m.text()}`));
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
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `11-${n}.png`), fullPage: true });
  const text = (p) => p.evaluate(() => document.body.innerText);
  const waitText = (p, t) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);

  try {
    // 1. Chi tiêu theo tháng: Lan có kèo mẫu đã diễn ra (sân 240k + nước 30k chia 3 → 90k)
    const lan = await open('lan', MOBILE);
    await lan.goto(URL + '/lich-su', { waitUntil: 'networkidle0' });
    await lan.waitForSelector('[data-testid=spending]');
    const bars = await lan.$$eval('[data-testid=spending-bar]', (b) => b.length);
    ok(bars === 6, `Lịch sử: thẻ chi tiêu 6 tháng (${bars} cột)`);
    ok((await lan.$eval('[data-testid=spending]', (e) => e.innerText)).includes('6 tháng: 90.000đ'), 'Chi tiêu 6 tháng của Lan = 90.000đ (phần theo từng khoản của kèo đã diễn ra)');
    await shot(lan, 'chi-tieu');
    const groups = await lan.$$eval('[data-testid=history-group]', (g) => g.map((e) => e.getAttribute('aria-label')));
    ok(
      groups.includes('Đã diễn ra') && groups.every((g, i) => ['Sắp diễn ra', 'Đã diễn ra'][i] === g || (i === 0 && g === 'Đã diễn ra')),
      `Lịch sử chia nhóm "Sắp diễn ra" trước, "Đã diễn ra" sau: ${groups.join(', ')}`,
    );

    // 2. BR-19: Thu đăng tới khi chạm giới hạn 3 kèo chưa diễn ra, rồi thử đăng thêm trên giao diện
    const thu = await tokenOf('thu');
    for (let i = 0; i < 4; i += 1) {
      const r = await call('POST', '/posts', postBody(`Sân giới hạn ${i}`, new Date(Date.now() + (30 + 3 * i) * 3600e3)), thu);
      if (!r.success) break;
    }
    const dup = await call('POST', '/posts', postBody('sân giới hạn 0', new Date(Date.now() + 30 * 3600e3 + 20 * 60e3)), await tokenOf('hung'));
    ok(dup.success, 'Người khác đăng cùng sân, cùng giờ: không bị coi là trùng');
    const thuPage = await open('thu', DESK);
    await thuPage.goto(URL + '/keo/moi', { waitUntil: 'networkidle0' });
    await thuPage.type('#courtName', 'Sân vượt giới hạn');
    await thuPage.select('#district', 'Ba Đình');
    const d = new Date(Date.now() + 4 * 86400e3);
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await thuPage.$eval('#date', (el, v) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, ymd);
    await thuPage.click('form button[type=submit]');
    await waitText(thuPage, '3 kèo chưa diễn ra');
    ok(thuPage.url().endsWith('/keo/moi'), 'Đăng kèo thứ 4 khi còn 3 kèo chưa diễn ra → báo lỗi tiếng Việt, ở lại trang Đăng kèo');
    await shot(thuPage, 'gioi-han');
    const hungTok = await tokenOf('hung');
    const dupSelf = await call('POST', '/posts', postBody('SÂN giới hạn 0', new Date(Date.now() + 30 * 3600e3 + 30 * 60e3)), hungTok);
    ok(!dupSelf.success && dupSelf.code === 'DUPLICATE_POST', `Hùng đăng lại kèo của chính mình (sân viết hoa khác, lệch 10 phút) → ${dupSelf.code}`);

    // 3. Rời sát giờ: kèo của Minh bắt đầu sau 90 phút; Lan tham gia rồi rời trên điện thoại
    const minhTok = await tokenOf('minh');
    const created = await call('POST', '/posts', postBody('Sân sát giờ', new Date(Date.now() + 90 * 60e3), { female: 1, any: 1 }), minhTok);
    const postId = created.data.id;
    await call('POST', `/posts/${postId}/join`, null, await tokenOf('lan'));
    await lan.goto(`${URL}/keo/${postId}`, { waitUntil: 'networkidle0' });
    const [leaveBtn] = await lan.$$('xpath/.//button[contains(., "Rời kèo")]');
    const visible = [];
    for (const b of await lan.$$('xpath/.//button[contains(., "Rời kèo")]')) if (await b.evaluate((e) => e.getBoundingClientRect().width > 0)) visible.push(b);
    await (visible[0] ?? leaveBtn).click();
    await waitText(lan, 'Tham gia kèo');
    ok(true, 'Lan rời kèo trước giờ chơi 90 phút');

    const minh = await open('minh', DESK);
    await minh.goto(`${URL}/keo/${postId}?muc=nhom`, { waitUntil: 'networkidle0' });
    await waitText(minh, 'Đã rời sát giờ');
    ok(/Đã rời sát giờ: Lan \(\d\d:\d\d\)/.test(await text(minh)), 'Chủ kèo thấy "Đã rời sát giờ: Lan (giờ:phút)" ở chi tiết kèo');
    const unread = (await call('GET', '/chats/unread', null, minhTok)).data.count;
    ok(unread >= 1, `Chủ kèo có tin chưa đọc (${unread})`);
    await minh.goto(`${URL}/lich-su/tin-nhan/p-${postId}`, { waitUntil: 'networkidle0' });
    await minh.waitForSelector('[data-testid=chat-system]');
    const sys = await minh.$eval('[data-testid=chat-system]', (e) => e.innerText);
    ok(/Lan đã rời kèo lúc \d\d:\d\d \(sát giờ\)\. Kèo mở lại 1 chỗ nữ\./.test(sys), `Tin tự động trong nhóm: "${sys}"`);
    await shot(minh, 'roi-sat-gio');

    const over = await lan.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!over, 'Không tràn ngang ở 390 px');
  } catch (e) {
    ok(false, `Dừng giữa chừng: ${e.message}`);
  }
  ok(errors.length === 0, `Không có lỗi console${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await browser.close();
})();
