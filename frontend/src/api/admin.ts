import axios, { isAxiosError } from 'axios';
import { adminTokenStore, API_URL, type ApiResponse } from './client';
import type {
  AdminActionRow,
  AdminOverview,
  AdminProfile,
  AdminReportGroup,
  AdminUserDetail,
  AdminUserPage,
  ResearchSummary,
} from '../types';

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

  /** Báo cáo theo từng kèo; all = cả báo cáo đã xử lý */
  async reports(all = false) {
    const res = await adminClient.get<ApiResponse<AdminReportGroup[]>>('/reports', { params: all ? { all: 1 } : {} });
    return res.data.data;
  },

  /** Khôi phục / ẩn hẳn kèo; trả số báo cáo đã đóng */
  async postAction(postId: string, action: 'restore' | 'hide', reason: string) {
    const res = await adminClient.post<ApiResponse<{ resolved: number }>>(`/posts/${postId}/${action}`, { reason });
    return res.data.data;
  },

  /** Chấp nhận / bác bỏ phản hồi điểm danh */
  async disputeAction(reportId: string, action: 'accept' | 'reject', reason: string) {
    const res = await adminClient.post<ApiResponse<{ resolution: string }>>(`/reports/${reportId}/${action}`, { reason });
    return res.data.data;
  },

  async users(q: string, locked: boolean, page: number) {
    const params: Record<string, string | number> = { page };
    if (q.trim()) params.q = q.trim();
    if (locked) params.locked = 1;
    const res = await adminClient.get<ApiResponse<AdminUserPage>>('/users', { params });
    return res.data.data;
  },

  async user(id: string) {
    const res = await adminClient.get<ApiResponse<AdminUserDetail>>(`/users/${id}`);
    return res.data.data;
  },

  /** Khóa / mở khóa tài khoản */
  async userAction(id: string, action: 'lock' | 'unlock', reason: string) {
    const res = await adminClient.post<ApiResponse<{ email: string; hiddenPosts?: number }>>(`/users/${id}/${action}`, { reason });
    return res.data.data;
  },

  /** Nhật ký, mới nhất trước; before = mốc `at` của dòng cuối đang xem (xem thêm) */
  async actions(before?: string) {
    const res = await adminClient.get<ApiResponse<AdminActionRow[]>>('/actions', {
      params: { limit: ACTIONS_PAGE, ...(before ? { before } : {}) },
    });
    return res.data.data;
  },
};

export const ACTIONS_PAGE = 30;
