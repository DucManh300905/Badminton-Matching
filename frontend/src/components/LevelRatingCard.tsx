import { useState } from 'react';
import { toApiError } from '../api/client';
import { postsApi } from '../api/posts';
import type { LevelVerdict, PostDetail } from '../types';
import { LEVEL_LABELS } from '../utils/constants';
import { VERDICT_OPTIONS } from '../utils/levelRating';
import { Alert, Avatar, CardTitle } from './ui';

/**
 * Đánh giá trình độ sau buổi chơi (US-21): người trong kèo chấm những người có mặt (cả chủ kèo) so với mức họ đăng ký.
 * Mỗi người chấm mỗi người một lần, sửa lại được; không ai thấy ai đã chấm mình.
 */
export default function LevelRatingCard({ post, onSaved }: { post: PostDetail; onSaved: (p: PostDetail) => void }) {
  const rating = post.rating;
  // Lượt đã lưu (để biết lượt nào mới / đã đổi) và lựa chọn đang chọn
  const [savedMine, setSavedMine] = useState<Record<string, LevelVerdict>>(() => ({ ...(rating?.mine ?? {}) }));
  const [picked, setPicked] = useState<Record<string, LevelVerdict>>(() => ({ ...(rating?.mine ?? {}) }));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (!rating?.canRate || rating.targets.length === 0) return null;

  const changed = rating.targets.filter((t) => picked[t.id] && picked[t.id] !== savedMine[t.id]);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const saved = await postsApi.rateLevels(
        post.id,
        changed.map((t) => ({ userId: t.id, verdict: picked[t.id] })),
      );
      setSavedMine({ ...(saved.rating?.mine ?? {}) });
      setPicked({ ...(saved.rating?.mine ?? {}) });
      setMessage({ tone: 'success', text: 'Đã lưu đánh giá.' });
      onSaved(saved);
    } catch (err) {
      setMessage({ tone: 'error', text: toApiError(err).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-testid="level-rating" className="card stack" aria-label="Đánh giá trình độ">
      <CardTitle icon="level" className="mt-0">
        Đánh giá trình độ
      </CardTitle>
      <p className="hint">
        Trình độ thực tế của mỗi người so với mức họ đăng ký. Người được đánh giá không biết ai đã chấm; kết quả chỉ hiện khi
        có từ 3 lượt.
      </p>
      <ul className="rating-list">
        {rating.targets.map((t) => (
          <li key={t.id} className="rating-list__item">
            <div className="rating-list__who">
              <Avatar name={t.displayName} url={t.avatarUrl} size="xs" />
              <span>
                <strong>{t.displayName}</strong>
                <span className="hint">
                  {' '}
                  {t.isHost ? 'Chủ kèo · ' : ''}
                  {t.level ? LEVEL_LABELS[t.level] : '—'}
                </span>
              </span>
            </div>
            <fieldset className="report-reasons">
              <legend className="sr-only">Trình độ của {t.displayName}</legend>
              <div className="chips">
                {VERDICT_OPTIONS.map(([key, label]) => (
                  <label key={key} className={`chip${picked[t.id] === key ? ' chip--on' : ''}`}>
                    <input
                      type="radio"
                      name={`rating-${t.id}`}
                      className="sr-only"
                      value={key}
                      checked={picked[t.id] === key}
                      onChange={() => {
                        setPicked((p) => ({ ...p, [t.id]: key }));
                        setMessage(null);
                      }}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="form-footer">
        <button type="button" className="btn btn--primary" disabled={busy || changed.length === 0} onClick={save}>
          {busy ? 'Đang lưu…' : 'Lưu đánh giá'}
        </button>
      </div>
    </section>
  );
}
