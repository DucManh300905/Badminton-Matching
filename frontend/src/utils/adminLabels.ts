import type { AdminActionRow, AdminActionType, AdminReportType, AdminResolution, HostHistory, PostStatus, ReportReason } from '../types';

// ── Nhãn tiếng Việt cho trang quản trị (cùng cách gọi với lệnh npm run admin) ──

export const REPORT_TYPE_LABELS: Record<AdminReportType, string> = {
  post_report: 'Báo cáo kèo',
  not_happened: 'Kèo không diễn ra',
  attendance_dispute: 'Phản hồi điểm danh',
};

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  fake: 'Kèo giả',
  wrong_info: 'Sai thông tin',
  spam: 'Quảng cáo',
  scam: 'Lừa đảo, thu tiền trước',
};

export const RESOLUTION_LABELS: Record<AdminResolution, string> = {
  restored: 'Đã khôi phục kèo',
  removed: 'Đã ẩn hẳn kèo',
  accepted: 'Đã chấp nhận',
  rejected: 'Đã bác bỏ',
};

export const HIDDEN_LABELS = { reports: 'Tạm ẩn (đủ người báo cáo)', admin: 'Đã ẩn (quản trị viên)' } as const;

export const POST_STATUS_LABELS: Record<PostStatus, string> = { open: 'Còn chỗ', full: 'Đủ người', closed: 'Đã hủy' };

export const ACTION_LABELS: Record<AdminActionType, string> = {
  restore_post: 'Khôi phục kèo',
  hide_post: 'Ẩn kèo',
  lock_user: 'Khóa tài khoản',
  unlock_user: 'Mở khóa tài khoản',
  accept_dispute: 'Chấp nhận phản hồi điểm danh',
  reject_dispute: 'Bác bỏ phản hồi điểm danh',
  create_admin: 'Tạo tài khoản quản trị',
  reset_admin_password: 'Đặt lại mật khẩu quản trị',
  remove_admin: 'Xóa tài khoản quản trị',
  export_research: 'Tải số liệu nghiên cứu',
};

/** "đã đăng 4 kèo · hủy 1 · bị báo cáo 2 · đang ẩn 1" */
export const historyLine = (h: HostHistory) =>
  `Đã đăng ${h.posts} kèo · hủy ${h.cancelled} · bị báo cáo ${h.reported} · đang ẩn ${h.hidden}`;

/** Đối tượng của một dòng nhật ký: "tài khoản a@b.vn", "kèo 65f…", "quản trị x@y.vn" */
export function actionTarget(a: AdminActionRow): string {
  return [a.user && `tài khoản ${a.user}`, a.post && `kèo ${a.post}`, a.admin && `quản trị ${a.admin}`].filter(Boolean).join(', ');
}

/** "09/12/2026 14:05" theo giờ máy */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
