import { useEffect, useState } from 'react';
import { adminApi } from '../api/admin';
import { toApiError } from '../api/client';
import { Alert, CardTitle, Spinner } from '../components/ui';
import type { AdminOverview } from '../types';
import { formatClock, formatDayMonth } from '../utils/format';

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="stat">
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
    </div>
  );
}

/** Tổng quan: số người dùng, kèo và báo cáo đang chờ */
export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .overview()
      .then(setData)
      .catch((err) => setError(toApiError(err).message));
  }, []);

  return (
    <>
      <header className="admin__header">
        <h1 data-testid="page-title">Tổng quan</h1>
        {data && <p className="admin__sub">Cập nhật lúc {formatClock(data.generatedAt)}, {formatDayMonth(data.generatedAt)}</p>}
      </header>
      {error && <Alert>{error}</Alert>}
      {!data && !error && <Spinner />}
      {data && (
        <div className="admin__stack">
          <section className="card">
            <CardTitle icon="users">Người dùng</CardTitle>
            <div className="stats">
              <Stat value={data.users.total} label="Tài khoản" />
              <Stat value={data.users.newThisWeek} label="Mới trong 7 ngày" />
              <Stat value={data.users.test} label="Tài khoản thử" />
              <Stat value={data.users.locked} label="Đang bị khóa" />
            </div>
          </section>
          <section className="card">
            <CardTitle icon="calendar">Kèo</CardTitle>
            <div className="stats">
              <Stat value={data.posts.upcoming} label="Sắp diễn ra" />
              <Stat value={data.posts.createdThisWeek} label="Đăng trong 7 ngày" />
              <Stat value={data.posts.playedThisWeek} label="Đã chơi trong 7 ngày" />
              <Stat value={data.posts.hidden} label="Đang bị ẩn" />
            </div>
          </section>
          <section className="card">
            <CardTitle icon="flag">Báo cáo</CardTitle>
            <div className="stats">
              <Stat value={data.reports.openPosts} label="Kèo có báo cáo chờ xử lý" />
            </div>
          </section>
        </div>
      )}
    </>
  );
}
