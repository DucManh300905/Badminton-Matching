import { useEffect, useState } from 'react';
import { ACTIONS_PAGE, adminApi } from '../api/admin';
import { toApiError } from '../api/client';
import { Alert, Spinner } from '../components/ui';
import type { AdminActionRow } from '../types';
import { ACTION_LABELS, actionTarget, formatDateTime } from '../utils/adminLabels';

/** Nhật ký thao tác quản trị (cả trên web và bằng lệnh máy chủ), mới nhất trước; không sửa, không xóa */
export default function AdminLogPage() {
  const [rows, setRows] = useState<AdminActionRow[] | null>(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .actions()
      .then((r) => {
        setRows(r);
        setMore(r.length === ACTIONS_PAGE);
      })
      .catch((err) => setError(toApiError(err).message));
  }, []);

  async function loadMore() {
    if (!rows?.length) return;
    setLoading(true);
    setError(null);
    try {
      const next = await adminApi.actions(rows[rows.length - 1].at);
      setRows([...rows, ...next]);
      setMore(next.length === ACTIONS_PAGE);
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <header className="admin__header">
        <h1 data-testid="page-title">Nhật ký</h1>
        <p className="admin__sub">Mọi thao tác quản trị, trên trang này và bằng lệnh trên máy chủ. Không sửa, không xóa được.</p>
      </header>

      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Spinner />}
      {rows?.length === 0 && <p className="admin-empty">Chưa có thao tác quản trị nào.</p>}
      {rows && rows.length > 0 && (
        <section className="card">
          <ul className="admin-log">
            {rows.map((a) => {
              const target = actionTarget(a);
              return (
                <li key={a.id} className="admin-log__row" data-testid="log-row">
                  <div className="admin-log__head">
                    <strong>{ACTION_LABELS[a.action] ?? a.action}</strong>
                    <span className="admin__muted">{formatDateTime(a.at)}</span>
                  </div>
                  <div className="admin__muted">
                    {a.by}
                    {target && ` · ${target}`}
                  </div>
                  <div>{a.reason}</div>
                </li>
              );
            })}
          </ul>
          {more && (
            <button type="button" className="btn btn--outline btn--block" onClick={loadMore} disabled={loading}>
              {loading ? 'Đang tải…' : 'Xem thêm'}
            </button>
          )}
        </section>
      )}
    </>
  );
}
