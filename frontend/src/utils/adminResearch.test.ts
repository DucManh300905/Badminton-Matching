import { describe, expect, it } from 'vitest';
import type { ResearchSummary } from '../types';
import { hours, pct, researchGroups, shiftDate } from './adminResearch';

const base: ResearchSummary = {
  from: '2026-12-01',
  to: '2026-12-14',
  posts: 0,
  excludedPosts: 0,
  metrics: {
    h1: { posts: 0, unevenPosts: 0, share: null, people: 0, meanAbsDiff: null },
    h2: { payers: 0, onTime: 0, share: null, posts: 0, fullyPaid: 0, medianHours: null },
    h3: { posts: 0, full: 0, share: null, postsNotCancelled: 0, shareNotCancelled: null },
  },
  thresholds: { h1Share: 0.3, h1Diff: 20_000, h2Share: 0.8, h2MedianHours: 12, h3Share: 0.6 },
  files: [],
  summary: '',
};

describe('researchGroups', () => {
  it('chưa có dữ liệu: mọi chỉ số "chưa đủ dữ liệu", không ghi giá trị', () => {
    const groups = researchGroups(base);
    expect(groups.map((g) => g.key)).toEqual(['h1', 'h2', 'h3']);
    for (const c of groups.flatMap((g) => g.checks)) {
      expect(c.verdict).toBe('nodata');
      expect(c.value).toBe('—');
    }
    expect(groups[0].sample).toBe('0 kèo có chi phí (không tính kèo hủy)');
  });

  it('có dữ liệu: giá trị, ngưỡng và kết luận như summary.txt', () => {
    const groups = researchGroups({
      ...base,
      metrics: {
        h1: { posts: 10, unevenPosts: 4, share: 0.4, people: 12, meanAbsDiff: 25_400 },
        h2: { payers: 20, onTime: 15, share: 0.75, posts: 6, fullyPaid: 5, medianHours: 7.25 },
        h3: { posts: 8, full: 5, share: 0.625, postsNotCancelled: 6, shareNotCancelled: 0.8333 },
      },
    });
    const [h1, h2, h3] = groups;
    expect(h1.checks[0]).toEqual({
      label: 'Kèo có ít nhất một khoản không chia cho tất cả',
      value: '4/10 = 40,0%',
      target: '≥ 30,0%',
      verdict: 'pass',
    });
    expect(h1.checks[1]).toMatchObject({ value: '25.400đ (12 người)', target: '≥ 20.000đ', verdict: 'pass' });
    expect(h2.checks[0]).toMatchObject({ value: '15/20 = 75,0%', target: '≥ 80,0%', verdict: 'fail' });
    expect(h2.checks[1]).toMatchObject({ value: '7,3 giờ (5/6 kèo đã thu đủ)', target: '≤ 12,0 giờ', verdict: 'pass' });
    expect(h3.checks[0]).toMatchObject({ value: '5/8 = 62,5%', verdict: 'pass' });
    expect(h3.note).toBe('Không tính kèo hủy: 83,3% (6 kèo).');
  });

  it('có người phải trả nhưng chưa kèo nào thu đủ: trung vị "chưa đủ dữ liệu"', () => {
    const [, h2] = researchGroups({
      ...base,
      metrics: { ...base.metrics, h2: { payers: 3, onTime: 0, share: 0, posts: 1, fullyPaid: 0, medianHours: null } },
    });
    expect(h2.checks[0].verdict).toBe('fail');
    expect(h2.checks[1].verdict).toBe('nodata');
  });
});

describe('định dạng', () => {
  it('phần trăm, giờ, lùi ngày', () => {
    expect(pct(0.356)).toBe('35,6%');
    expect(hours(12)).toBe('12,0 giờ');
    expect(shiftDate('2026-12-09', -30)).toBe('2026-11-09');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
  });
});
