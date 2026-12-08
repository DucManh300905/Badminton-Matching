require('dotenv').config();
const mongoose = require('../config/mongoose');
const { parseAdminArgs, runCommand, HELP } = require('../modules/admin/admin.cli');

// ── Lệnh quản trị trên máy chủ (US-26) ──
// npm run admin -- help   (xem docs/DEPLOY.md mục 10)

const run = async () => {
    const opts = parseAdminArgs(process.argv.slice(2));
    if (opts.command === 'help') {
        console.log(HELP);
        return;
    }
    if (!process.env.MONGODB_URI) throw new Error('Missing MONGODB_URI in .env');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log(await runCommand(opts));
};

run()
    .catch((err) => {
        console.error(`Lỗi: ${err.message}`);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
