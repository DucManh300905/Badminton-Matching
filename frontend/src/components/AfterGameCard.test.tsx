import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { postsApi } from '../api/posts';
import type { PostDetail, PostPayment } from '../types';
import AfterGameCard from './AfterGameCard';

vi.mock('../api/posts', () => ({
  postsApi: { disputeAttendance: vi.fn(), reportNotHappened: vi.fn() },
}));

const payment: PostPayment = {
  hasCosts: true,
  estimate: 50_000,
  bank: null,
  accountNumber: null,
  accountName: null,
  summary: { paidCount: 0, participantCount: 1, collected: 0, expected: 0 },
  attended: null,
  dispute: null,
  notHappenedAt: null,
  canReportNotHappened: false,
};

const postWith = (p: Partial<PostPayment>) => ({ id: 'p1', participants: [], payment: { ...payment, ...p } }) as unknown as PostDetail;

describe('AfterGameCard', () => {
  it('chưa tới giờ chơi, không bị ghi vắng: không hiện gì', () => {
    const { container } = render(<AfterGameCard post={postWith({})} onSaved={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('bị ghi vắng: phải ghi lý do mới gửi được phản hồi', async () => {
    const user = userEvent.setup();
    const saved = postWith({ attended: false, dispute: { note: 'Tôi có đến', at: '2026-12-09T13:00:00Z' } });
    vi.mocked(postsApi.disputeAttendance).mockResolvedValue(saved);
    const onSaved = vi.fn();
    render(<AfterGameCard post={postWith({ attended: false })} onSaved={onSaved} />);

    expect(screen.getByText('Chủ kèo ghi bạn không đến buổi này.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Phản hồi' }));
    await user.click(screen.getByRole('button', { name: 'Gửi phản hồi' }));
    expect(screen.getByText('Hãy ghi ngắn lý do.')).toBeInTheDocument();
    expect(postsApi.disputeAttendance).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Vì sao ghi vắng là sai?'), '  Tôi có đến  ');
    await user.click(screen.getByRole('button', { name: 'Gửi phản hồi' }));
    expect(postsApi.disputeAttendance).toHaveBeenCalledWith('p1', 'Tôi có đến');
    expect(onSaved).toHaveBeenCalledWith(saved);
  });

  it('đã phản hồi: hiện nội dung, không còn nút', () => {
    render(
      <AfterGameCard
        post={postWith({ attended: false, dispute: { note: 'Tôi có đến', at: '2026-12-09T13:00:00Z' } })}
        onSaved={() => {}}
      />,
    );
    expect(screen.getByTestId('dispute-sent')).toHaveTextContent('“Tôi có đến”');
    expect(screen.getByTestId('dispute-sent')).toHaveTextContent('Quản trị viên sẽ xem lại.');
    expect(screen.queryByRole('button', { name: 'Phản hồi' })).not.toBeInTheDocument();
  });

  it('quản trị viên đã xử lý phản hồi: bác bỏ thì giữ vắng, chấp nhận thì báo đã ghi lại có đến', () => {
    const at = '2026-12-09T13:00:00Z';
    const { unmount } = render(
      <AfterGameCard post={postWith({ attended: false, dispute: { note: 'x', at, resolution: 'rejected' } })} onSaved={() => {}} />,
    );
    expect(screen.getByTestId('dispute-sent')).toHaveTextContent('giữ nguyên ghi nhận vắng');
    unmount();
    render(<AfterGameCard post={postWith({ attended: true, dispute: { note: 'x', at, resolution: 'accepted' } })} onSaved={() => {}} />);
    expect(screen.getByTestId('dispute-accepted')).toHaveTextContent('bạn được ghi lại là có đến');
    expect(screen.queryByText('Chủ kèo ghi bạn không đến buổi này.')).not.toBeInTheDocument();
  });

  it('báo kèo không diễn ra: ghi chú không bắt buộc', async () => {
    const user = userEvent.setup();
    vi.mocked(postsApi.reportNotHappened).mockResolvedValue(postWith({ notHappenedAt: '2026-12-09T13:00:00Z' }));
    render(<AfterGameCard post={postWith({ canReportNotHappened: true })} onSaved={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Kèo không diễn ra?' }));
    expect(screen.getByText(/Chủ kèo không biết ai đã báo/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(postsApi.reportNotHappened).toHaveBeenCalledWith('p1', '');
  });

  it('đã báo kèo không diễn ra: chỉ hiện dòng xác nhận', () => {
    render(<AfterGameCard post={postWith({ notHappenedAt: '2026-12-09T13:00:00Z' })} onSaved={() => {}} />);
    expect(screen.getByTestId('not-happened-sent')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kèo không diễn ra?' })).not.toBeInTheDocument();
  });
});
