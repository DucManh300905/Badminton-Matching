import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { postsApi } from '../api/posts';
import type { PostDetail } from '../types';
import ReportPostCard from './ReportPostCard';

vi.mock('../api/posts', () => ({
  postsApi: { reportPost: vi.fn() },
}));

const postWith = (myReport: PostDetail['myReport']) => ({ id: 'p1', participants: [], myReport }) as unknown as PostDetail;

describe('ReportPostCard', () => {
  it('khách / chủ kèo (không có myReport): không hiện gì', () => {
    const { container } = render(<ReportPostCard post={postWith(undefined)} onSaved={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('phải chọn lý do mới gửi được; gửi kèm ghi chú đã bỏ khoảng trắng thừa', async () => {
    const user = userEvent.setup();
    const saved = postWith({ reason: 'scam', note: 'Đòi cọc trước', at: '2026-12-09T13:00:00Z' });
    vi.mocked(postsApi.reportPost).mockResolvedValue(saved);
    const onSaved = vi.fn();
    render(<ReportPostCard post={postWith(null)} onSaved={onSaved} />);

    await user.click(screen.getByRole('button', { name: 'Báo cáo kèo này' }));
    await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(screen.getByText('Hãy chọn lý do.')).toBeInTheDocument();
    expect(postsApi.reportPost).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText('Lừa đảo, thu tiền trước'));
    expect(screen.queryByText('Hãy chọn lý do.')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Ghi chú (không bắt buộc)'), '  Đòi cọc trước  ');
    await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(postsApi.reportPost).toHaveBeenCalledWith('p1', 'scam', 'Đòi cọc trước');
    expect(onSaved).toHaveBeenCalledWith(saved);
  });

  it('Hủy thì đóng lại và xóa lựa chọn', async () => {
    const user = userEvent.setup();
    render(<ReportPostCard post={postWith(null)} onSaved={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Báo cáo kèo này' }));
    await user.click(screen.getByLabelText('Kèo giả'));
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getByRole('button', { name: 'Báo cáo kèo này' }));
    expect(screen.getByLabelText('Kèo giả')).not.toBeChecked();
  });

  it('lỗi từ máy chủ hiện trong thẻ', async () => {
    const user = userEvent.setup();
    const conflict = { isAxiosError: true, response: { status: 409, data: { code: 'ALREADY_REPORTED', message: 'Bạn đã báo cáo kèo này' } } };
    vi.mocked(postsApi.reportPost).mockImplementation(async () => {
      throw conflict;
    });
    render(<ReportPostCard post={postWith(null)} onSaved={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Báo cáo kèo này' }));
    await user.click(screen.getByLabelText('Quảng cáo'));
    await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Bạn đã báo cáo kèo này');
  });

  it('đã báo cáo: hiện lý do và thời điểm, không còn nút báo cáo', () => {
    render(<ReportPostCard post={postWith({ reason: 'fake', note: '', at: '2026-12-09T13:00:00Z' })} onSaved={() => {}} />);
    expect(screen.getByTestId('report-sent')).toHaveTextContent('(Kèo giả)');
    expect(screen.queryByRole('button', { name: 'Báo cáo kèo này' })).not.toBeInTheDocument();
  });
});
