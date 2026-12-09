import { NavLink, Outlet, useNavigate } from 'react-router';
import { adminTokenStore } from '../api/client';
import Icon, { type IconName } from '../components/Icon';
import type { AdminProfile } from '../types';
import { APP_VERSION } from '../utils/constants';

// ── Mục của trang quản trị ──
const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/quan-tri', label: 'Tổng quan', icon: 'grid', end: true },
  { to: '/quan-tri/bao-cao', label: 'Báo cáo', icon: 'flag' },
  { to: '/quan-tri/nguoi-dung', label: 'Người dùng', icon: 'users' },
  { to: '/quan-tri/nhat-ky', label: 'Nhật ký', icon: 'note' },
  { to: '/quan-tri/so-lieu', label: 'Số liệu nghiên cứu', icon: 'receipt' },
];

/** Khung quản trị: thanh trái trên máy tính, thanh ngang trên điện thoại */
export default function AdminLayout({ admin }: { admin: AdminProfile }) {
  const navigate = useNavigate();

  function logout() {
    adminTokenStore.clear();
    navigate('/dang-nhap', { replace: true });
  }

  return (
    <div className="admin">
      <aside className="admin__side" aria-label="Điều hướng quản trị">
        <div className="admin__brand">
          <span className="rail__logo" aria-hidden="true">
            <Icon name="shuttle" size={18} />
          </span>
          <span>
            Badminton Matching
            <small>Quản trị</small>
          </span>
        </div>
        <nav className="admin__nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `admin__link${isActive ? ' admin__link--active' : ''}`}
            >
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin__foot">
          <div className="admin__who" data-testid="admin-who">
            <strong>{admin.displayName}</strong>
            <span>{admin.email}</span>
          </div>
          <button type="button" className="admin__link admin__logout" onClick={logout}>
            <Icon name="logout" size={20} />
            <span>Đăng xuất</span>
          </button>
          <span className="admin__version">v{APP_VERSION}</span>
        </div>
      </aside>
      <main className="admin__main">
        <Outlet />
      </main>
    </div>
  );
}
