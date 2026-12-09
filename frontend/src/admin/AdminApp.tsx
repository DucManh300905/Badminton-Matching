import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router';
import { ADMIN_UNAUTHORIZED_EVENT, adminApi } from '../api/admin';
import { adminTokenStore, toApiError } from '../api/client';
import { Alert, Spinner } from '../components/ui';
import type { AdminProfile } from '../types';
import AdminLayout from './AdminLayout';
import AdminOverviewPage from './AdminOverviewPage';
import AdminResearchPage from './AdminResearchPage';
import '../styles/admin.css';

/**
 * Giao diện quản trị (WBS 4.20), tách hẳn khỏi phần người chơi: không có thanh tab, không có tính năng kèo.
 * Vào bằng trang đăng nhập chung; hết phiên (401) thì quay về trang đăng nhập kèm thông báo.
 */
export default function AdminApp() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasToken = Boolean(adminTokenStore.get());

  useEffect(() => {
    const onExpired = () => navigate('/dang-nhap', { replace: true, state: { adminExpired: true } });
    window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, onExpired);
    return () => window.removeEventListener(ADMIN_UNAUTHORIZED_EVENT, onExpired);
  }, [navigate]);

  useEffect(() => {
    if (!hasToken) return;
    adminApi
      .me()
      .then(setAdmin)
      .catch((err) => setError(toApiError(err).message));
  }, [hasToken]);

  if (!hasToken) return <Navigate to="/dang-nhap" replace />;
  if (error) {
    return (
      <div className="admin-boot">
        <Alert>{error}</Alert>
      </div>
    );
  }
  if (!admin) return <Spinner />;

  return (
    <Routes>
      <Route element={<AdminLayout admin={admin} />}>
        <Route index element={<AdminOverviewPage />} />
        <Route path="so-lieu" element={<AdminResearchPage />} />
        <Route path="*" element={<Navigate to="/quan-tri" replace />} />
      </Route>
    </Routes>
  );
}
