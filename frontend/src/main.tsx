import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { ChatProvider } from './context/ChatContext';
import './styles/index.css';
import { applyTheme, readTheme, watchSystemTheme } from './utils/theme';

// Chế độ sáng / tối: index.html đã đặt trước khi vẽ; ở đây đồng bộ lại và theo dõi khi máy đổi chế độ
applyTheme(readTheme());
watchSystemTheme();

// Tab mở từ trước lần cập nhật máy chủ vẫn chạy bản cũ: phần tải sau (thư viện PDF…) mang tên file của bản cũ
// đã bị thay → tải lại trang để lấy bản mới. Chỉ một lần trong 10 giây để không lặp vô hạn nếu lỗi do mạng.
window.addEventListener('vite:preloadError', () => {
  const KEY = 'bm-reload-at';
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 10_000) return;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Không ghi được sessionStorage (chế độ riêng tư…): vẫn tải lại
  }
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ChatProvider>
          <App />
        </ChatProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
