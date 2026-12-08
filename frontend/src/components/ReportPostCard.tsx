import { useState } from 'react';
import { toApiError } from '../api/client';
import { postsApi } from '../api/posts';
import type { PostDetail, ReportReason } from '../types';
import { formatClock, formatDayMonth } from '../utils/format';
import Icon from './Icon';
import { Alert, CardTitle } from './ui';

const MAX_NOTE = 300;

const REPORT_REASONS: [ReportReason, string][] = [
  ['fake', 'Kèo giả'],
  ['wrong_info', 'Sai thông tin'],
  ['spam', 'Quảng cáo'],
  ['scam', 'Lừa đảo, thu tiền trước'],
];

const labelOf = (reason: ReportReason) => REPORT_REASONS.find(([k]) => k === reason)?.[1] ?? reason;

/**
 * Báo cáo kèo có dấu hiệu giả (US-25): người đã đăng nhập, không phải chủ kèo, mỗi kèo một lần.
 * Báo cáo chuyển cho quản trị viên; chủ kèo không biết ai đã báo. Đủ 3 người báo thì kèo tạm ẩn (BR-20).
 */
export default function ReportPostCard({ post, onSaved }: { post: PostDetail; onSaved: (p: PostDetail) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (post.myReport === undefined) return null;

  if (post.myReport) {
    const at = post.myReport.at;
    return (
      <p data-testid="report-sent" className="hint report-post">
        Bạn đã báo cáo kèo này lúc {formatClock(at)} {formatDayMonth(at)} ({labelOf(post.myReport.reason)}). Quản trị viên sẽ
        xem lại.
      </p>
    );
  }

  if (!open) {
    return (
      <div className="report-post">
        <button type="button" className="btn btn--link" onClick={() => setOpen(true)}>
          <Icon name="flag" size={16} />
          Báo cáo kèo này
        </button>
      </div>
    );
  }

  function close() {
    setOpen(false);
    setReason(null);
    setNote('');
    setError(null);
  }

  async function submit() {
    if (!reason) {
      setError('Hãy chọn lý do.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved(await postsApi.reportPost(post.id, reason, note.trim()));
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-testid="report-post" className="card stack" aria-label="Báo cáo kèo">
      <CardTitle icon="flag" className="mt-0">
        Báo cáo kèo
      </CardTitle>
      <fieldset className="report-reasons field">
        <legend className="label">Lý do</legend>
        <div className="chips">
          {REPORT_REASONS.map(([key, label]) => (
            <label key={key} className={`chip${reason === key ? ' chip--on' : ''}`}>
              <input
                type="radio"
                name="report-reason"
                className="sr-only"
                value={key}
                checked={reason === key}
                onChange={() => {
                  setReason(key);
                  setError(null);
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="report-note" className="label">
          Ghi chú (không bắt buộc)
        </label>
        <textarea
          id="report-note"
          rows={3}
          className="input"
          maxLength={MAX_NOTE}
          placeholder="Ví dụ: gọi tới sân thì không có lịch đặt"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <p className="hint">
        Báo cáo được chuyển cho quản trị viên kiểm tra. Chủ kèo không biết ai đã báo cáo. Kèo có từ 3 người báo cáo sẽ tạm ẩn
        khỏi danh sách.
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="form-footer">
        <button type="button" className="btn btn--outline" disabled={busy} onClick={close}>
          Hủy
        </button>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={submit}>
          {busy ? 'Đang gửi…' : 'Gửi báo cáo'}
        </button>
      </div>
    </section>
  );
}
