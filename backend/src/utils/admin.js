require('dotenv').config();
const readline = require('readline');
const { EOL } = require('os');
const mongoose = require('../config/mongoose');
const { parseAdminArgs, runCommand, needsPassword, HELP } = require('../modules/admin/admin.cli');

// ── Lệnh quản trị trên máy chủ (US-26, WBS 4.20) ──
// npm run admin -- help   (xem docs/DEPLOY.md mục 10)

const PASSWORD_PROMPTS = ['Mật khẩu mới (tối thiểu 8 ký tự): ', 'Nhập lại mật khẩu: '];

/**
 * Hỏi mật khẩu hai lần, không hiện chữ đã gõ (mật khẩu không nằm trong lịch sử lệnh hay trên màn hình).
 * Một bộ đọc cho cả hai lần hỏi: khi nhập qua pipe, dòng thứ hai không bị bộ đọc đầu nuốt mất.
 */
const askPassword = () =>
    new Promise((resolve, reject) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
        rl._writeToOutput = () => {};
        const answers = [];
        rl.on('line', (line) => {
            process.stdout.write(EOL);
            answers.push(line);
            if (answers.length < PASSWORD_PROMPTS.length) {
                process.stdout.write(PASSWORD_PROMPTS[answers.length]);
                return;
            }
            rl.close();
        });
        rl.on('close', () => {
            if (answers.length < PASSWORD_PROMPTS.length) reject(new Error('Chưa nhập đủ mật khẩu'));
            else if (answers[0] !== answers[1]) reject(new Error('Hai lần nhập mật khẩu không khớp'));
            else resolve(answers[0]);
        });
        process.stdout.write(PASSWORD_PROMPTS[0]);
    });

const run = async () => {
    const opts = parseAdminArgs(process.argv.slice(2));
    if (opts.command === 'help') {
        console.log(HELP);
        return;
    }
    if (!process.env.MONGODB_URI) throw new Error('Missing MONGODB_URI in .env');
    const password = needsPassword(opts.command) ? await askPassword() : undefined;
    await mongoose.connect(process.env.MONGODB_URI);
    console.log(await runCommand({ ...opts, password }));
};

run()
    .catch((err) => {
        console.error(`Lỗi: ${err.message}`);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
