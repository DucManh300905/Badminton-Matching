import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminApi } from '../api/admin';
import type { AdminReportGroup } from '../types';
import AdminReportsPage from './AdminReportsPage';

vi.mock('../api/admin', () => ({
  adminApi: { reports: vi.fn(), postAction: vi.fn(), disputeAction: vi.fn() },
}));

const GROUP: AdminReportGroup = {
  post: { id: 'p1', courtName: 'Sân Bị Báo', district: 'Hà Đông', startsAt: '2026-12-10T12:00:00Z', status: 'open', hiddenBy: 'reports' },
  host: { id: 'u1', displayName: 'Chủ Kèo', email: 'chu@keo.vn', locked: false, history: { posts: 4, cancelled: 1, reported: 2, hidden: 1 } },
  reports: [
    {
      id: 'r1',
      type: 'post_report',
      reason: 'scam',
      note: 'Đòi cọc trước',
      status: 'open',
      resolution: null,
      reporter: { displayName: 'Người Báo', email: 'bao@x.vn' },
      at: '2026-12-09T03:00:00Z',
    },
    {
      id: 'r2',
      type: 'attendance_dispute',
      reason: null,
      note: '',
      status: 'open',
      resolution: null,
      reporter: { displayName: 'Người Vắng', email: null },
      at: '2026-12-09T04:00:00Z',
    },
  ],
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminReportsPage />
    </MemoryRouter>,
  );

describe('AdminReportsPage', () => {
  afterEach(() => vi.clearAllMocks());

  it('hiện kèo, chủ kèo, lịch sử, lý do báo cáo; khôi phục cần lý do rồi tải lại', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.reports).mockResolvedValueOnce([GROUP]).mockResolvedValueOnce([]);
    vi.mocked(adminApi.postAction).mockResolvedValue({ resolved: 1 });
    renderPage();

    expect(await screen.findByText('Sân Bị Báo · Hà Đông')).toBeInTheDocument();
    expect(screen.getByText('Tạm ẩn (đủ người báo cáo)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Chủ Kèo' })).toHaveAttribute('href', '/quan-tri/nguoi-dung/u1');
    expect(screen.getByText('Đã đăng 4 kèo · hủy 1 · bị báo cáo 2 · đang ẩn 1')).toBeInTheDocument();
    expect(screen.getByText(/Lừa đảo, thu tiền trước/)).toBeInTheDocument();
    expect(screen.getByText('“Đòi cọc trước”')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Khôi phục kèo' }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận: khôi phục kèo' }));
    expect(screen.getByText('Hãy ghi lý do.')).toBeInTheDocument();
    expect(adminApi.postAction).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Lý do khôi phục kèo/), '  Đã gọi sân  ');
    await user.click(screen.getByRole('button', { name: 'Xác nhận: khôi phục kèo' }));
    expect(adminApi.postAction).toHaveBeenCalledWith('p1', 'restore', 'Đã gọi sân');
    expect(await screen.findByText('Đã khôi phục kèo, đóng 1 báo cáo.')).toBeInTheDocument();
    expect(await screen.findByText('Không có báo cáo nào đang chờ.')).toBeInTheDocument();
  });

  it('phản hồi điểm danh: bác bỏ; lỗi từ máy chủ hiện ngay trong ô lý do', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.reports).mockResolvedValue([GROUP]);
    vi.mocked(adminApi.disputeAction).mockRejectedValue(new Error('x'));
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Bác bỏ' }));
    await user.type(screen.getByLabelText(/Lý do bác bỏ/), 'Không có bằng chứng');
    await user.click(screen.getByRole('button', { name: 'Xác nhận: bác bỏ' }));
    expect(adminApi.disputeAction).toHaveBeenCalledWith('r2', 'reject', 'Không có bằng chứng');
    expect(await screen.findByRole('alert')).toHaveTextContent('Đã có lỗi xảy ra.');
  });

  it('Tất cả: tải cả báo cáo đã xử lý', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.reports).mockResolvedValue([]);
    renderPage();
    await screen.findByText('Không có báo cáo nào đang chờ.');
    await user.click(screen.getByRole('button', { name: 'Tất cả' }));
    expect(adminApi.reports).toHaveBeenLastCalledWith(true);
    expect(await screen.findByText('Chưa có báo cáo nào.')).toBeInTheDocument();
  });
});
