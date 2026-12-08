import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toApiError } from '../api/client';
import { postsApi } from '../api/posts';
import FilterPanel from '../components/FilterPanel';
import PostCard from '../components/PostCard';
import PageHeader from '../components/PageHeader';
import Icon from '../components/Icon';
import { Alert, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import type { PostFilter, PostSummary } from '../types';
import { formatDayMonth, toDateInput } from '../utils/format';
import {
  EMPTY_FILTER,
  activeFilters,
  dateLabel,
  groupByDay,
  matchesQuery,
  nextDays,
  readFilter,
  writeFilter,
  type FilterValues,
} from '../utils/postFilter';

export default function HomePage() {
  const { user } = useAuth();
  const [today] = useState(() => toDateInput(new Date()));
  const [tomorrow] = useState(() => toDateInput(new Date(Date.now() + 24 * 3600 * 1000)));
  // Bộ lọc nằm trên URL (?district=...&date=...) → chia sẻ link hoặc F5 vẫn giữ nguyên
  const [params, setParams] = useSearchParams();
  const district = params.get('district') ?? '';
  const date = params.get('date') ?? '';
  const myLevel = params.get('myLevel') === '1';

  const filter: PostFilter = {};
  if (district) filter.district = district;
  if (date) filter.date = date;
  if (myLevel && user) filter.level = user.level;
  // Khóa của bộ lọc hiện tại: kết quả chỉ được hiển thị nếu khớp khóa này
  const filterKey = JSON.stringify(filter);

  const [result, setResult] = useState<{ key: string; posts?: PostSummary[]; error?: string } | null>(null);
  const loading = result?.key !== filterKey;
  const posts = loading ? null : (result.posts ?? null);
  const error = loading ? null : (result.error ?? null);

  useEffect(() => {
    let cancelled = false;
    postsApi
      .list(JSON.parse(filterKey) as PostFilter)
      .then((p) => !cancelled && setResult({ key: filterKey, posts: p }))
      .catch((e) => !cancelled && setResult({ key: filterKey, error: toApiError(e).message }));
    return () => {
      cancelled = true;
    };
  }, [filterKey]);

  const [panelOpen, setPanelOpen] = useState(false);
  const closePanel = useCallback(() => setPanelOpen(false), []);
  const current = readFilter(params);
  const active = activeFilters(current, { today, tomorrow, loggedIn: !!user });
  // Ô tìm tên sân giữ giá trị riêng (gõ nhanh không mất chữ), URL chỉ đi theo sau để chia sẻ / tải lại vẫn giữ
  const [query, setQueryText] = useState(() => params.get('q') ?? '');
  // Ô tìm tên sân lọc ngay trên danh sách đã tải (tối đa 100 kèo sắp diễn ra)
  const shown = posts?.filter((p) => matchesQuery(p, query)) ?? null;

  function applyFilter(f: FilterValues) {
    setParams((prev) => writeFilter(prev, f), { replace: true });
    setPanelOpen(false);
  }

  function setQuery(q: string) {
    setQueryText(q);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (q.trim()) next.set('q', q);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }

  // Dải 7 ngày: bấm một ngày để lọc theo ngày đó, bấm lại (hoặc "Tất cả") để bỏ lọc ngày
  const [days] = useState(() => nextDays(today));
  const pickDay = (d: string) => applyFilter({ ...current, date: date === d ? '' : d });
  const groups = shown ? groupByDay(shown, today, tomorrow) : [];

  return (
    <>
      <PageHeader
        title="Tìm kèo"
        subtitle={user ? `Chào ${user.displayName}` : 'Tìm kèo cầu lông, ghép đội nhanh'}
      />

      {/* Tìm tên sân + nút "Bộ lọc" (WBS 4.17): mọi bộ lọc gom vào một bảng, ngoài chỉ còn nhãn bộ lọc đang bật */}
      <div data-testid="filter-bar" className="filter-bar">
        <div className="filter-bar__row">
          <label className="search-box">
            <Icon name="search" size={18} />
            <span className="sr-only">Tìm theo tên sân</span>
            <input
              type="search"
              data-testid="search-input" className="search-box__input"
              placeholder="Tìm tên sân, địa chỉ…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            type="button"
            data-testid="filter-toggle" className={`btn btn--outline filter-bar__toggle${active.length ? ' filter-bar__toggle--on' : ''}`}
            aria-haspopup="dialog"
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen((o) => !o)}
          >
            <Icon name="sliders" size={18} />
            Bộ lọc
            {active.length > 0 && <span data-testid="filter-count" className="filter-bar__count">{active.length}</span>}
          </button>
          {panelOpen && (
            <FilterPanel
              value={current}
              today={today}
              tomorrow={tomorrow}
              loggedIn={!!user}
              onApply={applyFilter}
              onClose={closePanel}
            />
          )}
        </div>

        <div data-testid="day-strip" className="day-strip" role="group" aria-label="Chọn ngày">
          <button
            type="button"
            className="day-strip__day day-strip__day--all"
            aria-pressed={!date}
            onClick={() => applyFilter({ ...current, date: '' })}
          >
            Tất cả
          </button>
          {days.map((d) => {
            const [weekday, dayMonth] = formatDayMonth(`${d}T12:00:00`).split(' ');
            return (
              <button
                key={d}
                type="button"
                className="day-strip__day"
                aria-pressed={date === d}
                aria-label={dateLabel(d, today, tomorrow)}
                onClick={() => pickDay(d)}
              >
                <span>{d === today ? 'Nay' : weekday}</span>
                <strong>{dayMonth.slice(0, 2)}</strong>
              </button>
            );
          })}
        </div>

        {active.length > 0 && (
          <div data-testid="filter-tags" className="filter-tags" aria-label="Bộ lọc đang bật">
            {active.map((a) => (
              <button
                key={a.key}
                type="button"
                data-testid="filter-tag" className="filter-tag"
                aria-label={`Bỏ lọc ${a.label}`}
                onClick={() => applyFilter({ ...current, [a.key]: a.key === 'myLevel' ? false : '' })}
              >
                {a.label}
                <Icon name="close" size={14} />
              </button>
            ))}
            {active.length > 1 && (
              <button type="button" className="btn btn--link filter-tags__clear" onClick={() => applyFilter(EMPTY_FILTER)}>
                Xóa tất cả
              </button>
            )}
          </div>
        )}
      </div>

      <section aria-label="Danh sách kèo">
        <div className="results-header">
          <h2 className="section-title mt-0">{date ? `Kèo ${date === today || date === tomorrow ? dateLabel(date, today, tomorrow).toLowerCase() : `ngày ${dateLabel(date, today, tomorrow)}`}` : 'Kèo sắp diễn ra'}</h2>
          {shown && <span data-testid="results-count" className="results-header__count">{shown.length} kèo</span>}
        </div>

        {error && <Alert>{error}</Alert>}
        {loading && <Spinner />}
        {shown && shown.length === 0 && (
          <div className="card empty">
            <Icon name={query ? 'search' : 'shuttle'} size={40} className="empty__icon" />
            {query && posts && posts.length > 0 ? (
              <p>
                Không có kèo nào khớp “{query}”.{' '}
                <button type="button" className="btn btn--link" onClick={() => setQuery('')}>
                  Xóa ô tìm
                </button>
              </p>
            ) : (
              <p>
                Chưa có kèo nào phù hợp. <Link to="/keo/moi">Đăng kèo đầu tiên</Link>
              </p>
            )}
          </div>
        )}
        {groups.map((g) => (
          <section key={g.day} className="day-group" aria-label={g.label}>
            {!date && (
              <h3 className="day-group__title">
                {g.label}
                <span>{g.posts.length} kèo</span>
              </h3>
            )}
            <ul className="post-grid">
              {g.posts.map((p) => (
                <li key={p.id}>
                  <PostCard post={p} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </>
  );
}
