const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { URL, API, CHROME } = require('./lib.cjs');
const { ROOT, ADMIN_EMAIL, ADMIN_PASSWORD, seed, startServers } = require('./servers.cjs');

// ── Chụp ảnh giao diện các màn hình chính cho docs/UI.md (WBS 3.4): npm run chup ──
// Dựng một kèo đầy đủ trên dữ liệu mẫu (tài khoản @example.com, tên giả), chụp ở điện thoại 390 px và máy tính
// 1366 px, lưu WebP vào docs/ui/. Ảnh điện thoại chụp đúng một màn hình (không chụp cả trang dài).

const DIR = path.join(ROOT, 'docs', 'ui');
const MOBILE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESKTOP = { width: 1366, height: 860, deviceScaleFactor: 1 };

const call = async (method, p, body, token) => {
  const res = await fetch(API + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.success) throw new Error(`${method} ${p}: ${json.message}`);
  return json.data;
};
const tokenOf = async (name) => (await call('POST', '/auth/login', { email: `${name}@example.com`, password: 'Demo@123' })).token;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Kèo minh họa: tối mai, 3 người tham gia, chi phí theo khoản, cầu lấy từ kho, một người đã trả, tin nhắn nhóm */
const buildDemo = async () => {
  const [minh, lan, hung, thu] = await Promise.all(['minh', 'lan', 'hung', 'thu'].map(tokenOf));
  await call('PUT', '/users/me/bank-account', { bankBin: '970436', accountNumber: '0123456789', accountName: 'Nguyen Van Minh' }, minh);
  const stock = await call('POST', '/shuttles', { name: 'Cầu lông loại A', quantity: 36, totalPrice: 900000 }, minh);
  await call('POST', '/shuttles', { name: 'Cầu tập luyện', quantity: 12, totalPrice: 180000 }, minh);

  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(19, 0, 0, 0);
  const post = await call(
    'POST',
    '/posts',
    {
      courtName: 'Sân Cầu Giấy Club',
      district: 'Cầu Giấy',
      address: 'Số 1 Trần Thái Tông',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 2 * 3600e3).toISOString(),
      levelMin: 'TB_MINUS',
      levelMax: 'KHA',
      pricePerPerson: 90000,
      slots: { male: 1, female: 1, any: 2 },
      note: 'Đánh đôi, có nước uống tại sân.',
      contactPhone: '0912000001',
    },
    minh,
  );
  // Lan (nữ, TB-) và Hùng (nam, Khá) tham gia; Thu (TB+) vào chỗ chung
  for (const t of [lan, hung, thu]) await call('POST', `/posts/${post.id}/join`, null, t);
  const members = await call('GET', `/posts/${post.id}`, null, minh);
  const id = (name) => members.participants.find((p) => p.displayName === name).id;
  await call(
    'PUT',
    `/posts/${post.id}/costs`,
    {
      guests: [{ key: 'moi-1', name: 'Tuấn' }],
      expenses: [
        { kind: 'court', amount: 360000, everyone: true },
        { kind: 'shuttle', quantity: 6, unitPrice: stock.unitPrice, shuttleId: stock.id, everyone: true },
        { kind: 'water', amount: 60000, everyone: true },
        { kind: 'food', amount: 300000, everyone: false, sharedBy: ['host', `u:${id('Lan')}`, 'g:moi-1'] },
      ],
    },
    minh,
  );
  await call('PATCH', `/posts/${post.id}/participants/${id('Hùng')}/payment`, { paid: true }, minh);
  for (const [t, text] of [
    [minh, 'Mọi người nhớ đến sớm 10 phút khởi động nhé.'],
    [lan, 'Mình mang thêm 2 quả cầu dự phòng.'],
    [hung, 'Ok, 18h50 mình có mặt.'],
  ]) {
    await call('POST', `/chats/p-${post.id}/messages`, { text }, t);
  }
  return post.id;
};

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const stop = await startServers();
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const saved = [];
  try {
    seed();
    const postId = await buildDemo();

    const open = async (who, viewport) => {
      const ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      await page.setViewport(viewport);
      // Từ chối mọi hộp xác nhận: chụp ảnh không được vô tình hủy kèo / rời kèo
      page.on('dialog', (d) => d.dismiss());
      await page.evaluateOnNewDocument(() => localStorage.setItem('theme', 'light'));
      if (who) {
        await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
        await page.type('#email', `${who}@example.com`);
        await page.type('#password', 'Demo@123');
        await page.click('form button[type=submit]');
        await page.waitForFunction(() => location.pathname === '/');
      }
      return page;
    };
    const go = async (page, p) => {
      await page.goto(URL + p, { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => !document.querySelector('[data-testid=spinner]'), { timeout: 8000 }).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 300));
    };
    const shot = async (page, name) => {
      const file = path.join(DIR, `${name}.webp`);
      await page.screenshot({ path: file, type: 'webp', quality: 80 });
      saved.push(`${name}.webp (${Math.round(fs.statSync(file).size / 1024)} KB)`);
      console.log('  đã chụp', name);
    };
    /** Cuộn để phần tử nằm sát mép trên màn hình rồi chụp */
    const shotAt = async (page, selector, name, offset = 70) => {
      await page.$eval(selector, (el, o) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - o), offset);
      await new Promise((r) => setTimeout(r, 300));
      await shot(page, name);
    };
    const clickText = async (page, scope, text) => {
      const root = await page.$(scope);
      const [el] = await root.$$(`xpath/.//button[normalize-space(.)="${text}"]`);
      await el.click();
    };

    for (const [label, viewport] of [['dt', MOBILE], ['mt', DESKTOP]]) {
      const lan = await open('lan', viewport);
      const minh = await open('minh', viewport);

      // 01 Tìm kèo, 02 bảng Bộ lọc
      await go(lan, '/');
      await shot(lan, `01-tim-keo-${label}`);
      await lan.click('[data-testid=filter-toggle]');
      await lan.waitForSelector('[data-testid=filter-panel]');
      await clickText(lan, '[data-testid=filter-panel]', 'Ngày mai');
      await clickText(lan, '[data-testid=filter-panel]', 'Cầu Giấy');
      await new Promise((r) => setTimeout(r, 400));
      await shot(lan, `02-bo-loc-${label}`);

      // 03 Chi tiết kèo (người tham gia), 04 thẻ Thanh toán có QR
      await go(lan, `/keo/${postId}`);
      await shot(lan, `03-chi-tiet-keo-${label}`);
      if (label === 'dt') {
        await go(lan, `/keo/${postId}?muc=thanh-toan`);
        await shotAt(lan, 'section[aria-label="Thanh toán"]', '04-thanh-toan-qr-dt');
      }

      // 05 Đăng kèo
      await go(minh, '/keo/moi');
      await shot(minh, `05-dang-keo-${label}`);

      // 06 Chi phí theo khoản (chủ kèo bấm "Sửa chi phí")
      await go(minh, `/keo/${postId}?muc=chi-phi`);
      await minh.$eval('section[aria-label="Chi phí kèo"]', (el) => el.scrollIntoView({ block: 'start' }));
      const costCard = await minh.$('section[aria-label="Chi phí kèo"]');
      const [edit] = await costCard.$$('xpath/.//button[contains(., "Sửa chi phí")]');
      if (!edit) throw new Error(`Không thấy nút Sửa chi phí: ${await costCard.$$eval('button', (b) => b.map((x) => x.innerText.trim()).join(' | '))}`);
      // Điện thoại: nút có thể nằm dưới thanh hành động cố định ở đáy (Hủy kèo) → cuộn ra giữa rồi mới bấm
      await edit.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await edit.click();
      await new Promise((r) => setTimeout(r, 400));
      await shotAt(minh, 'section[aria-label="Chi phí kèo"]', `06-chi-phi-theo-khoan-${label}`);

      // 07 Hóa đơn
      await go(minh, `/keo/${postId}/hoa-don`);
      await shot(minh, `07-hoa-don-${label}`);

      if (label === 'dt') {
        await go(minh, '/kho-cau');
        await shot(minh, '08-kho-cau-dt');
        await go(lan, '/lich-su');
        await shot(lan, '09-lich-su-dt');
        await go(lan, `/lich-su/tin-nhan/p-${postId}`);
        await shot(lan, '10-tin-nhan-dt');
        await go(lan, '/tong-quan');
        await shot(lan, '11-tong-quan-dt');
        await go(lan, '/tai-khoan/cai-dat');
        await shot(lan, '12-cai-dat-dt');
        await go(lan, '/tai-khoan/ho-so');
        await shot(lan, '13-ho-so-dt');
        const guest = await open(null, viewport);
        await go(guest, '/dang-nhap');
        await shot(guest, '14-dang-nhap-dt');
        await go(guest, '/quen-mat-khau');
        await shot(guest, '15-quen-mat-khau-dt');
      }
    }
    // 16–19 Trang quản trị (WBS 4.20): kèo của Thu bị 3 người báo cáo → tạm ẩn, chờ xử lý
    const thuTok = await tokenOf('thu');
    const reported = (await call('GET', '/users/me/posts', null, thuTok)).authored.find((p) => p.courtName === 'Sân Hoàng Mai Sport');
    for (const [who, reason, note] of [
      ['lan', 'scam', 'Nhắn riêng đòi chuyển cọc trước'],
      ['minh', 'fake', ''],
      ['hung', 'wrong_info', 'Sân không có lịch đặt giờ này'],
    ]) {
      await call('POST', `/posts/${reported.id}/report`, { reason, note }, await tokenOf(who));
    }
    for (const [label, viewport] of [['mt', DESKTOP], ['dt', MOBILE]]) {
      const admin = await open(null, viewport);
      await go(admin, '/dang-nhap');
      await admin.type('#email', ADMIN_EMAIL);
      await admin.type('#password', ADMIN_PASSWORD);
      await admin.click('form button[type=submit]');
      await admin.waitForFunction(() => location.pathname === '/quan-tri');
      await go(admin, '/quan-tri/bao-cao');
      await shot(admin, `17-quan-tri-bao-cao-${label}`);
      if (label === 'mt') {
        await go(admin, '/quan-tri');
        await shot(admin, '16-quan-tri-tong-quan-mt');
        await go(admin, '/quan-tri/nguoi-dung');
        await shot(admin, '18-quan-tri-nguoi-dung-mt');
        await go(admin, '/quan-tri/so-lieu');
        const [view] = await admin.$$('xpath/.//button[normalize-space(.)="Xem số liệu"]');
        await view.click();
        await admin.waitForSelector('[data-testid=research-result]', { timeout: 15000 });
        await new Promise((r) => setTimeout(r, 300));
        await shot(admin, '19-quan-tri-so-lieu-mt');
      }
    }
    console.log(`Đã lưu ${saved.length} ảnh vào docs/ui/ (ngày ${ymd(new Date())}):\n  ${saved.join('\n  ')}`);
  } finally {
    await browser.close();
    stop();
    seed();
  }
})().catch((e) => {
  console.error(`Lỗi: ${e.message}`);
  process.exit(1);
});
