import axios, { isAxiosError } from 'axios';
import { adminTokenStore, API_URL, type ApiResponse } from './client';
import type { AdminOverview, AdminProfile, ResearchSummary } from '../types';

/** Phát khi phiên quản trị hết hiệu lực (401) */
export const ADMIN_UNAUTHORIZED_EVENT = 'bm:admin-unauthorized';

// Axios riêng: chỉ gắn token quản trị, không dùng chung interceptor với phần người chơi
const adminClient = axios.create({
  baseURL: `${API_URL}/admin`,
  headers: { 'Content-Type': 'application/json' },
});

adminClient.interceptors.request.use((config) => {
  const token = adminTokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

adminClient.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      adminTokenStore.clear();
      window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT));
    }
    return Promise.reject(err);
  },
);

/** Lỗi của request tải file (responseType blob): đọc lại thân lỗi JSON để toApiError hiểu được */
async function readBlobError(err: unknown): Promise<never> {
  if (isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      err.response.data = JSON.parse(await err.response.data.text());
    } catch {
      // không phải JSON: giữ nguyên
    }
  }
  throw err;
}

/** Lưu file về máy bằng thẻ <a download> */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const adminApi = {
  async me() {
    const res = await adminClient.get<ApiResponse<AdminProfile>>('/me');
    return res.data.data;
  },

  async overview() {
    const res = await adminClient.get<ApiResponse<AdminOverview>>('/overview');
    return res.data.data;
  },

  /** H1–H3 và cỡ mẫu trong khoảng ngày (YYYY-MM-DD, giờ Việt Nam) */
  async research(from: string, to: string) {
    const res = await adminClient.get<ApiResponse<ResearchSummary>>('/research', { params: { from, to } });
    return res.data.data;
  },

  /** Tải file .zip (5 CSV, summary.txt, README.txt) */
  async downloadResearch(from: string, to: string) {
    const res = await adminClient
      .get<Blob>('/research/download', { params: { from, to }, responseType: 'blob' })
      .catch(readBlobError);
    saveBlob(res.data, `so-lieu-nghien-cuu_${from}_${to}.zip`);
  },
};
