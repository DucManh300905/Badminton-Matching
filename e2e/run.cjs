const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { OUT } = require('./lib.cjs');
const { BACKEND_LOG, seed, startServers } = require('./servers.cjs');

// ── Chạy toàn bộ luồng E2E (WBS 5.3): npm --prefix e2e test [-- 03 08] ──
// Tự bật backend và frontend trên máy (servers.cjs), nạp lại dữ liệu mẫu trước mỗi luồng,
// chạy từng file NN-*.cjs, in bảng tổng kết.
// Cần: MongoDB chạy dạng replica set như khi phát triển (backend/.env), Chrome đã cài.

const only = process.argv.slice(2);
const flows = fs
  .readdirSync(__dirname)
  .filter((f) => /^\d\d-.+\.cjs$/.test(f))
  .filter((f) => only.length === 0 || only.some((o) => f.startsWith(o)))
  .sort();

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
  const stop = await startServers();

  const results = [];
  try {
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
