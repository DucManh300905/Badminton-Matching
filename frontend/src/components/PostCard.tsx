import { Link } from 'react-router';
import type { PostSummary, SlotNeed } from '../types';
import { formatClock, formatDuration, formatLevelRange, formatPrice, formatSlots, formatDayMonth } from '../utils/format';
import Icon from './Icon';
import { Cover } from './PostCover';
import { Avatar } from './ui';

interface Props {
  post: PostSummary;
  /** Truyền vào để đánh dấu kèo đã diễn ra (trang "Lịch sử"); khi đó cột trái hiện ngày thay cho thời lượng */
  now?: number;
}

type Tone = 'open' | 'full' | 'closed';

/** Nhãn trạng thái: Đã hủy · Đã diễn ra · Đủ người · Còn … */
function statusBadge(post: PostSummary, now?: number): { text: string; tone: Tone } {
  if (post.status === 'closed') return { text: 'Đã hủy', tone: 'closed' };
  if (now !== undefined && new Date(post.startsAt).getTime() <= now) return { text: 'Đã diễn ra', tone: 'full' };
  if (post.status === 'full') return { text: 'Đủ người', tone: 'full' };
  const left = post.remaining.male + post.remaining.female + post.remaining.any;
  return { text: `Còn ${left} chỗ`, tone: 'open' };
}

const total = (s: SlotNeed) => s.male + s.female + s.any;

/** Vạch số chỗ: mỗi vạch một chỗ, vạch đậm là chỗ đã có người (tối đa 10 vạch) */
function SeatPips({ slots, remaining }: { slots: SlotNeed; remaining: SlotNeed }) {
  const all = Math.min(total(slots), 10);
  const taken = Math.min(all, Math.max(0, total(slots) - total(remaining)));
  return (
    <span className="seat-pips" aria-hidden="true">
      {Array.from({ length: all }, (_, i) => (
        <i key={i} className={i < taken ? 'seat-pips__on' : undefined} />
      ))}
    </span>
  );
}

/**
 * Thẻ kèo trong danh sách: cột trái là giờ chơi (thông tin quan trọng nhất khi chọn kèo),
 * bên phải là sân, khu vực, số chỗ còn, trình độ, giá. Ảnh bìa chỉ hiện khi chủ kèo có tải ảnh thật.
 */
export default function PostCard({ post, now }: Props) {
  const badge = statusBadge(post, now);
  const needed = badge.tone === 'open' ? formatSlots(post.remaining) : '';
  const showDate = now !== undefined;

  return (
    <Link
      to={`/keo/${post.id}`}
      data-testid="post-card"
      className={`post-card${badge.tone === 'open' ? '' : ' post-card--dim'}`}
      aria-label={`Kèo ${post.courtName}`}
    >
      <div className="post-card__time">
        {showDate ? (
          <>
            <strong>{formatDayMonth(post.startsAt).split(' ')[1]}</strong>
            <span>
              {formatDayMonth(post.startsAt).split(' ')[0]} · {formatClock(post.startsAt)}
            </span>
          </>
        ) : (
          <>
            <strong>{formatClock(post.startsAt)}</strong>
            <span>{formatDuration(post.startsAt, post.endsAt)}</span>
          </>
        )}
      </div>

      <div className="post-card__body">
        <div className="post-card__head">
          <div className="post-card__names">
            <h3 data-testid="post-card-title" className="post-card__title">
              {post.courtName}
            </h3>
            <p className="post-card__where">
              <Icon name="mapPin" size={14} />
              <span data-testid="post-card-area" className="post-card__area">
                {post.district}
              </span>
              <span aria-hidden="true">·</span>
              <Avatar name={post.author.displayName} url={post.author.avatarUrl} size="xs" />
              <span className="post-card__host">{post.author.displayName}</span>
            </p>
          </div>
          {post.coverUrl && <Cover url={post.coverUrl} className="cover--thumb" />}
        </div>

        <p className="post-card__seats">
          <SeatPips slots={post.slots} remaining={post.remaining} />
          <span className={`post-card__status post-card__status--${badge.tone}`}>{badge.text}</span>
          {needed && <span className="post-card__need">{needed}</span>}
        </p>

        <div className="post-card__foot">
          <span className="post-card__level">
            <Icon name="level" size={14} />
            {formatLevelRange(post.levelMin, post.levelMax)}
          </span>
          <span className="post-card__price">
            {formatPrice(post.pricePerPerson)}
            {post.pricePerPerson > 0 && <small>/người</small>}
          </span>
        </div>
      </div>
    </Link>
  );
}
