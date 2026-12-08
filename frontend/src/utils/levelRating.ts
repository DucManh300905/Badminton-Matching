import type { LevelRatingSummary, LevelVerdict } from '../types';

// ── Đánh giá trình độ sau buổi chơi (US-21) ──

/** Nhãn của lựa chọn khi chấm */
export const VERDICT_OPTIONS: [LevelVerdict, string][] = [
  ['right', 'Đúng trình độ'],
  ['higher', 'Cao hơn'],
  ['lower', 'Thấp hơn'],
];

const SUMMARY: Record<LevelVerdict, string> = {
  right: 'đúng trình độ',
  higher: 'chơi tốt hơn mức đăng ký',
  lower: 'chưa tới mức đăng ký',
};

/** "Người cùng chơi đánh giá: đúng trình độ (5/6)" */
export const levelRatingText = (s: LevelRatingSummary) => `Người cùng chơi đánh giá: ${SUMMARY[s.verdict]} (${s.count}/${s.total})`;
