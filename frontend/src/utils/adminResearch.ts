import type { ResearchSummary } from '../types';
import { formatMoney } from './format';

// ── Số liệu nghiên cứu trên trang quản trị (WBS 4.20): cùng cách diễn đạt với summary.txt (US-22) ──

export type Verdict = 'pass' | 'fail' | 'nodata';

export interface ResearchCheck {
  /** Chỉ số đo */
  label: string;
  /** Giá trị đo được, kèm tử số / mẫu số khi có */
  value: string;
  /** Ngưỡng theo Charter mục 4 */
  target: string;
  verdict: Verdict;
}

export interface ResearchGroup {
  key: 'h1' | 'h2' | 'h3';
  title: string;
  /** Cỡ mẫu */
  sample: string;
  checks: ResearchCheck[];
  note?: string;
}

export const VERDICT_LABELS: Record<Verdict, string> = {
  pass: 'Đạt',
  fail: 'Chưa đạt',
  nodata: 'Chưa đủ dữ liệu',
};

/** 0.356 → "35,6%" */
export const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
/** 7.25 → "7,3 giờ" */
export const hours = (v: number) => `${v.toFixed(1).replace('.', ',')} giờ`;

const NO_DATA = '—';

/** Ba nhóm H1, H2, H3: mỗi chỉ số có giá trị, ngưỡng và kết luận */
export function researchGroups(s: ResearchSummary): ResearchGroup[] {
  const { h1, h2, h3 } = s.metrics;
  const t = s.thresholds;
  const check = (label: string, v: number | null, value: (v: number) => string, target: string, ok: (v: number) => boolean) => ({
    label,
    value: v === null ? NO_DATA : value(v),
    target,
    verdict: (v === null ? 'nodata' : ok(v) ? 'pass' : 'fail') as Verdict,
  });

  return [
    {
      key: 'h1',
      title: 'H1 · Chia theo khoản khác chia đều',
      sample: `${h1.posts} kèo có chi phí (không tính kèo hủy)`,
      checks: [
        check(
          'Kèo có ít nhất một khoản không chia cho tất cả',
          h1.share,
          (v) => `${h1.unevenPosts}/${h1.posts} = ${pct(v)}`,
          `≥ ${pct(t.h1Share)}`,
          (v) => v >= t.h1Share,
        ),
        check(
          'Chênh lệch trung bình mỗi người so với chia đều',
          h1.share === null ? null : h1.meanAbsDiff,
          (v) => `${formatMoney(Math.round(v))} (${h1.people} người)`,
          `≥ ${formatMoney(t.h1Diff)}`,
          (v) => v >= t.h1Diff,
        ),
      ],
      note: 'Mức công bằng (Likert ≥ 4/5) lấy từ khảo sát, không tính ở đây.',
    },
    {
      key: 'h2',
      title: 'H2 · Thu tiền bằng mã QR',
      sample: `${h2.payers} người phải trả trong kèo đã kết thúc ≥ 24 giờ`,
      checks: [
        check(
          'Được đánh dấu đã trả trong 24 giờ sau giờ kết thúc',
          h2.share,
          (v) => `${h2.onTime}/${h2.payers} = ${pct(v)}`,
          `≥ ${pct(t.h2Share)}`,
          (v) => v >= t.h2Share,
        ),
        check(
          'Trung vị thời gian thu đủ một kèo',
          h2.share === null ? null : h2.medianHours,
          (v) => `${hours(v)} (${h2.fullyPaid}/${h2.posts} kèo đã thu đủ)`,
          `≤ ${hours(t.h2MedianHours)}`,
          (v) => v <= t.h2MedianHours,
        ),
      ],
    },
    {
      key: 'h3',
      title: 'H3 · Kèo đủ người trước giờ chơi',
      sample: `${h3.posts} kèo đã tới giờ chơi`,
      checks: [
        check(
          'Đủ người trước giờ chơi (kèo hủy tính là không đủ)',
          h3.share,
          (v) => `${h3.full}/${h3.posts} = ${pct(v)}`,
          `≥ ${pct(t.h3Share)}`,
          (v) => v >= t.h3Share,
        ),
      ],
      note: h3.shareNotCancelled === null ? undefined : `Không tính kèo hủy: ${pct(h3.shareNotCancelled)} (${h3.postsNotCancelled} kèo).`,
    },
  ];
}

/** Ngày YYYY-MM-DD cách `d` một số ngày (theo lịch máy) */
export function shiftDate(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
