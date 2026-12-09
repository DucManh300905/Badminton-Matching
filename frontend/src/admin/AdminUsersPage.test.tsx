import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminApi } from '../api/admin';
import type { AdminActionRow, AdminUserDetail, AdminUserRow } from '../types';
import AdminLogPage from './AdminLogPage';
import AdminUserPage from './AdminUserPage';
import AdminUsersPage from './AdminUsersPage';

vi.mock('../api/admin', () => ({
  ACTIONS_PAGE: 2,
  adminApi: { users: vi.fn(), user: vi.fn(), userAction: vi.fn(), actions: vi.fn() },
}));

const ROW: AdminUserRow = {
  id: 'u1',
  email: 'chu@keo.vn',
  displayName: 'Chủ Kèo',
  createdAt: '2026-11-01T03:00:00Z',
  lockedAt: null,
  test: false,
  history: { posts: 4, cancelled: 1, reported: 2, hidden: 0 },
};

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/quan-tri/nguoi-dung" element={<AdminUsersPage />} />
        <Route path="/quan-tri/nguoi-dung/:id" element={<AdminUserPage />} />
        <Route path="/quan-tri/nhat-ky" element={<AdminLogPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Người dùng', () => {
  afterEach(() => vi.clearAllMocks());

  it('đọc bộ lọc từ đường dẫn; tìm thì về trang 1; phân trang', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.users).mockResolvedValue({ total: 45, page: 2, limit: 20, items: [ROW] });
    at('/quan-tri/nguoi-dung?locked=1&page=2');

    expect(await screen.findByRole('link', { name: 'Chủ Kèo' })).toHaveAttribute('href', '/quan-tri/nguoi-dung/u1');
    expect(adminApi.users).toHaveBeenCalledWith('', true, 2);
    expect(screen.getByText('Trang 2 / 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(adminApi.users).toHaveBeenLastCalledWith('', true, 3);

    await user.type(screen.getByLabelText('Tìm theo email hoặc tên'), 'chu');
    await user.click(screen.getByRole('button', { name: 'Tìm' }));
    expect(adminApi.users).toHaveBeenLastCalledWith('chu', true, 1);
  });

  it('chi tiết: khóa tài khoản cần lý do, báo số kèo bị ẩn, tải lại thấy đang khóa', async () => {
    const user = userEvent.setup();
    const detail: AdminUserDetail = { ...ROW, posts: [{ id: 'p1', courtName: 'Sân A', startsAt: '2026-12-10T12:00:00Z', status: 'open', hiddenBy: null }] };
    vi.mocked(adminApi.user).mockResolvedValueOnce(detail).mockResolvedValueOnce({ ...detail, lockedAt: '2026-12-09T05:00:00Z' });
    vi.mocked(adminApi.userAction).mockResolvedValue({ email: ROW.email, hiddenPosts: 1 });
    at('/quan-tri/nguoi-dung/u1');

    expect(await screen.findByText('Sân A')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Khóa tài khoản' }));
    expect(screen.getByText(/bị đăng xuất mọi nơi/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Lý do khóa tài khoản/), 'Đăng kèo giả');
    await user.click(screen.getByRole('button', { name: 'Xác nhận: khóa tài khoản' }));
    expect(adminApi.userAction).toHaveBeenCalledWith('u1', 'lock', 'Đăng kèo giả');
    expect(await screen.findByText('Đã khóa tài khoản, ẩn 1 kèo sắp diễn ra.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Mở khóa' })).toBeInTheDocument();
  });
});

describe('Nhật ký', () => {
  afterEach(() => vi.clearAllMocks());

  const row = (id: string, action: AdminActionRow['action'], at: string): AdminActionRow => ({
    id,
    action,
    by: 'quantri@badminton.vn',
    reason: `Lý do ${id}`,
    post: null,
    user: action === 'lock_user' ? 'chu@keo.vn' : null,
    report: null,
    admin: null,
    meta: null,
    at,
  });

  it('hiện thao tác, người làm, đối tượng; Xem thêm lấy tiếp từ dòng cuối', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.actions)
      .mockResolvedValueOnce([row('a1', 'lock_user', '2026-12-09T05:00:00Z'), row('a2', 'export_research', '2026-12-09T04:00:00Z')])
      .mockResolvedValueOnce([row('a3', 'create_admin', '2026-12-08T04:00:00Z')]);
    at('/quan-tri/nhat-ky');

    expect(await screen.findByText('Khóa tài khoản')).toBeInTheDocument();
    expect(screen.getByText('quantri@badminton.vn · tài khoản chu@keo.vn')).toBeInTheDocument();
    expect(screen.getByText('Tải số liệu nghiên cứu')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(adminApi.actions).toHaveBeenLastCalledWith('2026-12-09T04:00:00Z');
    expect(await screen.findByText('Tạo tài khoản quản trị')).toBeInTheDocument();
    expect(screen.getAllByTestId('log-row')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument();
  });
});
