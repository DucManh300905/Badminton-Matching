import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { chatsApi } from '../api/chats';
import { toApiError } from '../api/client';
import { postsApi } from '../api/posts';
import PageHeader from '../components/PageHeader';
import Lightbox from '../components/Lightbox';
import PaymentCard from '../components/PaymentCard';
import PhoneLinks from '../components/PhoneLinks';
import { ContactPhoneEditor, PhonePrompt } from '../components/ContactPhone';
import BillsCard from '../components/BillsCard';
import CostsCard, { AttendanceCard } from '../components/CostsCard';
import Icon, { type IconName } from '../components/Icon';
import { PostCoverBanner } from '../components/PostCover';
import ShareButtons from '../components/ShareButtons';
import { Alert, Avatar, CardTitle, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import type { PostDetail } from '../types';
import { GENDER_LABELS, LEVEL_LABELS } from '../utils/constants';
import { formatClock, formatDuration, formatLevelRange, formatMoney, formatPrice, toDateInput } from '../utils/format';
import { dateLabel } from '../utils/postFilter';

const SLOT_LABELS = { male: 'chỗ nam', female: 'chỗ nữ', any: 'chỗ chung' } as const;
const SLOT_ROWS = [
  ['male', 'Nam'],
  ['female', 'Nữ'],
  ['any', 'Chung'],
] as const;

type Action = 'join' | 'leave' | 'cancel';

const CRUMBS = [{ to: '/', label: 'Danh sách kèo' }];

/** Nhãn ô thông tin kèm icon */
function InfoLabel({ icon, children }: { icon: IconName; children: string }) {
  return (
    <dt>
      <Icon name={icon} size={16} />
      {children}
    </dt>
  );
}

/** Ô ghế theo loại chỗ (Nam / Nữ / Chung): số chỗ còn và chấm cho từng chỗ, chấm đậm là đã có người */
function SeatGrid({ post }: { post: PostDetail }) {
  const rows = SLOT_ROWS.filter(([k]) => post.slots[k] > 0);
  return (
    <ul data-testid="seat-grid" className="seat-grid">
      {rows.map(([k, label]) => {
        const left = post.remaining[k];
        const taken = post.slots[k] - left;
        return (
          <li key={k} data-testid="seat-cell" className={`seat-cell${left === 0 ? ' seat-cell--full' : ''}`}>
            <span className="seat-cell__label">{label}</span>
            <strong>{left > 0 ? `Còn ${left}` : 'Đủ'}</strong>
            <span className="seat-cell__count">
              {taken}/{post.slots[k]} người
            </span>
            <span className="seat-dots" aria-hidden="true">
              {Array.from({ length: Math.min(post.slots[k], 12) }, (_, i) => (
                <i key={i} className={i < taken ? 'seat-dots__on' : undefined} />
              ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default function PostDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Thời điểm mở trang, dùng để biết kèo đã bắt đầu chưa
  const [openedAt] = useState(() => Date.now());
  const navigate = useNavigate();
  // Chủ kèo xem ảnh chuyển khoản của một người (WBS 4.14)
  const [proofView, setProofView] = useState<{ name: string; urls: string[] } | null>(null);
  // Vừa tham gia mà hồ sơ chưa có số điện thoại → mời thêm số (WBS 4.16)
  const [askPhone, setAskPhone] = useState(false);

  /** Nhắn riêng với một người cùng kèo (WBS 4.13) */
  async function messageTo(userId: string) {
    setActionError(null);
    try {
      navigate(`/lich-su/tin-nhan/${await chatsApi.directWith(userId)}`);
    } catch (e) {
      setActionError(toApiError(e).message);
    }
  }

  useEffect(() => {
    postsApi
      .get(id)
      .then(setPost)
      .catch((e) => setLoadError(toApiError(e).message));
  }, [id]);

  async function act(action: Action) {
    if (action === 'cancel' && !window.confirm('Hủy kèo này? Người đã tham gia sẽ thấy kèo bị hủy.')) return;
    setBusy(true);
    setActionError(null);
    try {
      setPost(await postsApi[action](id));
      if (action === 'join' && user && !user.phone) setAskPhone(true);
      if (action === 'leave') setAskPhone(false);
    } catch (e) {
      setActionError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  }

  async function togglePaid(userId: string, paid: boolean) {
    setBusy(true);
    setActionError(null);
    try {
      setPost(await postsApi.setPaid(id, userId, paid));
    } catch (e) {
      setActionError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  }

  if (loadError || !post) {
    return (
      <>
        <PageHeader title="Chi tiết kèo" breadcrumbs={CRUMBS} />
        {loadError ? <Alert>{loadError}</Alert> : <Spinner />}
      </>
    );
  }

  const isAuthor = user?.id === post.author.id;
  const payment = post.payment;
  const hasJoined = !!user && post.participants.some((p) => p.id === user.id);
  const started = new Date(post.startsAt).getTime() <= openedAt;
  const total = post.slots.male + post.slots.female + post.slots.any;
  const left = post.remaining.male + post.remaining.female + post.remaining.any;
  const badge =
    post.status === 'closed'
      ? { text: 'Đã hủy', tone: 'closed' }
      : post.status === 'full'
        ? { text: 'Đủ người', tone: 'full' }
        : { text: `Còn ${left} chỗ`, tone: 'open' };

  // Nút hành động chính, nằm ở thanh dính đáy trang
  const actionButton = !user ? (
    <Link to="/dang-nhap" state={{ from: `/keo/${post.id}` }} className="btn btn--primary btn--block btn--lg">
      Đăng nhập để tham gia
    </Link>
  ) : isAuthor ? (
    <button type="button" className="btn btn--danger btn--block" disabled={busy} onClick={() => act('cancel')}>
      Hủy kèo
    </button>
  ) : hasJoined ? (
    <button type="button" className="btn btn--danger btn--block" disabled={busy} onClick={() => act('leave')}>
      Rời kèo
    </button>
  ) : (
    <button
      type="button"
      className="btn btn--accent btn--block btn--lg"
      disabled={busy || post.status !== 'open'}
      onClick={() => act('join')}
    >
      {post.status === 'open' ? 'Tham gia kèo' : 'Đã đủ người'}
    </button>
  );

  return (
    <>
      <PageHeader breadcrumbs={CRUMBS} title={post.courtName} subtitle={post.district} />

      <section data-testid="detail-hero" className="detail-hero" aria-label="Tóm tắt kèo">
        <div className="detail-hero__top">
          <span className="detail-hero__day">{dateLabel(
              toDateInput(new Date(post.startsAt)),
              toDateInput(new Date(openedAt)),
              toDateInput(new Date(openedAt + 24 * 3600 * 1000)),
            )}</span>
          <span className={`badge badge--${badge.tone}`}>{badge.text}</span>
        </div>
        <p className="detail-hero__time">
          {formatClock(post.startsAt)}–{formatClock(post.endsAt)}
          <small>{formatDuration(post.startsAt, post.endsAt)}</small>
        </p>
        <p className="detail-hero__where">
          <Icon name="mapPin" size={16} />
          <span>{post.address ? `${post.address}, ${post.district}` : post.district}</span>
        </p>
        <dl className="detail-hero__facts">
          <div>
            <dt>Chi phí dự kiến</dt>
            <dd>
              {formatPrice(post.pricePerPerson)}
              {post.pricePerPerson > 0 && <small>/người</small>}
            </dd>
          </div>
          <div>
            <dt>Trình độ</dt>
            <dd>{formatLevelRange(post.levelMin, post.levelMax)}</dd>
          </div>
        </dl>
      </section>

      <PostCoverBanner post={post} canEdit={isAuthor && post.status !== 'closed'} onSaved={setPost} />

      {askPhone && hasJoined && !user?.phone && <PhonePrompt onClose={() => setAskPhone(false)} />}

      <div className="detail-layout">
        <div className="stack">
          <section className="card" aria-label="Chỗ trống">
            <div className="action-card__status">
              <CardTitle icon="users" className="mt-0">
                Chỗ trống
              </CardTitle>
              <span className="hint">
                {post.participants.length}/{total} người
              </span>
            </div>
            <SeatGrid post={post} />

            {actionError && (
              <div className="notice">
                <Alert>{actionError}</Alert>
              </div>
            )}

            {post.status === 'closed' ? (
              <p className="hint">Chủ kèo đã hủy kèo này.</p>
            ) : started ? (
              <p className="hint">Kèo đã bắt đầu.</p>
            ) : (
              isAuthor && <p className="hint">Đây là kèo của bạn.</p>
            )}
            <ShareButtons post={post} />
          </section>

          <article className="card stack">
            <CardTitle icon="info">Thông tin kèo</CardTitle>
            <dl className="info-grid">
              <div>
                <InfoLabel icon="user">Chủ kèo</InfoLabel>
                <dd data-testid="host-contact" className="info-grid__person">
                  <Avatar name={post.author.displayName} url={post.author.avatarUrl} size="xs" />
                  {post.author.displayName}
                  {hasJoined && <PhoneLinks phone={post.author.phone} name={post.author.displayName} />}
                  {isAuthor && post.status !== 'closed' && <ContactPhoneEditor post={post} onSaved={setPost} />}
                  {hasJoined && (
                    <button
                      type="button"
                      className="icon-btn icon-btn--chat"
                      aria-label={`Nhắn riêng cho ${post.author.displayName}`}
                      onClick={() => messageTo(post.author.id)}
                    >
                      <Icon name="chat" size={18} />
                    </button>
                  )}
                </dd>
              </div>
              <div>
                <InfoLabel icon="court">Sân</InfoLabel>
                <dd>{post.courtName}</dd>
              </div>
            </dl>
            {post.note && (
              <p className="note note--icon">
                <Icon name="note" size={16} />
                <span>{post.note}</span>
              </p>
            )}
          </article>

          <section className="card">
            <div className="action-card__status">
              <CardTitle icon="users" className="mt-0">
                Người tham gia ({post.participants.length}/{total})
              </CardTitle>
              {(isAuthor || hasJoined) && (
                <Link to={`/lich-su/tin-nhan/p-${post.id}`} className="btn btn--sm btn--outline">
                  <Icon name="chat" size={16} />
                  Nhắn nhóm
                </Link>
              )}
            </div>
            {isAuthor && payment?.hasCosts && payment.summary.participantCount > 0 && (
              <p className="pay-summary">
                Đã thu {payment.summary.paidCount}/{payment.summary.participantCount} người ·{' '}
                <strong>{formatMoney(payment.summary.collected)}</strong> / {formatMoney(payment.summary.expected)}
              </p>
            )}
            {isAuthor && payment?.hasCosts && !payment.bank && post.status !== 'closed' && (
              <div className="notice">
                <Alert tone="info">
                  Thêm số tài khoản để người chơi chuyển tiền bằng mã QR:{' '}
                  <Link to="/tai-khoan/ho-so">mở Hồ sơ cá nhân</Link>.
                </Alert>
              </div>
            )}
            {isAuthor && (post.lateLeaves?.length ?? 0) > 0 && (
              <div className="notice">
                <Alert tone="info">
                  Đã rời sát giờ:{' '}
                  {post.lateLeaves!.map((l) => `${l.displayName} (${formatClock(l.at)})`).join(', ')}
                </Alert>
              </div>
            )}
            {post.participants.length === 0 ? (
              <p className="hint">Chưa có ai. Hãy là người đầu tiên!</p>
            ) : (
              <ul className="people">
                {post.participants.map((p) => (
                  <li key={p.id}>
                    <Avatar name={p.displayName} url={p.avatarUrl} size="sm" />
                    <div className="people__body">
                      <p className="people__name">{p.displayName}</p>
                      <p className="people__info">
                        {p.gender ? GENDER_LABELS[p.gender] : '—'} · {p.level ? LEVEL_LABELS[p.level] : '—'} ·{' '}
                        {SLOT_LABELS[p.slot]}
                        {p.attended === false && ' · vắng'}
                      </p>
                      {(isAuthor || hasJoined) && <PhoneLinks phone={p.phone} name={p.displayName} />}
                      {isAuthor && (p.proofs?.length ?? 0) > 0 && (
                        <p data-testid="people-proofs" className="people__proofs">
                          {p.pendingProof && <span data-testid="proof-pending" className="badge badge--warn">Chờ xác nhận</span>}
                          <button
                            type="button"
                            className="btn btn--link"
                            onClick={() => setProofView({ name: p.displayName, urls: p.proofs!.map((x) => x.url) })}
                          >
                            Xem ảnh chuyển khoản ({p.proofs!.length})
                          </button>
                        </p>
                      )}
                    </div>
                    {(isAuthor || hasJoined) && p.id !== user?.id && (
                      <button
                        type="button"
                        className="icon-btn icon-btn--chat"
                        aria-label={`Nhắn riêng cho ${p.displayName}`}
                        onClick={() => messageTo(p.id)}
                      >
                        <Icon name="chat" size={18} />
                      </button>
                    )}
                    {p.paid !== undefined && p.amountDue === 0 && p.attended === false && (
                      <span className="badge badge--closed">Vắng</span>
                    )}
                    {p.paid !== undefined &&
                      (p.amountDue ?? 0) > 0 &&
                      (isAuthor && post.status !== 'closed' ? (
                        <button
                          type="button"
                          data-testid="paid-toggle" className={`paid-toggle${p.paid ? ' paid-toggle--on' : ''}${p.paymentStatus === 'owe' ? ' paid-toggle--owe' : ''}`}
                          aria-pressed={p.paid}
                          disabled={busy}
                          onClick={() => togglePaid(p.id, !p.paid)}
                        >
                          {p.paymentStatus === 'owe' ? 'Còn thiếu' : p.paid ? 'Đã trả' : 'Chưa trả'}
                        </button>
                      ) : (
                        <span
                          className={`badge badge--${p.paymentStatus === 'owe' ? 'closed' : p.paid ? 'open' : 'full'}`}
                        >
                          {p.paymentStatus === 'owe' ? 'Còn thiếu' : p.paid ? 'Đã trả' : 'Chưa trả'}
                        </span>
                      ))}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {post.costs && <CostsCard post={post} isAuthor={isAuthor} onSaved={setPost} />}
          {post.costs && <BillsCard post={post} isAuthor={isAuthor} onSaved={setPost} />}
          {isAuthor && payment?.canMarkAttendance && (
            <AttendanceCard
              key={post.participants.map((p) => `${p.id}${p.attended}`).join()}
              post={post}
              onSaved={setPost}
            />
          )}
          {hasJoined && payment && post.status !== 'closed' && (
            <PaymentCard payment={payment} postId={post.id} onSaved={setPost} />
          )}
        </div>
      </div>

      {proofView && (
        <Lightbox
          urls={proofView.urls}
          index={0}
          label={`Ảnh chuyển khoản của ${proofView.name}`}
          onClose={() => setProofView(null)}
        />
      )}

      {/* Nút chính (Tham gia / Rời / Hủy kèo) dính ở đáy: trên thanh tab (điện thoại) hoặc theo cột nội dung (máy tính) */}
      {post.status !== 'closed' && !started && (
        <div className="action-bar">
          <div className="action-bar__info">
            <strong>{formatPrice(post.pricePerPerson)}</strong>
            <span>{badge.text}</span>
          </div>
          {actionButton}
        </div>
      )}
    </>
  );
}
