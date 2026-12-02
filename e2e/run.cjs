const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { URL, API, OUT } = require('./lib.cjs');

// ── Chạy toàn bộ luồng E2E (WBS 5.3): npm --prefix e2e test [-- 03 08] ──
// Tự bật backend (node src/server.js) và frontend (Vite dev) trên máy, nạp lại dữ liệu mẫu trước mỗi luồng
// (npm run seed:demo, chỉ đụng tài khoản @example.com), chạy từng file NN-*.cjs, in bảng tổng kết.
// Cần: MongoDB chạy dạng replica set như khi phát triển (backend/.env), Chrome đã cài.

const ROOT = path.resolve(__dirname, '..');
const BACKEND_LOG = path.join(OUT, 'backend.log');
const only = process.argv.slice(2);
const flows = fs
  .readdirSync(__dirname)
  .filter((f) => /^\d\d-.+\.cjs$/.test(f))
  .filter((f) => only.length === 0 || only.some((o) => f.startsWith(o)))
  .sort();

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

const runFlow = (file) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [path.join(__dirname, file)], {
      env: { ...process.env, BACKEND_LOG },
      cwd: __dirname,
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill(), 5 * 60_000);
    child.on('close', (code) => {
      clearTimeout(timer);
      const pass = (out.match(/\[ĐẠT\]/g) || []).length;
      const fail = (out.match(/\[LỖI\]/g) || []).length;
      resolve({ file, pass, fail, code, seconds: Math.round((Date.now() - started) / 1000), out });
    });
  });

(async () => {
  if ((await up(`${API}/health`)) || (await up(URL))) {
    console.error('Cổng 8080 hoặc 5173 đang có server chạy. Tắt npm run dev ở backend / frontend rồi chạy lại.');
    process.exit(1);
  }
  const log = fs.openSync(BACKEND_LOG, 'w');
  // SMTP để trống: không bao giờ gửi thư thật khi chạy E2E; mailer in nội dung thư (mã OTP) ra log để luồng đọc
  const backend = spawn(process.execPath, ['src/server.js'], {
    cwd: path.join(ROOT, 'backend'),
    env: { ...process.env, SMTP_USER: '', SMTP_PASS: '', NODE_ENV: 'development' },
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

  const results = [];
  try {
    await waitUp(`${API}/health`, 'Backend');
    await waitUp(URL, 'Frontend');
    for (const file of flows) {
      seed();
      process.stdout.write(`${file} … `);
      const r = await runFlow(file);
      results.push(r);
      console.log(r.fail === 0 && r.code === 0 ? `đạt ${r.pass}/${r.pass} (${r.seconds} giây)` : `LỖI ${r.fail}, đạt ${r.pass} (${r.seconds} giây)`);
      if (r.fail > 0 || r.code !== 0) {
        // In 15 dòng cuối để thấy bước nào hỏng
        console.log(r.out.trim().split('\n').slice(-15).join('\n'));
      }
    }
  } finally {
    stop();
  }

  const total = results.reduce((s, r) => ({ pass: s.pass + r.pass, fail: s.fail + r.fail }), { pass: 0, fail: 0 });
  console.log('\n| Luồng | Đạt | Lỗi | Thời gian |\n|---|:-:|:-:|:-:|');
  for (const r of results) console.log(`| ${r.file.replace('.cjs', '')} | ${r.pass} | ${r.fail} | ${r.seconds} giây |`);
  console.log(`| **Tổng** | **${total.pass}** | **${total.fail}** | |`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  process.exit(total.fail > 0 || results.some((r) => r.code !== 0) ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
