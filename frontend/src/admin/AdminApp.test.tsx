import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_UNAUTHORIZED_EVENT, adminApi } from '../api/admin';
import { adminTokenStore } from '../api/client';
import type { AdminOverview } from '../types';
import AdminApp from './AdminApp';

vi.mock('../api/admin', () => ({
  ADMIN_UNAUTHORIZED_EVENT: 'bm:admin-unauthorized',
  adminApi: { me: vi.fn(), overview: vi.fn(), research: vi.fn(), downloadResearch: vi.fn() },
}));

const OVERVIEW: AdminOverview = {
  users: { total: 42, test: 3, newThisWeek: 5, locked: 1 },
  posts: { upcoming: 7, playedThisWeek: 9, createdThisWeek: 11, hidden: 2 },
  reports: { openPosts: 4 },
  generatedAt: '2026-12-09T03:00:00Z',
};

function LoginProbe() {
  const state = useLocation().state as { adminExpired?: boolean } | null;
  return <p>Trang đăng nhập{state?.adminExpired ? ' (hết phiên)' : ''}</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="quan-tri/*" element={<AdminApp />} />
        <Route path="dang-nhap" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminApp', () => {
  afterEach(() => {
    adminTokenStore.clear();
    vi.clearAllMocks();
  });

  it('chưa có token quản trị: về trang đăng nhập', () => {
    renderAt('/quan-tri');
    expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument();
    expect(adminApi.me).not.toHaveBeenCalled();
  });

  it('có token: hiện khung quản trị, tên quản trị viên và số liệu Tổng quan, không có tính năng người chơi', async () => {
    adminTokenStore.set('t');
    vi.mocked(adminApi.me).mockResolvedValue({ id: 'a1', email: 'admin@example.com', displayName: 'Quản trị' });
    vi.mocked(adminApi.overview).mockResolvedValue(OVERVIEW);
    renderAt('/quan-tri');

    expect(await screen.findByText('admin@example.com')).toBeInTheDocument();
    expect(await screen.findByText('42')).toBeInTheDocument();
    expect(screen.getByText('Kèo có báo cáo chờ xử lý')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Số liệu nghiên cứu' })).toBeInTheDocument();
    expect(screen.queryByText('Đăng kèo')).not.toBeInTheDocument();
  });

  it('Đăng xuất: xóa token quản trị và về trang đăng nhập', async () => {
    const user = userEvent.setup();
    adminTokenStore.set('t');
    vi.mocked(adminApi.me).mockResolvedValue({ id: 'a1', email: 'admin@example.com', displayName: 'Quản trị' });
    vi.mocked(adminApi.overview).mockResolvedValue(OVERVIEW);
    renderAt('/quan-tri');

    await user.click(await screen.findByRole('button', { name: 'Đăng xuất' }));
    expect(adminTokenStore.get()).toBeNull();
    expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument();
  });

  it('hết phiên (401): về trang đăng nhập kèm thông báo', async () => {
    adminTokenStore.set('t');
    vi.mocked(adminApi.me).mockResolvedValue({ id: 'a1', email: 'admin@example.com', displayName: 'Quản trị' });
    vi.mocked(adminApi.overview).mockReturnValue(new Promise(() => {}));
    renderAt('/quan-tri');

    await screen.findByText('admin@example.com');
    adminTokenStore.clear();
    window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT));
    expect(await screen.findByText('Trang đăng nhập (hết phiên)')).toBeInTheDocument();
  });
});
