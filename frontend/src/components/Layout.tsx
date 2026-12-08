import { Link, Outlet } from 'react-router';
import { useAuth } from '../context/AuthContext';
import SideRail from './SideRail';
import TabBar from './TabBar';
import { Alert } from './ui';

/**
 * Khung chung, cùng một bộ màn hình cho điện thoại và máy tính (để sau này chuyển sang app gần như giữ nguyên).
 * - Dưới 1024px: nội dung + thanh tab đáy.
 * - Từ 1024px: thanh điều hướng bên trái (SideRail) + nội dung trong một cột ở giữa; thanh tab đáy ẩn.
 */
export default function Layout() {
  const { notice, clearNotice } = useAuth();

  return (
    <div className="shell">
      <SideRail />
      <main className="main">
        <div className="container">
          {notice && (
            <div className="notice">
              <Alert tone="info">
                {notice}{' '}
                <Link to="/dang-nhap" onClick={clearNotice}>
                  Đăng nhập lại
                </Link>
              </Alert>
            </div>
          )}
          <Outlet />
        </div>
      </main>
      <TabBar />
    </div>
  );
}
