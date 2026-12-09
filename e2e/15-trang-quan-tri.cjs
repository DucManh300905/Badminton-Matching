const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { URL, API, CHROME, OUT } = require('./lib.cjs');
const { ADMIN_EMAIL, ADMIN_PASSWORD } = require('./servers.cjs');

// ── WBS 4.20: trang quản trị ──
// Kèo mẫu "Sân Hoàng Mai Sport" (chủ kèo Thu) bị 3 người báo cáo → tạm ẩn. Quản trị viên đăng nhập ở trang
// đăng nhập chung, khôi phục kèo, khóa rồi mở khóa Thu, xem nhật ký, xem và tải số liệu nghiên cứu, đăng xuất.

const DL = path.join(OUT, 'downloads-admin');
const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);
const call = async (method, p, body, token) => {
  const res = await fetch(API + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
};
const login = (email, password = 'Demo@123') => call('POST', '/auth/login', { email, password });
const tokenOf = async (n) => (await login(`${n}@example.com`)).data.token;

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  // 401 của bước "đã đăng xuất" là cố ý; còn lại phải sạch
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('401') && errors.push(m.text()));

  const shot = (n) => page.screenshot({ path: path.join(OUT, `15-${n}.png`), fullPage: true });
  const text = () => page.evaluate(() => document.body.innerText);
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 8000 }, t);
  const waitPath = (p) => page.waitForFunction((x) => location.pathname === x, { timeout: 8000 }, p);
  const click = async (xpath) => {
    const el = await page.waitForSelector(`xpath/${xpath}`, { timeout: 8000 });
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await el.click();
  };
  const nav = (label) => click(`//nav//a[normalize-space(.)="${label}"]`);
  /** Bấm nút thao tác, ghi lý do, xác nhận (ô lý do tự nhận con trỏ) */
  const act = async (scope, label, reason) => {
    await click(`${scope}//button[normalize-space(.)="${label}"]`);
    await page.waitForSelector('.reason-form textarea');
    await page.keyboard.type(reason);
    await click(`//button[normalize-space(.)="Xác nhận: ${label.toLowerCase()}"]`);
  };
  const listed = async (id) => (await call('GET', '/posts')).data.some((p) => p.id === id);

  try {
    const thuTok = await tokenOf('thu');
    const postId = (await call('GET', '/users/me/posts', null, thuTok)).data.authored.find((p) => p.courtName === 'Sân Hoàng Mai Sport').id;
    for (const n of ['lan', 'minh', 'hung']) await call('POST', `/posts/${postId}/report`, { reason: 'fake' }, await tokenOf(n));
    ok(!(await listed(postId)), 'Chuẩn bị: 3 người báo cáo → kèo tạm ẩn');

    // 1. Đăng nhập ở trang chung bằng email quản trị → sang /quan-tri, không có tính năng người chơi
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.type('#email', ADMIN_EMAIL);
    await page.type('#password', ADMIN_PASSWORD);
    await page.click('form button[type=submit]');
    await waitPath('/quan-tri');
    await waitText('Kèo có báo cáo chờ xử lý');
    const home = await text();
    ok(home.includes(ADMIN_EMAIL) && !home.includes('Đăng kèo') && !(await page.$('[data-testid=side-rail]')), 'Email quản trị → giao diện quản trị riêng, không có Đăng kèo / thanh người chơi');
    await shot('tong-quan');

    // 2. Đang đăng nhập quản trị thì phần người chơi tự chuyển về /quan-tri
    await page.goto(URL + '/', { waitUntil: 'networkidle0' });
    await waitPath('/quan-tri');
    ok(true, 'Mở trang người chơi khi đang là quản trị → về /quan-tri');

    // 3. Báo cáo: khôi phục kèo (phải ghi lý do)
    await nav('Báo cáo');
    await waitText('Sân Hoàng Mai Sport');
    const card = '//section[.//h2[contains(., "Sân Hoàng Mai Sport")]]';
    await click(`${card}//button[normalize-space(.)="Khôi phục kèo"]`);
    await click('//button[normalize-space(.)="Xác nhận: khôi phục kèo"]');
    await waitText('Hãy ghi lý do.');
    ok(true, 'Xác nhận khi chưa ghi lý do → "Hãy ghi lý do."');
    await page.keyboard.type('Đã gọi sân, có lịch đặt thật');
    await shot('bao-cao');
    await click('//button[normalize-space(.)="Xác nhận: khôi phục kèo"]');
    await waitText('Đã khôi phục kèo, đóng 3 báo cáo.');
    ok(await listed(postId), 'Khôi phục → kèo hiện lại trong danh sách, đóng 3 báo cáo');

    // 4. Người dùng: tìm Thu, khóa → Thu bị đăng xuất, không đăng nhập được; mở khóa
    await nav('Người dùng');
    await page.type('input[type=search]', 'thu@example.com');
    await click('//button[normalize-space(.)="Tìm"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid=user-row]').length === 1, { timeout: 8000 });
    ok((await page.url()).includes('q=thu%40example.com'), 'Tìm theo email: 1 kết quả, bộ lọc nằm trên đường dẫn');
    await click('//td//a');
    await waitText('Kèo gần nhất');
    await act('', 'Khóa tài khoản', 'Thử khóa trong E2E');
    await waitText('Đã khóa tài khoản');
    ok((await call('GET', '/users/me', null, thuTok)).status === 401, 'Khóa → phiên cũ của Thu hết hiệu lực');
    ok((await login('thu@example.com')).code === 'ACCOUNT_LOCKED', 'Khóa → Thu đăng nhập báo ACCOUNT_LOCKED');
    await shot('nguoi-dung');
    await act('', 'Mở khóa', 'Đã xác minh');
    await waitText('Đã mở khóa tài khoản.');
    ok((await login('thu@example.com')).status === 200, 'Mở khóa → Thu đăng nhập lại được');

    // 5. Nhật ký: đủ ba thao tác, người làm là email quản trị
    await nav('Nhật ký');
    await waitText('Mở khóa tài khoản');
    const log = await text();
    ok(
      ['Khôi phục kèo', 'Khóa tài khoản', 'Đã gọi sân, có lịch đặt thật', 'Thử khóa trong E2E', `${ADMIN_EMAIL} · tài khoản thu@example.com`].every((t) => log.includes(t)),
      'Nhật ký có khôi phục, khóa, mở khóa kèm lý do và người làm'
    );
    await shot('nhat-ky');

    // 6. Số liệu nghiên cứu: xem H1–H3, tải zip
    await nav('Số liệu nghiên cứu');
    await click('//button[normalize-space(.)="Xem số liệu"]');
    await page.waitForSelector('[data-testid=research-result]', { timeout: 15000 });
    const research = await text();
    ok(['H1', 'H2', 'H3', 'posts.csv'].every((t) => research.includes(t)), 'Xem số liệu: có H1–H3 và danh sách file');
    fs.rmSync(DL, { recursive: true, force: true });
    fs.mkdirSync(DL, { recursive: true });
    const cdp = await page.createCDPSession();
    await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
    await click('//button[contains(., "Tải số liệu (.zip)")]');
    let zip = null;
    for (let i = 0; i < 40 && !zip; i += 1) {
      await new Promise((r) => setTimeout(r, 250));
      zip = fs.readdirSync(DL).find((f) => /^so-lieu-nghien-cuu_.+\.zip$/.test(f));
    }
    const head = zip ? fs.readFileSync(path.join(DL, zip)).subarray(0, 2).toString() : '';
    ok(head === 'PK', `Tải về file zip${zip ? `: ${zip}` : ''}`);
    await shot('so-lieu');

    // 7. Điện thoại: không tràn ngang
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(URL + '/quan-tri/bao-cao', { waitUntil: 'networkidle0' });
    await waitText('Báo cáo');
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!over, 'Trang quản trị không tràn ngang ở 390 px');
    await shot('dien-thoai');
    await page.setViewport({ width: 1366, height: 900 });

    // 8. Token người chơi không dùng được API quản trị
    ok((await call('GET', '/admin/overview', null, await tokenOf('lan'))).code === 'NOT_ADMIN', 'Token người chơi gọi API quản trị → NOT_ADMIN');

    // 9. Đăng xuất → về trang đăng nhập; mở lại /quan-tri → về trang đăng nhập
    await page.goto(URL + '/quan-tri', { waitUntil: 'networkidle0' });
    await click('//button[normalize-space(.)="Đăng xuất"]');
    await waitPath('/dang-nhap');
    await page.goto(URL + '/quan-tri', { waitUntil: 'networkidle0' });
    await waitPath('/dang-nhap');
    ok(true, 'Đăng xuất → không vào lại được /quan-tri');
  } catch (e) {
    ok(false, `Dừng giữa chừng: ${e.message}`);
  }
  ok(errors.length === 0, `Không có lỗi console${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await browser.close();
})();
