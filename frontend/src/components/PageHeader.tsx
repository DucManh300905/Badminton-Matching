import type { ReactNode } from 'react';
import { Link } from 'react-router';
import Icon from './Icon';
import UserMenu from './UserMenu';

interface Props {
  title: string;
  subtitle?: ReactNode;
  /** Trang cha, vd [{ to: '/', label: 'Tìm kèo' }]. Mục cuối là đích của nút quay lại. */
  breadcrumbs?: { to: string; label: string }[];
  /** Nút hành động bên phải tiêu đề */
  actions?: ReactNode;
}

/**
 * Tiêu đề trang, giống nhau trên điện thoại và máy tính.
 * - Trang gốc (không có trang cha): tiêu đề lớn, nút Tài khoản góc phải (máy tính đã có ở thanh trái nên ẩn).
 * - Trang con: thanh gọn dính trên cùng, nút quay lại về trang cha.
 */
export default function PageHeader({ title, subtitle, breadcrumbs, actions }: Props) {
  const back = breadcrumbs?.[breadcrumbs.length - 1];

  return (
    <header className={`page-header${back ? ' page-header--sub' : ' page-header--root'}`}>
      {back && (
        <Link to={back.to} className="page-header__back" aria-label={`Quay lại ${back.label}`}>
          <Icon name="back" size={24} />
        </Link>
      )}
      <div className="page-header__main">
        <h1 data-testid="page-title" className="page-header__title">
          {title}
        </h1>
        {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
      <div data-testid="header-account" className="page-header__account">
        <UserMenu compact />
      </div>
    </header>
  );
}
