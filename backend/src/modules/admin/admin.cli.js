const os = require('os');
const service = require('./admin.service');

// ── Lệnh quản trị trên máy chủ (US-26): đọc tham số, gọi admin.service, in kết quả ──
// npm run admin -- <lệnh> [mã / email] [--reason "..."] [--by tên] [--all] [--limit N]

const HELP = `Lệnh quản trị Badminton Matching (chạy trong thư mục backend):

  npm run admin -- reports [--all] [--limit N]       Báo cáo đang chờ, theo từng kèo (--all: cả đã xử lý)
  npm run admin -- user <email>                       Tài khoản và lịch sử đăng kèo
  npm run admin -- restore <mã kèo> --reason "..."    Khôi phục kèo đang bị ẩn, đóng báo cáo của kèo
  npm run admin -- hide <mã kèo> --reason "..."       Ẩn hẳn kèo vi phạm, đóng báo cáo của kèo
  npm run admin -- lock <email> --reason "..."        Khóa tài khoản, đăng xuất mọi nơi, ẩn kèo sắp tới của họ
  npm run admin -- unlock <email> --reason "..."      Mở khóa tài khoản
  npm run admin -- accept <mã phản hồi> --reason "..." Chấp nhận phản hồi điểm danh (ghi lại là "Có đến")
  npm run admin -- reject <mã phản hồi> --reason "..." Bác bỏ phản hồi điểm danh
  npm run admin -- log [--limit N]                    Nhật ký thao tác quản trị

  --by <tên>  người làm (mặc định ADMIN_NAME trong .env, không có thì tên tài khoản máy chủ)`;

const COMMANDS = {
    help: { target: false, write: false },
    reports: { target: false, write: false },
    user: { target: true, write: false },
    log: { target: false, write: false },
    restore: { target: true, write: true },
    hide: { target: true, write: true },
    lock: { target: true, write: true },
    unlock: { target: true, write: true },
    accept: { target: true, write: true },
    reject: { target: true, write: true }
};

/**
 * @param {string[]} argv  Tham số sau `--`
 * @param {NodeJS.ProcessEnv} [env]
 */
const parseAdminArgs = (argv, env = process.env) => {
    const [command = 'help', ...rest] = argv;
    const spec = COMMANDS[command];
    if (!spec) throw new Error(`Lệnh không có: ${command}. Xem: npm run admin -- help`);
    const opts = { command, target: null, reason: null, by: env.ADMIN_NAME || os.userInfo().username, all: false, limit: 20 };
    for (let i = 0; i < rest.length; i += 1) {
        const arg = rest[i];
        if (arg === '--all') {
            opts.all = true;
        } else if (['--reason', '--by', '--limit'].includes(arg)) {
            const value = rest[i + 1];
            if (value === undefined || value.startsWith('--')) throw new Error(`Thiếu giá trị cho ${arg}`);
            opts[arg.slice(2)] = value;
            i += 1;
        } else if (!arg.startsWith('--') && spec.target && opts.target === null) {
            opts.target = arg;
        } else {
            throw new Error(`Tham số không hợp lệ: ${arg}`);
        }
    }
    opts.limit = Number(opts.limit);
    if (!Number.isInteger(opts.limit) || opts.limit < 1 || opts.limit > 200) throw new Error('--limit phải là số từ 1 đến 200');
    if (spec.target && !opts.target) throw new Error(`Lệnh ${command} cần mã kèo / email / mã phản hồi`);
    if (spec.write && !opts.reason) throw new Error(`Lệnh ${command} cần lý do: --reason "..."`);
    return opts;
};

// ── In kết quả ──

const TYPE_LABELS = { post_report: 'Báo cáo kèo', not_happened: 'Kèo không diễn ra', attendance_dispute: 'Phản hồi điểm danh' };
const REASON_LABELS = { fake: 'kèo giả', wrong_info: 'sai thông tin', spam: 'quảng cáo', scam: 'lừa đảo, thu tiền trước' };
const RESOLUTION_LABELS = { restored: 'đã khôi phục kèo', removed: 'đã ẩn hẳn kèo', accepted: 'đã chấp nhận', rejected: 'đã bác bỏ' };
const HIDDEN_LABELS = { reports: 'TẠM ẨN (đủ người báo cáo)', admin: 'ĐÃ ẨN (quản trị viên)' };
const STATUS_LABELS = { open: 'còn chỗ', full: 'đủ người', closed: 'đã hủy' };
const ACTION_LABELS = {
    restore_post: 'khôi phục kèo',
    hide_post: 'ẩn kèo',
    lock_user: 'khóa tài khoản',
    unlock_user: 'mở khóa',
    accept_dispute: 'chấp nhận phản hồi',
    reject_dispute: 'bác bỏ phản hồi'
};

