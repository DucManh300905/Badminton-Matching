import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { adminTokenStore } from './api/client';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import { Spinner } from './components/ui';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import MyPostsPage from './pages/MyPostsPage';
import NotFoundPage from './pages/NotFoundPage';
import PostDetailPage from './pages/PostDetailPage';
import PostNewPage from './pages/PostNewPage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';
import OverviewPage from './pages/OverviewPage';
// Trang ít dùng tải sau khi mở tới (giữ gói JS chính ≤ 150 KB gzip, QUALITY Q3)
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const InvoicePage = lazy(() => import('./pages/InvoicePage'));
const ShuttleStockPage = lazy(() => import('./pages/ShuttleStockPage'));
// Giao diện quản trị tách riêng một gói (WBS 4.20)
const AdminApp = lazy(() => import('./admin/AdminApp'));

const authed = (page: ReactNode) => <RequireAuth>{page}</RequireAuth>;
const later = (Page: ComponentType) => (
  <Suspense fallback={<Spinner />}>
    <Page />
  </Suspense>
);

/** Đường dẫn cũ "Kèo của tôi" → "Lịch sử", giữ nguyên ?tab=… */
function OldMyPosts() {
  const { search } = useLocation();
  return <Navigate to={`/lich-su${search}`} replace />;
}

/** Đang đăng nhập quản trị thì không vào phần người chơi (kể cả trang đăng nhập) */
function UserArea() {
  return adminTokenStore.get() ? <Navigate to="/quan-tri" replace /> : <Layout />;
}

export default function App() {
  return (
    <Routes>
      <Route path="quan-tri/*" element={later(AdminApp)} />
      <Route element={<UserArea />}>
        <Route index element={<HomePage />} />
        <Route path="keo/moi" element={authed(<PostNewPage />)} />
        <Route path="keo/:id" element={<PostDetailPage />} />
        <Route path="keo/:id/hoa-don" element={authed(later(InvoicePage))} />
        {/* Tổng quan: mọi tính năng, khách cũng xem được (WBS 4.12) */}
        <Route path="tong-quan" element={<OverviewPage />} />
        <Route path="tai-khoan" element={<Navigate to="/tong-quan" replace />} />
        {/* Trang cần đăng nhập */}
        <Route element={authed(<Outlet />)}>
          <Route path="tai-khoan/cai-dat" element={later(SettingsPage)} />
          <Route path="tai-khoan/ho-so" element={<ProfilePage />} />
          <Route path="tai-khoan/doi-mat-khau" element={later(ChangePasswordPage)} />
          <Route path="lich-su" element={<MyPostsPage />} />
          <Route path="lich-su/tin-nhan/:key" element={later(ChatPage)} />
          <Route path="keo-cua-toi" element={<OldMyPosts />} />
          <Route path="kho-cau" element={later(ShuttleStockPage)} />
        </Route>
        <Route path="dang-nhap" element={<LoginPage />} />
        <Route path="dang-ky" element={<RegisterPage />} />
        <Route path="quen-mat-khau" element={later(ForgotPasswordPage)} />
        {/* Link đặt lại mật khẩu cũ (trước khi đổi sang mã 4 số) */}
        <Route path="dat-lai-mat-khau" element={<Navigate to="/quen-mat-khau" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
