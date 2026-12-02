const fs = require('fs');
const path = require('path');

// ── Cấu hình chung cho các luồng E2E (WBS 5.3) ──
// Đổi bằng biến môi trường khi cần: E2E_URL, E2E_API, CHROME_PATH.

const DEFAULT_CHROME = {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  linux: '/usr/bin/google-chrome',
};

const URL = process.env.E2E_URL || 'http://localhost:5173';
const API = process.env.E2E_API || 'http://localhost:8080/api';
const CHROME = process.env.CHROME_PATH || DEFAULT_CHROME[process.platform] || DEFAULT_CHROME.linux;
/** Ảnh chụp màn hình, file tải về, log backend (không đưa lên Git) */
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

// Một số trang tải sau khi mở tới (Cài đặt, Đổi mật khẩu, Quên mật khẩu, Tin nhắn, Kho cầu, Hóa đơn).
// Trước khi gõ / bấm / chọn / đọc theo selector, chờ phần tử xuất hiện (tối đa 8 giây) để không thao tác
// lúc trang còn hiện "Đang tải…". Không tìm thấy thì vẫn chạy lệnh gốc để báo lỗi như cũ.
const { Page } = require('puppeteer-core');
for (const method of ['type', 'click', 'select', '$eval', 'focus']) {
  const original = Page.prototype[method];
  Page.prototype[method] = async function waitThen(selector, ...rest) {
    if (typeof selector === 'string' && !selector.startsWith('xpath')) {
      await this.waitForSelector(selector, { timeout: 8000 }).catch(() => undefined);
    }
    return original.call(this, selector, ...rest);
  };
}

module.exports = { URL, API, CHROME, OUT };
