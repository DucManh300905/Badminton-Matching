import { useEffect, useState } from 'react';
import { usersApi, type Spending } from '../api/users';
import { formatMoney } from '../utils/format';
import Icon from './Icon';

// ── Chi tiêu theo tháng (US-36): 6 tháng gần nhất, ở đầu trang Lịch sử ──

/** "2026-12" → "T12" (tháng có năm khác năm nay thì thêm năm: "T12/25") */
const monthLabel = (month: string, thisYear: string) => {
  const [y, m] = month.split('-');
  return y === thisYear ? `T${Number(m)}` : `T${Number(m)}/${y.slice(2)}`;
};

export default function SpendingCard() {
  const [data, setData] = useState<Spending | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    usersApi
      .spending()
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  // Lỗi tải chi tiêu không chặn trang Lịch sử: ẩn thẻ
  if (failed || !data) return null;

  const current = data.months[data.months.length - 1];
  const max = Math.max(1, ...data.months.map((m) => m.total));
  const thisYear = current.month.slice(0, 4);
  const estimated = data.months.reduce((s, m) => s + m.estimated, 0);

  return (
    <section data-testid="spending" className="card spending" aria-label="Chi tiêu theo tháng">
      <div className="spending__head">
        <h2 className="spending__title icon-text">
          <Icon name="wallet" size={18} />
          Chi tiêu theo tháng
        </h2>
        <p className="spending__now">
          <strong>{formatMoney(current.total)}</strong> <span>tháng này · {current.posts} kèo</span>
        </p>
      </div>
      <ol className="spending__bars">
        {data.months.map((m) => (
          <li key={m.month} data-testid="spending-bar" className={m === current ? 'spending__bar spending__bar--now' : 'spending__bar'}>
            <span className="spending__value">{m.total > 0 ? `${Math.round(m.total / 1000)}k` : ''}</span>
            <span className="spending__col" style={{ height: `${Math.max(m.total > 0 ? 6 : 2, (m.total / max) * 100)}%` }} />
            <span className="spending__month">{monthLabel(m.month, thisYear)}</span>
          </li>
        ))}
      </ol>
      <p className="hint">
        6 tháng: {formatMoney(data.total)}. Tính kèo đã diễn ra, chưa hủy: phần của bạn theo từng khoản
        {estimated > 0 ? `; ${estimated} kèo chưa có chi phí tính theo giá dự kiến` : ''}.
      </p>
    </section>
  );
}
