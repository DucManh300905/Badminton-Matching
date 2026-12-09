const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { URL, API, OUT } = require('./lib.cjs');

// ── Bật / tắt backend + frontend trên máy cho E2E và chụp màn hình ──
// Backend: node src/server.js (log ra e2e/output/backend.log), SMTP để trống để không bao giờ gửi thư thật.
// Frontend: Vite dev cổng 5173. Dữ liệu mẫu: npm run seed:demo (chỉ đụng tài khoản @example.com).

const ROOT = path.resolve(__dirname, '..');
const BACKEND_LOG = path.join(OUT, 'backend.log');
// Tài khoản quản trị cho luồng 15: backend tự tạo lúc khởi động nếu chưa có (WBS 4.20)
const ADMIN_EMAIL = 'quantri@example.com';
const ADMIN_PASSWORD = 'QuanTri@2026';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const up = async (url) => {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
};
const waitUp = async (url, label) => {
  for (let i = 0; i < 60; i += 1) {
    if (await up(url)) return;
    await sleep(500);
  }
  throw new Error(`${label} không lên sau 30 giây (${url})`);
};

const seed = () => {
  const r = spawnSync('npm run seed:demo', { cwd: path.join(ROOT, 'backend'), shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Nạp dữ liệu mẫu lỗi:\n${r.stdout}\n${r.stderr}`);
};

/** Bật hai server, chờ sẵn sàng; trả về hàm tắt */
const startServers = async () => {
  if ((await up(`${API}/health`)) || (await up(URL))) {
    throw new Error('Cổng 8080 hoặc 5173 đang có server chạy. Tắt npm run dev ở backend / frontend rồi chạy lại.');
  }
  const log = fs.openSync(BACKEND_LOG, 'w');
  const backend = spawn(process.execPath, ['src/server.js'], {
    cwd: path.join(ROOT, 'backend'),
    env: { ...process.env, SMTP_USER: '', SMTP_PASS: '', NODE_ENV: 'development', ADMIN_EMAIL, ADMIN_PASSWORD },
    stdio: ['ignore', log, log],
  });
  const frontend = spawn(process.execPath, [path.join(ROOT, 'frontend/node_modules/vite/bin/vite.js'), '--port', '5173', '--strictPort'], {
    cwd: path.join(ROOT, 'frontend'),
    stdio: 'ignore',
  });
  const stop = () => {
    backend.kill();
    frontend.kill();
  };
  process.on('SIGINT', () => {
    stop();
    process.exit(130);
  });
  try {
    await waitUp(`${API}/health`, 'Backend');
    await waitUp(URL, 'Frontend');
  } catch (e) {
    stop();
    throw e;
  }
  return stop;
};

module.exports = { ROOT, BACKEND_LOG, ADMIN_EMAIL, ADMIN_PASSWORD, seed, startServers };
