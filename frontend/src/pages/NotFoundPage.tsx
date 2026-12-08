import { Link } from 'react-router';
import Icon from '../components/Icon';

export default function NotFoundPage() {
  return (
    <div className="card not-found">
      <span className="not-found__mark" aria-hidden="true">
        <Icon name="shuttle" size={32} />
      </span>
      <p className="not-found__code">404</p>
      <h1 className="not-found__title">Không tìm thấy trang</h1>
      <p className="hint">Đường dẫn không tồn tại hoặc đã bị đổi.</p>
      <Link to="/" className="btn btn--accent not-found__cta">
        Về trang chủ
      </Link>
    </div>
  );
}