const when = (d) =>
    new Date(d).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

const historyLine = (h) => `đã đăng ${h.posts} kèo · hủy ${h.cancelled} · bị báo cáo ${h.reported} · đang ẩn ${h.hidden}`;

const formatReports = (groups) => {
    if (groups.length === 0) return 'Không có báo cáo nào đang chờ.';
    return groups
        .map((g) => {
            const p = g.post;
            const lines = [
                `Kèo ${p.id}  ${p.courtName} (${p.district}), ${when(p.startsAt)}, ${STATUS_LABELS[p.status] ?? p.status}${p.hiddenBy ? ` · ${HIDDEN_LABELS[p.hiddenBy]}` : ''}`,
                `  Chủ kèo: ${g.host.displayName} <${g.host.email ?? '?'}>${g.host.locked ? ' · ĐÃ KHÓA' : ''}`,
                `  Lịch sử chủ kèo: ${historyLine(g.host.history)}`
            ];
            for (const r of g.reports) {
                const reason = r.reason ? ` (${REASON_LABELS[r.reason] ?? r.reason})` : '';
                const done = r.status === 'resolved' ? ` [${RESOLUTION_LABELS[r.resolution] ?? 'đã xử lý'}]` : '';
                lines.push(`  - ${when(r.at)}  ${TYPE_LABELS[r.type] ?? r.type}${reason} · ${r.reporter.displayName} <${r.reporter.email ?? '?'}>${done}`);
                if (r.type === 'attendance_dispute') lines.push(`      Mã phản hồi: ${r.id}`);
                if (r.note) lines.push(`      "${r.note}"`);
            }
            return lines.join('\n');
        })
        .join('\n\n');
};

const formatUser = (u) =>
    [
        `${u.displayName} <${u.email}>  mã ${u.id}${u.lockedAt ? ` · ĐÃ KHÓA từ ${when(u.lockedAt)}` : ''}`,
        `Lịch sử: ${historyLine(u.history)}`,
        ...(u.posts.length ? ['Kèo gần nhất:'] : []),
        ...u.posts.map(
            (p) => `  ${p.id}  ${when(p.startsAt)}  ${p.courtName}, ${STATUS_LABELS[p.status] ?? p.status}${p.hiddenBy ? ` · ${HIDDEN_LABELS[p.hiddenBy]}` : ''}`
        )
    ].join('\n');

const formatLog = (rows) =>
    rows.length === 0
        ? 'Chưa có thao tác quản trị nào.'
        : rows
              .map((a) => {
                  const target = [a.post && `kèo ${a.post}`, a.user && `tài khoản ${a.user}`].filter(Boolean).join(', ');
                  return `${when(a.at)}  ${a.by}: ${ACTION_LABELS[a.action] ?? a.action}${target ? ` (${target})` : ''} · ${a.reason}`;
              })
              .join('\n');

/**
 * Chạy một lệnh, trả về chữ để in.
 * @param {ReturnType<typeof parseAdminArgs>} opts
 * @param {Date} [now]
 */
const runCommand = async (opts, now = new Date()) => {
    const actor = { by: opts.by, reason: opts.reason };
    switch (opts.command) {
        case 'reports':
            return formatReports(await service.listReports({ all: opts.all, limit: opts.limit }));
        case 'user':
            return formatUser(await service.userInfo(opts.target));
        case 'log':
            return formatLog(await service.actionLog(opts.limit));
        case 'restore': {
            const r = await service.restorePost(opts.target, actor, now);
            return `Đã khôi phục kèo ${opts.target}, đóng ${r.resolved} báo cáo.`;
        }
        case 'hide': {
            const r = await service.hidePost(opts.target, actor, now);
            return `Đã ẩn kèo ${opts.target}, đóng ${r.resolved} báo cáo.`;
        }
        case 'lock': {
            const r = await service.lockUser(opts.target, actor, now);
            return `Đã khóa ${r.email}: đăng xuất mọi nơi, ẩn ${r.hiddenPosts} kèo sắp diễn ra.`;
        }
        case 'unlock': {
            const r = await service.unlockUser(opts.target, actor, now);
            return `Đã mở khóa ${r.email}. Kèo đã bị ẩn khi khóa không tự hiện lại (dùng lệnh restore nếu cần).`;
        }
        case 'accept':
        case 'reject': {
            await service.resolveDispute(opts.target, opts.command === 'accept', actor, now);
            return opts.command === 'accept'
                ? 'Đã chấp nhận phản hồi: người này được ghi lại là "Có đến".'
                : 'Đã bác bỏ phản hồi: giữ nguyên ghi nhận vắng.';
        }
        default:
            return HELP;
    }
};

module.exports = { parseAdminArgs, runCommand, HELP };
