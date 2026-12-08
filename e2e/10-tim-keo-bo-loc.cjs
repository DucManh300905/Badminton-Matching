const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { URL, API, CHROME, OUT } = require('./lib.cjs');

// ── WBS 4.17: trang Tìm kèo — ô tìm tên sân, nút "Bộ lọc" mở bảng lọc, nhãn bộ lọc đang bật ──

const SHOTS = path.join(OUT);
const ok = (c, m) => console.log(`${c ? '[ĐẠT]' : '[LỖI]'} ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const errors = [];
  const open = async (name, viewport, theme) => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport(viewport);
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
    await page.evaluateOnNewDocument((t) => {
      window.__picker = 0;
      HTMLInputElement.prototype.showPicker = function showPicker() {
        window.__picker += 1;
      };
      if (t) localStorage.setItem('theme', t);
    }, theme);
    if (name !== 'guest') {
      await page.goto(URL + '/dang-nhap', { waitUntil: 'networkidle0' });
      await page.type('#email', `${name}@example.com`);
      await page.type('#password', 'Demo@123');
      await page.click('form button[type=submit]');
      await page.waitForFunction(() => location.pathname === '/');
    } else {
      await page.goto(URL + '/', { waitUntil: 'networkidle0' });
    }
    await page.waitForSelector('[data-testid=filter-bar]');
    return page;
  };
  const shot = (p, n, full = false) => p.screenshot({ path: path.join(SHOTS, `417-${n}.png`), fullPage: full });
  const qs = (p) => p.evaluate(() => Object.fromEntries(new URLSearchParams(location.search)));
  const clickText = async (p, scope, tag, t) => {
    const root = await p.$(scope);
    if (!root) throw new Error(`Không thấy ${scope}`);
    const [el] = await root.$$(`xpath/.//${tag}[normalize-space(.)="${t}"]`);
    if (!el) throw new Error(`Không thấy ${tag} "${t}"`);
    await el.click();
  };
  const panelOpen = (p) => p.$('[data-testid=filter-panel]').then(Boolean);
  const count = (p) => p.$eval('[data-testid=results-count]', (e) => e.textContent).catch(() => '');

  try {
    for (const [name, vp, label] of [
      ['lan', { width: 390, height: 844, isMobile: true, hasTouch: true }, 'điện thoại'],
      ['minh', { width: 1366, height: 900 }, 'máy tính'],
    ]) {
      const p = await open(name, vp);
      ok((await p.$$('[data-testid=filter-bar] .chip')).length === 0 && !(await panelOpen(p)), `${label}: ngoài trang không còn hàng chip, bảng lọc đóng`);
      await shot(p, `${name}-1-trang`);

      // Mở bảng, chọn ngày mai + Cầu Giấy + hợp trình độ, Áp dụng
      await p.click('[data-testid=filter-toggle]');
      await p.waitForSelector('[data-testid=filter-panel]');
      await shot(p, `${name}-2-bang-loc`);
      await clickText(p, '[data-testid=filter-panel]', 'button', 'Ngày mai');
      await clickText(p, '[data-testid=filter-panel]', 'button', 'Cầu Giấy');
      await p.click('[data-testid=filter-panel] input[type=checkbox]');
      ok(Object.keys(await qs(p)).length === 0, `${label}: chọn trong bảng chưa lọc ngay (chờ Áp dụng)`);
      await clickText(p, '[data-testid=filter-panel]', 'button', 'Áp dụng');
      await p.waitForFunction(() => !document.querySelector('[data-testid=filter-panel]'));
      const q1 = await qs(p);
      ok(q1.date && q1.district === 'Cầu Giấy' && q1.myLevel === '1', `${label}: Áp dụng → bộ lọc lên URL`);
      const tags = await p.$$eval('[data-testid=filter-tag]', (els) => els.map((e) => e.textContent.trim()));
      ok(tags.join('|') === 'Ngày mai|Cầu Giấy|Hợp trình độ', `${label}: 3 nhãn bộ lọc đang bật (${tags.join(', ')})`);
      ok((await p.$eval('[data-testid=filter-count]', (e) => e.textContent)) === '3', `${label}: nút Bộ lọc hiện số 3`);
      await shot(p, `${name}-3-da-loc`);

      // Đóng không áp dụng: giữ bộ lọc cũ (Esc trên máy tính, bấm nền trên điện thoại)
      await p.click('[data-testid=filter-toggle]');
      await p.waitForSelector('[data-testid=filter-panel]');
      await clickText(p, '[data-testid=filter-panel]', 'button', 'Tây Hồ');
      if (name === 'minh') await p.keyboard.press('Escape');
      else await p.mouse.click(195, 60);
      await p.waitForFunction(() => !document.querySelector('[data-testid=filter-panel]'));
      ok((await qs(p)).district === 'Cầu Giấy', `${label}: đóng không bấm Áp dụng → giữ bộ lọc cũ`);

      // Bỏ một nhãn, rồi Xóa tất cả
      await p.click('[data-testid=filter-tag][aria-label="Bỏ lọc Cầu Giấy"]');
      await sleep(200);
      ok(!(await qs(p)).district && (await p.$$('[data-testid=filter-tag]')).length === 2, `${label}: bấm × bỏ đúng một bộ lọc`);
      await clickText(p, '[data-testid=filter-tags]', 'button', 'Xóa tất cả');
      await sleep(200);
      ok(Object.keys(await qs(p)).length === 0 && !(await p.$('[data-testid=filter-tags]')), `${label}: Xóa tất cả → không còn bộ lọc`);

      // Chọn ngày: bấm chip mở lịch
      await p.click('[data-testid=filter-toggle]');
      await p.waitForSelector('[data-testid=filter-panel]');
      await p.click('[data-testid=filter-panel] [data-testid=date-picker] input');
      ok((await p.evaluate(() => window.__picker)) >= 1, `${label}: chip "Chọn ngày" mở lịch`);
      await clickText(p, '[data-testid=filter-panel]', 'button', 'Xóa tất cả');
      await clickText(p, '[data-testid=filter-panel]', 'button', 'Áp dụng');

      // Ô tìm tên sân
      await p.waitForSelector('[data-testid=post-card]');
      const before = await count(p);
      await p.type('[data-testid=search-input]', 'cau giay');
      await sleep(200);
      const after = await count(p);
      const titles = await p.$$eval('[data-testid=post-card-title]', (els) => els.map((e) => e.textContent));
      const areas = await p.$$eval('[data-testid=post-card-area]', (els) => els.map((e) => e.textContent));
      ok(after !== before && titles.length > 0 && titles.every((t, i) => /Cầu Giấy/i.test(t + areas[i])), `${label}: tìm "cau giay" (${before} → ${after}; ${titles.join(', ')})`);
      await p.reload({ waitUntil: 'networkidle0' });
      ok((await p.$eval('[data-testid=search-input]', (e) => e.value)) === 'cau giay', `${label}: tải lại trang vẫn giữ ô tìm`);
      await p.click('[data-testid=search-input]', { clickCount: 3 });
      await p.type('[data-testid=search-input]', 'xyzxyz');
      await sleep(200);
      ok((await p.evaluate(() => document.body.innerText)).includes('Không có kèo nào khớp'), `${label}: không khớp → thông báo + nút xóa ô tìm`);
      const over = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      ok(!over, `${label}: không tràn ngang`);
    }

    // Khách: không có nhóm Trình độ
    const g = await open('guest', { width: 390, height: 844, isMobile: true, hasTouch: true });
    await g.click('[data-testid=filter-toggle]');
    await g.waitForSelector('[data-testid=filter-panel]');
    ok(!(await g.$('[data-testid=filter-panel] input[type=checkbox]')), 'Khách: bảng lọc không có mục Trình độ');

    // Chế độ tối
    for (const [name, vp] of [
      ['lan', { width: 390, height: 844, isMobile: true, hasTouch: true }],
      ['minh', { width: 1366, height: 900 }],
    ]) {
      const p = await open(name, vp, 'dark');
      await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await p.click('[data-testid=filter-toggle]');
      await p.waitForSelector('[data-testid=filter-panel]');
      await clickText(p, '[data-testid=filter-panel]', 'button', 'Hôm nay');
      await shot(p, `${name}-4-toi`);
    }
  } catch (e) {
    ok(false, `Dừng giữa chừng: ${e.message}`);
  }
  ok(errors.length === 0, `Không có lỗi console${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await browser.close();
})();
