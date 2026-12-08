import { useEffect, useState } from 'react';
import { usersApi, type Reliability } from '../api/users';
import { formatClock, formatDayMonth } from '../utils/format';
import { levelRatingText } from '../utils/levelRating';
import { Alert, CardTitle } from './ui';

/**
 * Độ tin cậy của chính mình (US-29), ở trang Hồ sơ cá nhân: người cùng kèo thấy "Đã chơi N kèo · có mặt X%".
 * Lỗi tải không chặn trang: ẩn thẻ.
 */
export default function ReliabilityCard() {
  const [data, setData] = useState<Reliability | null>(null);

  useEffect(() => {
    usersApi
      .reliability()
      .then(setData)
      .catch(() => setData(null));
  }, []);

  if (!data) return null;

  return (
    <section data-testid="reliability-card" className="card stack" aria-label="Độ tin cậy">
      <CardTitle icon="check" className="mt-0">
        Độ tin cậy
      </CardTitle>
      {data.restrictedUntil && (
        <Alert tone="info">
          Bạn đã vắng mặt 2 lần trong 30 ngày nên tạm chưa tham gia kèo mới được, mở lại lúc {formatClock(data.restrictedUntil)}{' '}
          {formatDayMonth(data.restrictedUntil)}. Kèo bạn đang tham gia vẫn giữ nguyên.
        </Alert>
      )}
      {data.rate === null ? (
        <p>
          Cần ít nhất {data.minMarked} kèo được chủ kèo điểm danh để hiện độ tin cậy (hiện có {data.marked}).
        </p>
      ) : (
        <>
          <p>
            <strong>Có mặt {data.rate}%</strong>
          </p>
          <p className="hint">
            Đã chơi {data.played} kèo · vắng {data.absent} · rời sát giờ {data.lateLeaves}
          </p>
        </>
      )}
      <p data-testid="my-level-rating">
        {data.levelRating
          ? levelRatingText(data.levelRating)
          : `Chưa đủ ${data.minRatings} lượt đánh giá trình độ từ người cùng chơi (hiện có ${data.levelRatingCount}).`}
      </p>
      <p className="hint">
        Người cùng kèo thấy dòng "Đã chơi N kèo · có mặt X%". Rời kèo trong vòng 2 giờ trước giờ chơi tính bằng nửa lần vắng;
        lần vắng đang có phản hồi chờ quản trị viên xem thì chưa tính. Vắng 2 lần trong 30 ngày thì tạm không tham gia kèo mới
        trong 7 ngày. Đánh giá trình độ chỉ tính các lượt chấm ở trình độ bạn đang đăng ký.
      </p>
    </section>
  );
}
