import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { adminApi } from '../api/admin';
import { toApiError } from '../api/client';
import { Alert, Spinner } from '../components/ui';
import type { AdminReportGroup } from '../types';
import {
  formatDateTime,
  HIDDEN_LABELS,
  historyLine,
  POST_STATUS_LABELS,
  REPORT_REASON_LABELS,
  REPORT_TYPE_LABELS,
  RESOLUTION_LABELS,
} from '../utils/adminLabels';
import ReasonAction from './ReasonAction';

/**
 * Báo cáo theo từng kèo (US-25, US-28): khôi phục / ẩn hẳn kèo, chấp nhận / bác bỏ phản hồi điểm danh.
 * Mọi thao tác cần lý do và được ghi vào nhật ký.
 */
export default function AdminReportsPage() {
  const [all, setAll] = useState(false);
  const [result, setResult] = useState<{ all: boolean; groups?: AdminReportGroup[]; error?: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // Đổi bộ lọc thì kết quả cũ tự thành "đang tải"
  const current = result?.all === all ? result : null;
  const groups = current?.groups ?? null;
  const error = current?.error ?? null;

  const load = useCallback(() => {
    adminApi
      .reports(all)
      .then((g) => setResult({ all, groups: g }))
      .catch((err) => setResult({ all, error: toApiError(err).message }));
  }, [all]);

  useEffect(load, [load]);

  const after = (msg: string) => () => {
    setDone(msg);
    load();
  };

  return (
    <>
      <header className="admin__header">
        <h1 data-testid="page-title">Báo cáo</h1>
        <p className="admin__sub">Kèo bị đủ 3 người báo cáo tự tạm ẩn (BR-20) và chờ ở đây để xử lý.</p>
      </header>

      <div className="admin-toggle" role="group" aria-label="Lọc báo cáo">
        <button type="button" className={`btn btn--sm ${all ? 'btn--outline' : 'btn--primary'}`} aria-pressed={!all} onClick={() => setAll(false)}>
          Đang chờ
        </button>
        <button type="button" className={`btn btn--sm ${all ? 'btn--primary' : 'btn--outline'}`} aria-pressed={all} onClick={() => setAll(true)}>
          Tất cả
        </button>
      </div>

      {done && <Alert tone="success">{done}</Alert>}
      {error && <Alert>{error}</Alert>}
      {!groups && !error && <Spinner />}
      {groups?.length === 0 && <p className="admin-empty">{all ? 'Chưa có báo cáo nào.' : 'Không có báo cáo nào đang chờ.'}</p>}

      <div className="admin__stack">
        {groups?.map((g) => {
          const openFake = g.reports.some((r) => r.status === 'open' && r.type !== 'attendance_dispute');
          return (
            <section key={g.post.id} className="card admin-report" data-testid="report-group">
              <div className="admin-report__head">
                <div>
                  <h2 className="admin-report__title">
                    {g.post.courtName} · {g.post.district}
                  </h2>
                  <p className="admin__sub">
                    {formatDateTime(g.post.startsAt)} · {POST_STATUS_LABELS[g.post.status]} · mã {g.post.id}
                  </p>
                </div>
                {g.post.hiddenBy && (
                  <span className={`badge admin-badge admin-badge--${g.post.hiddenBy === 'admin' ? 'danger' : 'warn'}`}>
                    {HIDDEN_LABELS[g.post.hiddenBy]}
                  </span>
                )}
              </div>

              <div className="admin-report__host">
                <span>
                  Chủ kèo: <Link to={`/quan-tri/nguoi-dung/${g.host.id}`}>{g.host.displayName}</Link>
                  {g.host.email && <span className="admin__muted"> · {g.host.email}</span>}
                  {g.host.locked && <span className="badge admin-badge admin-badge--danger">Đang khóa</span>}
                </span>
                <span className="admin__muted">{historyLine(g.host.history)}</span>
              </div>

              <ul className="admin-report__list">
                {g.reports.map((r) => (
                  <li key={r.id} className="admin-report__item">
                    <div className="admin-report__line">
                      <strong>{REPORT_TYPE_LABELS[r.type]}</strong>
                      {r.reason && <span> · {REPORT_REASON_LABELS[r.reason]}</span>}
                      <span className="admin__muted">
                        {' '}
                        · {r.reporter.displayName}
                        {r.reporter.email ? ` (${r.reporter.email})` : ''} · {formatDateTime(r.at)}
                      </span>
                      {r.status === 'resolved' && (
                        <span className="badge admin-badge">{r.resolution ? RESOLUTION_LABELS[r.resolution] : 'Đã xử lý'}</span>
                      )}
                    </div>
                    {r.note && <p className="admin-report__note">“{r.note}”</p>}
                    {r.type === 'attendance_dispute' && r.status === 'open' && (
                      <div className="admin-actions">
                        <ReasonAction
                          label="Chấp nhận"
                          tone="primary"
                          warning='Người này được ghi lại là "Có đến".'
                          onConfirm={(reason) => adminApi.disputeAction(r.id, 'accept', reason)}
                          onDone={after('Đã chấp nhận phản hồi: người này được ghi lại là "Có đến".')}
                        />
                        <ReasonAction
                          label="Bác bỏ"
                          warning="Giữ nguyên ghi nhận vắng."
                          onConfirm={(reason) => adminApi.disputeAction(r.id, 'reject', reason)}
                          onDone={after('Đã bác bỏ phản hồi: giữ nguyên ghi nhận vắng.')}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              {(g.post.hiddenBy || openFake) && (
                <div className="admin-actions">
                  {g.post.hiddenBy && (
                    <ReasonAction
                      label="Khôi phục kèo"
                      tone="primary"
                      warning="Kèo hiện lại trong danh sách; báo cáo đang chờ được đóng."
                      onConfirm={(reason) => adminApi.postAction(g.post.id, 'restore', reason)}
                      onDone={(res) => after(`Đã khôi phục kèo, đóng ${(res as { resolved: number }).resolved} báo cáo.`)()}
                    />
                  )}
                  {g.post.hiddenBy !== 'admin' && (
                    <ReasonAction
                      label="Ẩn hẳn kèo"
                      tone="danger"
                      warning="Kèo không hiện trong danh sách, không ai tham gia được nữa; báo cáo đang chờ được đóng."
                      onConfirm={(reason) => adminApi.postAction(g.post.id, 'hide', reason)}
                      onDone={(res) => after(`Đã ẩn hẳn kèo, đóng ${(res as { resolved: number }).resolved} báo cáo.`)()}
                    />
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
