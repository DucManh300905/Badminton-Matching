import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminApi } from '../api/admin';
import type { ResearchSummary } from '../types';
import AdminResearchPage from './AdminResearchPage';

vi.mock('../api/admin', () => ({
  adminApi: { research: vi.fn(), downloadResearch: vi.fn() },
}));

const SUMMARY: ResearchSummary = {
  from: '2026-11-09',
  to: '2026-12-09',
  posts: 20,
  excludedPosts: 2,
  metrics: {
    h1: { posts: 10, unevenPosts: 4, share: 0.4, people: 30, meanAbsDiff: 12000 },
    h2: { payers: 25, onTime: 20, share: 0.8, posts: 8, fullyPaid: 6, medianHours: 5 },
    h3: { posts: 0, full: 0, share: null, postsNotCancelled: 0, shareNotCancelled: null },
  },
  thresholds: { h1Share: 0.3, h1Diff: 10000, h2Share: 0.7, h2MedianHours: 24, h3Share: 0.6 },
  files: [
    { name: 'posts.csv', rows: 20 },
    { name: 'participants.csv', rows: 60 },
  ],
  summary: 'TOM TAT',
};

describe('AdminResearchPage', () => {
  afterEach(() => vi.clearAllMocks());

  it('mặc định 30 ngày gần nhất; Xem số liệu hiện H1–H3 kèm kết luận và danh sách file', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.research).mockResolvedValue(SUMMARY);
    render(<AdminResearchPage />);

    const from = screen.getByLabelText('Từ ngày') as HTMLInputElement;
    const to = screen.getByLabelText('Đến ngày') as HTMLInputElement;
    expect(from.value).not.toBe('');
    expect(new Date(to.value).getTime() - new Date(from.value).getTime()).toBe(30 * 86400000);

    await user.click(screen.getByRole('button', { name: 'Xem số liệu' }));
    expect(adminApi.research).toHaveBeenCalledWith(from.value, to.value);
    expect(await screen.findByText('20 kèo trong khoảng 2026-11-09 → 2026-12-09')).toBeInTheDocument();
    expect(screen.getByText('4/10 = 40,0%')).toBeInTheDocument();
    expect(screen.getAllByText('Đạt')).toHaveLength(4);
    expect(screen.getByText('Chưa đủ dữ liệu')).toBeInTheDocument();
    expect(screen.getByText('participants.csv')).toBeInTheDocument();
  });

  it('Tải số liệu gọi tải zip đúng khoảng ngày đã xem; lỗi hiện thông báo', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.research).mockResolvedValue(SUMMARY);
    vi.mocked(adminApi.downloadResearch).mockRejectedValue(new Error('x'));
    render(<AdminResearchPage />);

    await user.click(screen.getByRole('button', { name: 'Xem số liệu' }));
    await user.click(await screen.findByRole('button', { name: 'Tải số liệu (.zip)' }));
    expect(adminApi.downloadResearch).toHaveBeenCalledWith('2026-11-09', '2026-12-09');
    expect(await screen.findByRole('alert')).toHaveTextContent('Đã có lỗi xảy ra.');
  });
});
