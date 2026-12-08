import { describe, expect, it } from 'vitest';
import {
  formatDateShort,
  formatLevelRange,
  formatMoney,
  formatPrice,
  formatSlots,
  formatClock,
  formatDayMonth,
  formatDuration,
  formatTimeRange,
  initials,
} from './format';

describe('format', () => {
  it('formatMoney: 0 vẫn là số tiền (tổng đã thu), không phải "Miễn phí"', () => {
    expect(formatMoney(0)).toBe('0đ');
    expect(formatMoney(106_000)).toBe('106.000đ');
  });

  it('formatDateShort: thứ + ngày/tháng', () => {
    expect(formatDateShort('2026-11-28')).toBe('T7, 28/11');
    expect(formatDateShort('2026-11-29')).toBe('CN, 29/11');
  });

  it('formatPrice', () => {
    expect(formatPrice(50_000)).toBe('50.000đ');
    expect(formatPrice(0)).toBe('Miễn phí');
  });

  it('formatClock: giờ:phút có số 0 đứng đầu', () => {
    expect(formatClock(new Date(2026, 11, 3, 7, 5).toISOString())).toBe('07:05');
  });

  it('formatTimeRange hiển thị thứ, ngày và khung giờ', () => {
    const start = new Date(2026, 10, 13, 19, 0).toISOString(); // T6 13/11
    const end = new Date(2026, 10, 13, 21, 30).toISOString();
    expect(formatTimeRange(start, end)).toBe('T6, 13/11 · 19:00–21:30');
  });

  it('formatLevelRange', () => {
    expect(formatLevelRange('TB', 'TB')).toBe('TB');
    expect(formatLevelRange('TB_MINUS', 'KHA')).toBe('TB- → Khá');
  });

  it('formatSlots bỏ qua loại chỗ bằng 0', () => {
    expect(formatSlots({ male: 2, female: 0, any: 1 })).toBe('2 nam · 1 bất kỳ');
    expect(formatSlots({ male: 0, female: 0, any: 0 })).toBe('');
  });
});

describe('thẻ kèo (WBS 4.19)', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 8, h, m).toISOString();
  it.each([
    [at(19), at(21), '2 giờ'],
    [at(5, 30), at(7), '1,5 giờ'],
    [at(18), at(18, 45), '45 phút'],
  ])('formatDuration %s → %s = %p', (s, e, expected) => {
    expect(formatDuration(s, e)).toBe(expected);
  });

  it('formatDayMonth: thứ + ngày/tháng', () => {
    expect(formatDayMonth(at(19))).toBe('T3 08/12');
  });
});

describe('initials', () => {
  it.each([
    ['An Đức Mạnh', 'M'],
    ['  thu  ', 'T'],
    ['đạt', 'Đ'],
    ['', '?'],
  ])('%p → %p', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
