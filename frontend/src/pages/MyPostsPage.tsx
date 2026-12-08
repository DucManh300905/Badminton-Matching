import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toApiError } from '../api/client';
import { usersApi, type MyPosts } from '../api/users';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import ChatList from '../components/ChatList';
import PhoneLinks from '../components/PhoneLinks';
import SpendingCard from '../components/SpendingCard';
import PostCard from '../components/PostCard';
import { Alert, CountBadge, Spinner } from '../components/ui';
import { useChat } from '../context/ChatContext';

type PostTab = 'joined' | 'authored';
type Tab = PostTab | 'messages';

const TABS: { key: PostTab; label: string; empty: string }[] = [
  { key: 'joined', label: 'Đã tham gia', empty: 'Bạn chưa tham gia kèo nào.' },
  { key: 'authored', label: 'Đã đăng', empty: 'Bạn chưa đăng kèo nào.' },
];

/** Lịch sử (trước là "Kèo của tôi"): kèo đã tham gia, đã đăng và tin nhắn (WBS 4.13) */
export default function MyPostsPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = raw === 'authored' || raw === 'messages' ? raw : 'joined';
  const { unread } = useChat();
  const [data, setData] = useState<MyPosts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    usersApi
      .myPosts()
      .then(setData)
      .catch((e) => setError(toApiError(e).message));
  }, []);

  const current = TABS.find((t) => t.key === tab);
  const posts = tab === 'messages' ? [] : (data?.[tab] ?? []);
  // Chia hai nhóm: sắp diễn ra (gần nhất trước) và đã diễn ra (mới nhất trước)
  const upcoming = posts
    .filter((p) => new Date(p.startsAt).getTime() > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = posts
    .filter((p) => new Date(p.startsAt).getTime() <= now)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const groups = (
    [
      ['Sắp diễn ra', upcoming],
      ['Đã diễn ra', past],
    ] as const
  ).filter(([, list]) => list.length > 0);

  return (
    <>
      <PageHeader title="Lịch sử" subtitle="Kèo đã tham gia, đã đăng và tin nhắn" />

      <SpendingCard />

      <div data-testid="history-tabs" className="tabs" role="tablist" aria-label="Loại kèo">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={t.key === tab}
            onClick={() => setParams({ tab: t.key }, { replace: true })}
          >
            {t.label}
            {data ? ` (${data[t.key].length})` : ''}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'messages'}
          onClick={() => setParams({ tab: 'messages' }, { replace: true })}
        >
          Tin nhắn
          <CountBadge count={unread} />
        </button>
      </div>

      {tab === 'messages' && <ChatList />}

      {tab !== 'messages' && error && <Alert>{error}</Alert>}
      {tab !== 'messages' && !data && !error && <Spinner />}
      {current && data && posts.length === 0 && (
        <div className="card empty">
          <Icon name={tab === 'joined' ? 'search' : 'calendar'} size={40} className="empty__icon" />
          <p>
            {current.empty}{' '}
            {tab === 'joined' ? <Link to="/">Tìm kèo ngay</Link> : <Link to="/keo/moi">Đăng kèo đầu tiên</Link>}
          </p>
        </div>
      )}
      {groups.map(([label, list]) => (
        <section key={label} data-testid="history-group" className="day-group" aria-label={label}>
          <h3 className="day-group__title">
            {label}
            <span>{list.length} kèo</span>
          </h3>
          <ul className="post-grid">
            {list.map((p) => (
              <li key={p.id}>
                <PostCard post={p} now={now} />
                {/* Kèo đã tham gia, sắp diễn ra: gọi nhanh chủ kèo (WBS 4.16). Nằm ngoài thẻ vì thẻ là một link */}
                {tab === 'joined' && p.hostPhone && (
                  <p className="post-card__call">
                    <span>Chủ kèo:</span>
                    <PhoneLinks phone={p.hostPhone} name={p.author.displayName} />
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
