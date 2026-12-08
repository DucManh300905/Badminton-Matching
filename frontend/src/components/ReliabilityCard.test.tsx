import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usersApi } from '../api/users';
import { formatClock, formatDayMonth } from '../utils/format';
import ReliabilityCard from './ReliabilityCard';

vi.mock('../api/users', () => ({
  usersApi: { reliability: vi.fn() },
}));

const base = {
  marked: 0,
  played: 0,
  absent: 0,
  lateLeaves: 0,
  rate: null,
  minMarked: 3,
  restrictedUntil: null,
  levelRating: null,
  levelRatingCount: 0,
  minRatings: 3,
};

describe('ReliabilityCard', () => {
  it('chưa đủ kèo được điểm danh: báo cần bao nhiêu kèo nữa', async () => {
    vi.mocked(usersApi.reliability).mockResolvedValue({ ...base, marked: 2, played: 2 });
    render(<ReliabilityCard />);
    expect(await screen.findByText('Cần ít nhất 3 kèo được chủ kèo điểm danh để hiện độ tin cậy (hiện có 2).')).toBeInTheDocument();
  });

  it('đủ kèo: hiện tỉ lệ có mặt và số liệu chi tiết', async () => {
    vi.mocked(usersApi.reliability).mockResolvedValue({ ...base, marked: 4, played: 3, absent: 1, lateLeaves: 1, rate: 70 });
    render(<ReliabilityCard />);
    expect(await screen.findByText('Có mặt 70%')).toBeInTheDocument();
    expect(screen.getByText('Đã chơi 3 kèo · vắng 1 · rời sát giờ 1')).toBeInTheDocument();
  });

  it('đang bị hạn chế tham gia: báo ngày mở lại', async () => {
    const until = '2026-12-15T12:00:00Z';
    vi.mocked(usersApi.reliability).mockResolvedValue({ ...base, marked: 2, absent: 2, restrictedUntil: until });
    render(<ReliabilityCard />);
    // Giờ hiển thị theo múi giờ của máy (CI chạy UTC): so với chính hàm định dạng
    expect(await screen.findByRole('status')).toHaveTextContent(`mở lại lúc ${formatClock(until)} ${formatDayMonth(until)}`);
    expect(screen.queryByText(/Có mặt/)).not.toBeInTheDocument();
  });

  it('đánh giá trình độ: chưa đủ lượt thì báo số lượt, đủ thì hiện kết quả', async () => {
    vi.mocked(usersApi.reliability).mockResolvedValue({ ...base, levelRatingCount: 2 });
    const { unmount } = render(<ReliabilityCard />);
    expect(await screen.findByTestId('my-level-rating')).toHaveTextContent('Chưa đủ 3 lượt đánh giá trình độ từ người cùng chơi (hiện có 2).');
    unmount();
    vi.mocked(usersApi.reliability).mockResolvedValue({
      ...base,
      levelRating: { verdict: 'higher', count: 4, total: 5 },
      levelRatingCount: 5,
    });
    render(<ReliabilityCard />);
    expect(await screen.findByTestId('my-level-rating')).toHaveTextContent(
      'Người cùng chơi đánh giá: chơi tốt hơn mức đăng ký (4/5)',
    );
  });

  it('lỗi tải: không hiện thẻ', async () => {
    vi.mocked(usersApi.reliability).mockImplementation(async () => {
      throw new Error('x');
    });
    const { container } = render(<ReliabilityCard />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });
});
