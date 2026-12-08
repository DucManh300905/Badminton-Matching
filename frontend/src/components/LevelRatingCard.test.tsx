import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { postsApi } from '../api/posts';
import type { PostDetail, PostRating } from '../types';
import LevelRatingCard from './LevelRatingCard';

vi.mock('../api/posts', () => ({
  postsApi: { rateLevels: vi.fn() },
}));

const targets: PostRating['targets'] = [
  { id: 'h', displayName: 'Minh', level: 'TB', isHost: true },
  { id: 'b', displayName: 'Bình', level: 'KHA', isHost: false },
];

const postWith = (rating: PostRating | undefined) => ({ id: 'p1', participants: [], rating }) as unknown as PostDetail;

describe('LevelRatingCard', () => {
  it('chưa mở đánh giá (chưa kết thúc / bị ghi vắng / khách): không hiện gì', () => {
    const { container } = render(<LevelRatingCard post={postWith({ canRate: false, targets: [], mine: {} })} onSaved={() => {}} />);
    expect(container).toBeEmptyDOMElement();
    const { container: c2 } = render(<LevelRatingCard post={postWith(undefined)} onSaved={() => {}} />);
    expect(c2).toBeEmptyDOMElement();
  });

  it('hiện người được chấm kèm trình độ đã đăng ký; chỉ gửi lượt mới hoặc đã đổi', async () => {
    const user = userEvent.setup();
    const saved = postWith({ canRate: true, targets, mine: { h: 'right', b: 'higher' } });
    vi.mocked(postsApi.rateLevels).mockResolvedValue(saved);
    const onSaved = vi.fn();
    render(<LevelRatingCard post={postWith({ canRate: true, targets, mine: { h: 'right' } })} onSaved={onSaved} />);

    expect(screen.getByText('Chủ kèo · TB')).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Lưu đánh giá' });
    expect(save).toBeDisabled();

    const bình = screen.getByRole('group', { name: 'Trình độ của Bình' });
    await user.click(bình.querySelector('input[value="higher"]')!);
    expect(save).toBeEnabled();
    await user.click(save);

    expect(postsApi.rateLevels).toHaveBeenCalledWith('p1', [{ userId: 'b', verdict: 'higher' }]);
    expect(onSaved).toHaveBeenCalledWith(saved);
    expect(await screen.findByText('Đã lưu đánh giá.')).toBeInTheDocument();
    expect(save).toBeDisabled();
  });
});
