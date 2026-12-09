import { useState, type FormEvent } from 'react';
import { adminApi } from '../api/admin';
import { toApiError } from '../api/client';
import Icon from '../components/Icon';
import { Alert, CardTitle } from '../components/ui';
import type { ResearchSummary } from '../types';
import { researchGroups, shiftDate, VERDICT_LABELS } from '../utils/adminResearch';
import { toDateInput } from '../utils/format';

/**
 * Số liệu nghiên cứu H1–H3 (US-22) ngay trên web, thay cho việc chạy lệnh export:research trên máy chủ.
 * File tải về giống hệt lệnh: 5 CSV đã ẩn danh, summary.txt, README.txt.
 */
export default function AdminResearchPage() {
  const [today] = useState(() => toDateInput(new Date()));
  const [from, setFrom] = useState(() => shiftDate(today, -30));
  const [to, setTo] = useState(today);
  const [data, setData] = useState<ResearchSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  async function load(e?: FormEvent) {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      setData(await adminApi.research(from, to));
    } catch (err) {
      setData(null);
      setError(toApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  async function download() {
    if (!data) return;
    setDownloading(true);
    setError(null);
    try {
      await adminApi.downloadResearch(data.from, data.to);
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <header className="admin__header">
        <h1 data-testid="page-title">Số liệu nghiên cứu</h1>
        <p className="admin__sub">Kiểm định H1–H3 theo khoảng ngày chơi (giờ Việt Nam). Dữ liệu đã ẩn danh.</p>
      </header>

      <form className="card admin-range" onSubmit={load}>
        <label className="admin-range__field">
          <span className="label">Từ ngày</span>
          <input className="input" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} required />
        </label>
        <label className="admin-range__field">
          <span className="label">Đến ngày</span>
          <input className="input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} required />
        </label>
        <button type="submit" className="btn btn--primary" disabled={loading}>
          {loading ? 'Đang tính…' : 'Xem số liệu'}
        </button>
      </form>

      {error && <Alert>{error}</Alert>}

      {data && (
        <div className="admin__stack" data-testid="research-result">
          <section className="card admin-research__head">
            <div>
              <strong>
                {data.posts} kèo trong khoảng {data.from} → {data.to}
              </strong>
              <p className="admin__sub">
                Đã loại {data.excludedPosts} kèo của tài khoản demo / thử nghiệm.
              </p>
            </div>
            <button type="button" className="btn btn--accent" onClick={download} disabled={downloading}>
              <Icon name="arrowDown" size={20} />
              {downloading ? 'Đang tạo file…' : 'Tải số liệu (.zip)'}
            </button>
          </section>

          {researchGroups(data).map((g) => (
            <section key={g.key} className="card" data-testid={`research-${g.key}`}>
              <CardTitle icon="check">{g.title}</CardTitle>
              <p className="admin__sub">Mẫu: {g.sample}</p>
              <ul className="admin-checks">
                {g.checks.map((c) => (
                  <li key={c.label} className="admin-check">
                    <div className="admin-check__main">
                      <span>{c.label}</span>
                      <strong>{c.value}</strong>
                    </div>
                    <div className="admin-check__side">
                      <span className="admin-check__target">Ngưỡng {c.target}</span>
                      <span className={`badge admin-verdict admin-verdict--${c.verdict}`}>{VERDICT_LABELS[c.verdict]}</span>
                    </div>
                  </li>
                ))}
              </ul>
              {g.note && <p className="admin__sub">{g.note}</p>}
            </section>
          ))}

          <section className="card">
            <CardTitle icon="list">Các file trong gói tải về</CardTitle>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Số dòng</th>
                </tr>
              </thead>
              <tbody>
                {data.files.map((f) => (
                  <tr key={f.name}>
                    <td>{f.name}</td>
                    <td>{f.rows}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details className="admin-summary">
              <summary>Xem summary.txt</summary>
              <pre>{data.summary}</pre>
            </details>
          </section>
        </div>
      )}
    </>
  );
}
