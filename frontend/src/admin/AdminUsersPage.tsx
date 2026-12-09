import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { adminApi } from '../api/admin';
import { toApiError } from '../api/client';
import { Alert, Spinner } from '../components/ui';
import type { AdminUserPage } from '../types';
import { formatDateTime } from '../utils/adminLabels';

/** Danh sách tài khoản người chơi: tìm theo email / tên, lọc đang khóa. Bộ lọc nằm trên đường dẫn để quay lại không mất. */
export default function AdminUsersPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const locked = params.get('locked') === '1';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [text, setText] = useState(q);
  // Kết quả gắn với bộ lọc đã tạo ra nó: đổi bộ lọc thì kết quả cũ tự thành "đang tải"
  const key = `${q}|${locked}|${page}`;
  const [result, setResult] = useState<{ key: string; data?: AdminUserPage; error?: string } | null>(null);
  const current = result?.key === key ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    adminApi
      .users(q, locked, page)
      .then((d) => setResult({ key, data: d }))
      .catch((err) => setResult({ key, error: toApiError(err).message }));
  }, [key, q, locked, page]);

  function go(next: { q?: string; locked?: boolean; page?: number }) {
    const p = new URLSearchParams();
    const nq = next.q ?? q;
    if (nq.trim()) p.set('q', nq.trim());
    if (next.locked ?? locked) p.set('locked', '1');
    const np = next.page ?? 1;
    if (np > 1) p.set('page', String(np));
    setParams(p);
  }

  function search(e: FormEvent) {
    e.preventDefault();
    go({ q: text });
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <>
      <header className="admin__header">
        <h1 data-testid="page-title">Người dùng</h1>
        <p className="admin__sub">Tài khoản người chơi, mới đăng ký trước. Bấm tên để xem lịch sử và khóa / mở khóa.</p>
      </header>

      <form className="card admin-range" onSubmit={search} role="search">
        <label className="admin-range__field admin-range__grow">
          <span className="label">Tìm theo email hoặc tên</span>
          <input className="input" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={100} />
        </label>
        <label className="admin-check-inline">
          <input type="checkbox" checked={locked} onChange={(e) => go({ locked: e.target.checked })} />
          Chỉ tài khoản đang khóa
        </label>
        <button type="submit" className="btn btn--primary">
          Tìm
        </button>
      </form>

      {error && <Alert>{error}</Alert>}
      {!data && !error && <Spinner />}
      {data && (
        <section className="card">
          <p className="admin__sub">{data.total} tài khoản</p>
          {data.items.length === 0 ? (
            <p className="admin-empty">Không có tài khoản nào khớp.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Tài khoản</th>
                    <th>Đăng ký</th>
                    <th>Kèo đã đăng</th>
                    <th>Bị báo cáo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((u) => (
                    <tr key={u.id} data-testid="user-row">
                      <td>
                        <Link to={`/quan-tri/nguoi-dung/${u.id}`}>{u.displayName}</Link>
                        {u.lockedAt && <span className="badge admin-badge admin-badge--danger">Đang khóa</span>}
                        {u.test && <span className="badge admin-badge">Thử</span>}
                        <div className="admin__muted">{u.email}</div>
                      </td>
                      <td>{formatDateTime(u.createdAt)}</td>
                      <td>{u.history.posts}</td>
                      <td>{u.history.reported}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <nav className="admin-pager" aria-label="Phân trang">
              <button type="button" className="btn btn--sm btn--outline" disabled={page <= 1} onClick={() => go({ page: page - 1 })}>
                Trang trước
              </button>
              <span>
                Trang {page} / {pages}
              </span>
              <button type="button" className="btn btn--sm btn--outline" disabled={page >= pages} onClick={() => go({ page: page + 1 })}>
                Trang sau
              </button>
            </nav>
          )}
        </section>
      )}
    </>
  );
}
