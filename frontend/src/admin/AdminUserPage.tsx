import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { adminApi } from '../api/admin';
import { toApiError } from '../api/client';
import Icon from '../components/Icon';
import { Alert, CardTitle, Spinner } from '../components/ui';
import type { AdminUserDetail } from '../types';
import { formatDateTime, HIDDEN_LABELS, historyLine, POST_STATUS_LABELS } from '../utils/adminLabels';
import ReasonAction from './ReasonAction';

/** Một tài khoản: thông tin, lịch sử đăng kèo, 10 kèo gần nhất; khóa / mở khóa */
export default function AdminUserPage() {
  const { id = '' } = useParams();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(() => {
    adminApi
      .user(id)
      .then((u) => {
        setUser(u);
        setError(null);
      })
      .catch((err) => setError(toApiError(err).message));
  }, [id]);

  useEffect(load, [load]);

  return (
    <>
      <header className="admin__header">
        <Link to="/quan-tri/nguoi-dung" className="admin-back">
          <Icon name="back" size={18} />
          Người dùng
        </Link>
        <h1 data-testid="page-title">{user?.displayName ?? 'Tài khoản'}</h1>
        {user && <p className="admin__sub">{user.email}</p>}
      </header>

      {done && <Alert tone="success">{done}</Alert>}
      {error && <Alert>{error}</Alert>}
      {!user && !error && <Spinner />}
      {user && (
        <div className="admin__stack">
          <section className="card">
            <CardTitle icon="user">Tài khoản</CardTitle>
            <dl className="admin-facts">
              <dt>Mã</dt>
              <dd>{user.id}</dd>
              <dt>Đăng ký</dt>
              <dd>{formatDateTime(user.createdAt)}</dd>
              <dt>Trạng thái</dt>
              <dd>
                {user.lockedAt ? (
                  <span className="badge admin-badge admin-badge--danger">Đang khóa từ {formatDateTime(user.lockedAt)}</span>
                ) : (
                  'Đang hoạt động'
                )}
                {user.test && <span className="badge admin-badge">Tài khoản thử</span>}
              </dd>
              <dt>Lịch sử</dt>
              <dd>{historyLine(user.history)}</dd>
            </dl>
            <div className="admin-actions">
              {user.lockedAt ? (
                <ReasonAction
                  label="Mở khóa"
                  tone="primary"
                  warning="Người này đăng nhập lại được. Kèo đã bị ẩn khi khóa không tự hiện lại (khôi phục từng kèo ở mục Báo cáo)."
                  onConfirm={(reason) => adminApi.userAction(user.id, 'unlock', reason)}
                  onDone={() => {
                    setDone('Đã mở khóa tài khoản.');
                    load();
                  }}
                />
              ) : (
                <ReasonAction
                  label="Khóa tài khoản"
                  tone="danger"
                  warning="Người này bị đăng xuất mọi nơi, không đăng nhập được; kèo sắp diễn ra của họ bị ẩn."
                  onConfirm={(reason) => adminApi.userAction(user.id, 'lock', reason)}
                  onDone={(res) => {
                    setDone(`Đã khóa tài khoản, ẩn ${(res as { hiddenPosts: number }).hiddenPosts} kèo sắp diễn ra.`);
                    load();
                  }}
                />
              )}
            </div>
          </section>

          <section className="card">
            <CardTitle icon="calendar">Kèo gần nhất</CardTitle>
            {user.posts.length === 0 ? (
              <p className="admin-empty">Chưa đăng kèo nào.</p>
            ) : (
              <ul className="admin-report__list">
                {user.posts.map((p) => (
                  <li key={p.id} className="admin-report__item">
                    <div className="admin-report__line">
                      <strong>{p.courtName}</strong>
                      <span className="admin__muted">
                        {' '}
                        · {formatDateTime(p.startsAt)} · {POST_STATUS_LABELS[p.status]} · mã {p.id}
                      </span>
                      {p.hiddenBy && (
                        <span className={`badge admin-badge admin-badge--${p.hiddenBy === 'admin' ? 'danger' : 'warn'}`}>
                          {HIDDEN_LABELS[p.hiddenBy]}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
