import { useState } from 'react';
import { toApiError } from '../api/client';
import { postsApi } from '../api/posts';
import type { PostDetail } from '../types';
import { formatClock, formatDayMonth } from '../utils/format';
import { Alert, CardTitle } from './ui';

const MAX_NOTE = 300;

type Form = 'dispute' | 'not-happened' | null;

/**
 * Sau buổi chơi (US-28), chỉ người tham gia thấy: phản hồi khi bị chủ kèo ghi "Không đến",
 * báo "Kèo không diễn ra". Cả hai chuyển cho quản trị viên; chủ kèo không thấy ai đã báo kèo không diễn ra.
 */
export default function AfterGameCard({ post, onSaved }: { post: PostDetail; onSaved: (p: PostDetail) => void }) {
  const payment = post.payment;
  const [form, setForm] = useState<Form>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!payment) return null;
  const absent = payment.attended === false;
  const dispute = payment.dispute ?? null;
  const notHappenedAt = payment.notHappenedAt ?? null;
  // Quản trị viên chấp nhận phản hồi (US-26): người này được ghi lại là có đến
  const accepted = !absent && dispute?.resolution === 'accepted';
  if (!absent && !accepted && !notHappenedAt && !payment.canReportNotHappened) return null;

  function open(next: Form) {
    setForm(next);
    setNote('');
    setError(null);
  }

  async function submit() {
    if (form === 'dispute' && !note.trim()) {
      setError('Hãy ghi ngắn lý do.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved(
        form === 'dispute'
          ? await postsApi.disputeAttendance(post.id, note.trim())
          : await postsApi.reportNotHappened(post.id, note.trim()),
      );
      setForm(null);
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  const when = (iso: string) => `${formatClock(iso)} ${formatDayMonth(iso)}`;

  return (
    <section data-testid="after-game" className="card stack" aria-label="Sau buổi chơi">
      <CardTitle icon="flag" className="mt-0">
        Sau buổi chơi
      </CardTitle>

      {absent && (
        <div className="stack">
          <p>Chủ kèo ghi bạn không đến buổi này.</p>
          {dispute ? (
            <p data-testid="dispute-sent" className="hint">
              Bạn đã phản hồi lúc {when(dispute.at)}: “{dispute.note}”.{' '}
              {dispute.resolution === 'rejected'
                ? 'Quản trị viên đã xem và giữ nguyên ghi nhận vắng.'
                : 'Quản trị viên sẽ xem lại.'}
            </p>
          ) : (
            form === null && (
              <div>
                <button type="button" className="btn btn--outline" onClick={() => open('dispute')}>
                  Phản hồi
                </button>
              </div>
            )
          )}
        </div>
      )}

      {accepted && (
        <p data-testid="dispute-accepted" className="hint">
          Quản trị viên đã chấp nhận phản hồi của bạn: bạn được ghi lại là có đến buổi này.
        </p>
      )}

      {notHappenedAt ? (
        <p data-testid="not-happened-sent" className="hint">
          Bạn đã báo kèo này không diễn ra lúc {when(notHappenedAt)}.
        </p>
      ) : (
        payment.canReportNotHappened &&
        form === null && (
          <div>
            <button type="button" className="btn btn--link" onClick={() => open('not-happened')}>
              Kèo không diễn ra?
            </button>
          </div>
        )
      )}

      {form && (
        <div className="stack">
          <div className="field">
            <label htmlFor="after-game-note" className="label">
              {form === 'dispute' ? 'Vì sao ghi vắng là sai?' : 'Ghi chú (không bắt buộc)'}
            </label>
            <textarea
              id="after-game-note"
              rows={3}
              className="input"
              maxLength={MAX_NOTE}
              placeholder={form === 'dispute' ? 'Ví dụ: tôi có đến, chỉ muộn 15 phút' : 'Ví dụ: sân đóng cửa, chủ kèo không đến'}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
            />
          </div>
          <p className="hint">
            {form === 'dispute'
              ? 'Phản hồi được chuyển cho quản trị viên xem lại. Chủ kèo chỉ thấy bạn đã phản hồi.'
              : 'Báo cáo được chuyển cho quản trị viên xem lại. Chủ kèo không biết ai đã báo.'}
          </p>
          {error && <Alert>{error}</Alert>}
          <div className="form-footer">
            <button type="button" className="btn btn--outline" disabled={busy} onClick={() => open(null)}>
              Hủy
            </button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={submit}>
              {busy ? 'Đang gửi…' : form === 'dispute' ? 'Gửi phản hồi' : 'Gửi báo cáo'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
