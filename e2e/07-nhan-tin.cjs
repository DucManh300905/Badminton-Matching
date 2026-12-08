const puppeteer = require('puppeteer-core');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── Tin tổng kết kèo (4.8.4) + nhắn tin thời gian thực, Lịch sử (4.13) — hai trình duyệt song song ──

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
  const minh = await tokenOf('minh');
  const lan = await tokenOf('lan');
  const minhId = (await call('GET', '/users/me', null, minh)).data.id;
  for (const s of [minh, lan]) await call('PUT', '/users/me/tab-bar', { items: null }, s);
  const start = new Date(Date.now() + 26 * 3600e3);
  const post = (
    await call(
      'POST',
      '/posts',
      {
        courtName: 'Sân thử nhắn tin',
        district: 'Đống Đa',
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 2 * 3600e3).toISOString(),
        levelMin: 'YEU',
        levelMax: 'GIOI',
        pricePerPerson: 50000,
        slots: { any: 3 },
      },
      minh,
    )
  ).data;
  await call('POST', `/posts/${post.id}/join`, null, lan);
  const postUrl = `${URL}/keo/${post.id}`;
  const groupKey = `p-${post.id}`;

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
  });
  const errors = [];
  const open = async (name, viewport) => {
    const ctx = await browser.createBrowserContext();
    await ctx.overridePermissions(URL, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
    const page = await ctx.newPage();
    await page.setViewport(viewport);
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    // Bỏ qua đúng các phản hồi lỗi mà kịch bản cố ý gây ra: 409 (gửi khi bị chặn), 403 (người ngoài mở nhóm)
    page.on('console', (m) => {
      const t = m.text();
      if (m.type() !== 'error') return;
      if (/status of (409|403)/.test(t) && (name === 'lan' || name === 'thu')) return;
      errors.push(`${name}: ${t}`);
    });
    page.on('dialog', (d) => d.accept());
    await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
    await page.type('#email', `${name}@example.com`);
    await page.type('#password', 'Demo@123');
    await page.click('form button[type=submit]');
    await page.waitForFunction(() => location.pathname === '/');
    return page;
  };
  const A = await open('minh', { width: 1366, height: 900 });
  const B = await open('lan', { width: 390, height: 844, isMobile: true, hasTouch: true });
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `413-${name}.png`), fullPage: true });
  const waitText = (p, t, timeout = 4000) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout }, t);
  const clickText = async (p, tag, t) => {
    const [el] = await p.$$(`xpath/.//${tag}[contains(., "${t}")]`);
    if (!el) throw new Error(`Không thấy ${tag} "${t}"`);
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await el.click();
  };
  const sendMsg = async (p, text) => {
    await p.type('[data-testid=chat-composer] textarea', text);
    await p.keyboard.press('Enter');
    await waitText(p, text);
  };

  // 1. Chia sẻ kèo (máy tính → chép vào bộ nhớ tạm)
  await A.goto(postUrl, { waitUntil: 'networkidle0' });
  await clickText(A, 'button', 'Chia sẻ kèo');
  await waitText(A, 'Đã chép tin tuyển người');
  const clip = await A.evaluate(() => navigator.clipboard.readText());
  ok(clip.startsWith('[Kèo cầu lông]') && clip.includes('Sân thử nhắn tin (Đống Đa)') && clip.includes(`/keo/${post.id}`), 'Chia sẻ kèo: chép tin tuyển người có giờ, sân, link');

  // 2. Lịch sử thay cho "Kèo của tôi"; đường dẫn cũ vẫn vào được
  ok((await B.$$eval('[data-testid=tabbar] [data-testid=tab-label]', (x) => x.map((e) => e.textContent))).includes('Lịch sử'), 'Thanh dưới: "Kèo của tôi" đổi thành "Lịch sử"');
  await B.goto(URL + '/keo-cua-toi?tab=authored', { waitUntil: 'networkidle0' });
  ok(B.url().endsWith('/lich-su?tab=authored'), 'Đường dẫn cũ /keo-cua-toi → /lich-su (giữ ?tab)');

  // 3. Nhóm chat: Minh mở sẵn, Lan gửi → Minh nhận ngay (WebSocket)
  await A.goto(`${URL}/lich-su/tin-nhan/${groupKey}`, { waitUntil: 'networkidle0' });
  await B.goto(postUrl + '?muc=nhom', { waitUntil: 'networkidle0' });
  await clickText(B, 'a', 'Nhắn nhóm');
  await B.waitForSelector('[data-testid=chat-composer] textarea');
  ok(!(await B.$('[data-testid=tabbar]')), 'Điện thoại: trang trò chuyện ẩn thanh dưới, khung nhập ở đáy');
  const t0 = Date.now();
  await sendMsg(B, 'Mình đến muộn 10 phút nhé');
  await waitText(A, 'Mình đến muộn 10 phút nhé', 3000);
  ok(true, `Minh nhận tin ngay, không tải lại trang (${Date.now() - t0} ms)`);
  await sendMsg(A, 'Ok, mình giữ sân');
  await waitText(B, 'Ok, mình giữ sân', 3000);
  ok(true, 'Lan nhận trả lời ngay');
  await shot(B, 'm-nhom');
  await shot(A, 'd-nhom');

  // 4. Tin chưa đọc: Minh rời trang chat, Lan gửi tiếp
  await A.goto(URL + '/tong-quan', { waitUntil: 'networkidle0' });
  const navCount = () => A.$eval('[data-testid=rail-link] [data-testid=unread-count]', (e) => e.textContent).catch(() => null);
  await sendMsg(B, 'Tới sân chưa?');
  await A.waitForFunction(() => document.querySelector('[data-testid=rail-link] [data-testid=unread-count]')?.textContent === '1', { timeout: 4000 });
  await sendMsg(B, 'Ai mang cầu không?');
  await A.waitForFunction(() => document.querySelector('[data-testid=rail-link] [data-testid=unread-count]')?.textContent === '2', { timeout: 4000 });
  ok((await navCount()) === '2', 'Thanh trái: số tin chưa xem ở "Lịch sử" tăng ngay 1 → 2');
  await A.waitForFunction(() => document.body.innerText.includes('2 tin chưa xem'), { timeout: 4000 });
  ok(true, 'Tổng quan: ô "Lịch sử" ghi "2 tin chưa xem"');
  await B.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await A.goto(URL + '/lich-su?tab=messages', { waitUntil: 'networkidle0' });
  const unreadItem = await A.$eval('[data-testid=chat-item][data-unread] [data-testid=chat-item-last]', (e) => e.textContent);
  const itemCount = await A.$eval('[data-testid=chat-item][data-unread] [data-testid=unread-count]', (e) => e.textContent);
  const tabCount = await A.$eval('[data-testid=history-tabs] [data-testid=unread-count]', (e) => e.textContent);
  ok(unreadItem.includes('Ai mang cầu không?') && itemCount === '2' && tabCount === '2', `Tab Tin nhắn: số "${tabCount}"; cuộc trò chuyện in đậm, số "${itemCount}", tin cuối "${unreadItem}"`);
  await shot(A, 'd-lich-su-tin-nhan');
  await A.click('[data-testid=chat-item][data-unread]');
  await waitText(A, 'Ai mang cầu không?');
  await A.goto(URL + '/tong-quan', { waitUntil: 'networkidle0' });
  ok(!(await A.$('[data-testid=rail-link] [data-testid=unread-count]')), 'Mở cuộc trò chuyện xong → hết số tin chưa xem');

  // 5. Nhắn riêng: Lan bấm biểu tượng tin nhắn cạnh Minh trong trang kèo
  await B.goto(postUrl, { waitUntil: 'networkidle0' });
  // Cuộn nút ra giữa màn hình để thanh hành động dính ở đáy không che
  await B.$eval('button[aria-label="Nhắn riêng cho Minh"]', (e) => e.scrollIntoView({ block: 'center' }));
  await B.click('button[aria-label="Nhắn riêng cho Minh"]');
  await B.waitForSelector('[data-testid=chat-composer] textarea');
  ok(B.url().includes('/lich-su/tin-nhan/d-'), 'Lan mở nhắn riêng với Minh từ trang kèo');
  await sendMsg(B, 'Anh ơi em chuyển khoản rồi nhé');
  const dKey = B.url().split('/').pop();
  await A.goto(`${URL}/lich-su/tin-nhan/${dKey}`, { waitUntil: 'networkidle0' });
  await waitText(A, 'Anh ơi em chuyển khoản rồi nhé');
  ok((await A.$eval('[data-testid=page-title]', (e) => e.textContent)) === 'Lan', 'Minh thấy tin riêng của Lan');

  // Số trên thanh dưới (điện thoại): Minh trả lời riêng, Lan đang ở trang chủ
  await B.goto(URL + '/', { waitUntil: 'networkidle0' });
  await sendMsg(A, 'Anh nhận rồi, cảm ơn em');
  await B.waitForFunction(() => document.querySelector('[data-testid=tabbar] [data-testid=unread-count]')?.textContent === '1', { timeout: 4000 });
  ok(true, 'Điện thoại: số "1" trên ô "Lịch sử" của thanh dưới');
  await shot(B, 'm-so-tin');
  await B.goto(`${URL}/lich-su/tin-nhan/${dKey}`, { waitUntil: 'networkidle0' });
  await B.goto(URL + '/', { waitUntil: 'networkidle0' });
  ok(!(await B.$('[data-testid=tabbar] [data-testid=unread-count]')), 'Mở tin xong → hết số trên thanh dưới');
  await B.goto(`${URL}/lich-su/tin-nhan/${dKey}`, { waitUntil: 'networkidle0' });
  await B.waitForSelector('[data-testid=chat-composer] textarea');

  // 6. Chặn → Lan không gửi được; bỏ chặn → gửi lại được
  await clickText(A, 'button', 'Chặn');
  await waitText(A, 'Bạn đã chặn người này');
  await B.type('[data-testid=chat-composer] textarea', 'Anh ơi?');
  await B.keyboard.press('Enter');
  await waitText(B, 'Không thể nhắn cho người này');
  ok(true, 'Minh chặn → Lan gửi bị từ chối, có thông báo');
  await clickText(A, 'button', 'Bỏ chặn');
  await A.waitForSelector('[data-testid=chat-composer] textarea');
  await B.reload({ waitUntil: 'networkidle0' });
  await sendMsg(B, 'Anh ơi?');
  await waitText(A, 'Anh ơi?', 3000);
  ok(true, 'Bỏ chặn → nhắn lại được, Minh nhận ngay');

  // 7. Người ngoài kèo không vào được nhóm
  const thu = await open('thu', { width: 390, height: 844, isMobile: true, hasTouch: true });
  await thu.goto(`${URL}/lich-su/tin-nhan/${groupKey}`, { waitUntil: 'networkidle0' });
  await waitText(thu, 'Bạn không ở trong kèo này');
  ok(!(await thu.$('[data-testid=chat-composer]')), 'Người ngoài kèo mở link nhóm → báo không có quyền');
  const thuDetail = await thu.goto(postUrl, { waitUntil: 'networkidle0' });
  ok(thuDetail.ok() && !(await thu.$('a[href$="/tin-nhan/' + groupKey + '"]')) && !(await thu.$('button[aria-label^="Nhắn riêng"]')), 'Người ngoài: trang kèo không có nút nhắn');

  // 8. Cài đặt: "Tiện ích"
  await B.goto(URL + '/tai-khoan/cai-dat', { waitUntil: 'networkidle0' });
  const titles = await B.$$eval('.card__title', (x) => x.map((e) => e.textContent.trim()));
  ok(titles.includes('Tiện ích') && !(await B.evaluate(() => document.body.innerText.toLowerCase().includes('thanh dưới'))), `Cài đặt: mục "Tiện ích" (${titles.join(', ')})`);

  // 9. Chế độ tối trên điện thoại
  await B.evaluate(() => localStorage.setItem('bm-theme', 'dark'));
  await B.goto(`${URL}/lich-su/tin-nhan/${groupKey}`, { waitUntil: 'networkidle0' });
  await shot(B, 'm-nhom-toi');
  const wide = await B.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok(!wide, 'Điện thoại: trang trò chuyện không cuộn ngang');
  await B.evaluate(() => localStorage.removeItem('bm-theme'));

  ok(minhId && errors.length === 0, `Không lỗi JS / console${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
})().catch((e) => {
  console.log('[LỖI]', e.message);
  process.exit(1);
});
