import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { APP_VERSION } from '../utils/constants';
import { featureOf, type FeatureKey } from '../utils/features';
import { toDateInput } from '../utils/format';
import { activeTab, type TabKey } from '../utils/nav';
import Icon, { type IconName } from './Icon';
import UserMenu from './UserMenu';
import { CountBadge } from './ui';

// ── Mục cố định trên thanh trái ──
const RAIL_FEATURES: FeatureKey[] = ['search', 'mine', 'shuttles'];

interface RailItem {
  key: TabKey;
  label: string;
  icon: IconName;
  to: string;
}

/**
 * Thanh điều hướng bên trái, CHỈ hiện trên máy tính (từ 1024px).
 * Cùng các màn hình như điện thoại: thanh này thay cho thanh tab đáy, nội dung nằm trong một cột ở giữa.
 * Tài khoản (Cài đặt, Đăng xuất) ở đáy thanh; khách thấy nút Đăng nhập / Đăng ký.
 */
export default function SideRail() {
  const { user } = useAuth();
  const { unread } = useChat();
  const { pathname } = useLocation();
  const [today] = useState(() => toDateInput(new Date()));
  const current = activeTab(pathname);

  const items: RailItem[] = [
    ...RAIL_FEATURES.map((k) => {
      const f = featureOf(k);
      return { key: k, label: f.short, icon: f.icon, to: f.to(today) };
    }),
    { key: 'overview', label: 'Tổng quan', icon: 'grid', to: '/tong-quan' },
  ];
  // Trang của tiện ích không có trên thanh → sáng "Tổng quan"; trang Đăng kèo đã có nút riêng
  const active =
    current && items.some((i) => i.key === current) ? current : current && current !== 'new' ? 'overview' : null;

  return (
    <aside data-testid="side-rail" className="rail" aria-label="Điều hướng chính">
      <Link to="/" className="rail__brand">
        <span className="rail__logo" aria-hidden="true">
          <Icon name="shuttle" size={18} />
        </span>
        Badminton Matching
      </Link>

      <Link
        to="/keo/moi"
        className={`rail__new${current === 'new' ? ' rail__new--active' : ''}`}
        aria-current={current === 'new' ? 'page' : undefined}
      >
        <Icon name="plus" size={20} />
        Đăng kèo
      </Link>

      <nav className="rail__nav">
        {items.map((item) => {
          const on = item.key === active;
          return (
            <Link
              key={item.key}
              to={item.to}
              data-testid="rail-link"
              className={`rail__link${on ? ' rail__link--active' : ''}`}
              aria-current={on ? 'page' : undefined}
            >
              <Icon name={item.icon} size={20} />
              <span className="rail__label">{item.label}</span>
              {item.key === 'mine' && <CountBadge count={unread} className="count-dot--rail" />}
            </Link>
          );
        })}
      </nav>

      <div className="rail__foot">
        {user ? (
          <UserMenu placement="up" />
        ) : (
          <div className="rail__guest">
            <Link to="/dang-nhap" className="btn btn--outline btn--block">
              Đăng nhập
            </Link>
            <Link to="/dang-ky" className="btn btn--primary btn--block">
              Đăng ký
            </Link>
          </div>
        )}
        <p className="rail__version">Phiên bản {APP_VERSION}</p>
      </div>
    </aside>
  );
}
