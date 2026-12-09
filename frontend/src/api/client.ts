import axios, { isAxiosError } from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
export const TOKEN_KEY = 'bm-token';
/** Token quản trị (WBS 4.20) lưu riêng, không bao giờ gửi kèm API người chơi */
export const ADMIN_TOKEN_KEY = 'bm-admin-token';
/** Phát khi phiên đăng nhập hết hiệu lực; detail = mã lỗi (TOKEN_EXPIRED…) */
export const UNAUTHORIZED_EVENT = 'bm:unauthorized';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

interface ApiErrorBody {
  message?: string;
  code?: string;
  errors?: { field?: string; msg?: string }[];
}

const client = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

// localStorage có thể bị chặn (chế độ riêng tư, chính sách trình duyệt) → không để app sập
const makeTokenStore = (key: string) => ({
  get: () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (token: string) => {
    try {
      localStorage.setItem(key, token);
    } catch {
      // bỏ qua: chỉ mất đăng nhập khi tải lại trang
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(key);
    } catch {
      // bỏ qua
    }
  },
});

export const tokenStore = makeTokenStore(TOKEN_KEY);
export const adminTokenStore = makeTokenStore(ADMIN_TOKEN_KEY);

// Tự gắn JWT vào mọi request
client.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Chỉ xử lý khi request CÓ gửi token, để đăng nhập sai mật khẩu (cũng là 401) không bị ảnh hưởng.
client.interceptors.response.use(
  (res) => res,
  (err) => {
    const hadToken = !!err.config?.headers?.Authorization;
    if (hadToken && err.response?.status === 401) {
      tokenStore.clear();
      const code = (err.response?.data as ApiErrorBody | undefined)?.code ?? 'TOKEN_EXPIRED';
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: code }));
    }
    return Promise.reject(err);
  },
);

// Map theo `code` (docs/API.md)
const CODE_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: 'Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại.',
  UNAUTHORIZED: 'Vui lòng đăng nhập để tiếp tục.',
  TOKEN_EXPIRED: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng.',
  ACCOUNT_LOCKED: 'Tài khoản đã bị khóa do vi phạm quy định. Liên hệ quản trị viên nếu bạn cho rằng đây là nhầm lẫn.',
  INVALID_PASSWORD: 'Mật khẩu hiện tại không đúng.',
  DUPLICATE: 'Dữ liệu này đã tồn tại.',
  RATE_LIMITED: 'Bạn thử quá nhiều lần, vui lòng đợi ít phút rồi thử lại.',
  NOT_FOUND: 'Không tìm thấy dữ liệu.',
  PAYLOAD_TOO_LARGE: 'Nội dung gửi lên quá lớn.',
  SYSTEM_BUSY: 'Hệ thống đang bận, vui lòng thử lại.',
  INTERNAL_ERROR: 'Máy chủ gặp lỗi, vui lòng thử lại sau.',
  POST_NOT_OPEN: 'Kèo đã đủ người hoặc đã bị hủy.',
  POST_STARTED: 'Kèo đã bắt đầu, không thể thay đổi.',
  POST_HIDDEN: 'Kèo đang tạm ẩn để quản trị viên kiểm tra, chưa tham gia được.',
  IS_AUTHOR: 'Bạn là chủ kèo này.',
  ALREADY_JOINED: 'Bạn đã tham gia kèo này rồi.',
  NOT_JOINED: 'Bạn chưa tham gia kèo này.',
  LEVEL_MISMATCH: 'Trình độ của bạn không nằm trong khoảng kèo yêu cầu.',
  NO_SLOT: 'Kèo không còn chỗ phù hợp với giới tính của bạn.',
  NOT_AUTHOR: 'Chỉ chủ kèo mới làm được thao tác này.',
  FILE_TOO_LARGE: 'Ảnh tối đa 5 MB.',
  INVALID_IMAGE: 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.',
  SHUTTLE_LIMIT: 'Tối đa 20 loại cầu.',
  BILL_LIMIT: 'Tối đa 7 ảnh bill mỗi kèo.',
  INVALID_RESET_CODE: 'Mã không đúng hoặc đã hết hạn. Kiểm tra lại, hoặc bấm "Gửi lại mã".',
  PROOF_LIMIT: 'Tối đa 3 ảnh chuyển khoản.',
  NOT_STARTED: 'Chỉ điểm danh được từ giờ bắt đầu kèo.',
  // BR-19 (US-24); DUPLICATE_POST dùng câu của server vì có giờ của kèo trùng
  POST_LIMIT: 'Bạn đang có 3 kèo chưa diễn ra. Hủy bớt hoặc chờ kèo diễn ra rồi đăng tiếp.',
  DAILY_POST_LIMIT: 'Mỗi ngày đăng tối đa 5 kèo. Mai bạn đăng tiếp nhé.',
  NETWORK: 'Không kết nối được máy chủ. Kiểm tra mạng hoặc backend.',
  // Trang quản trị (WBS 4.20)
  NOT_ADMIN: 'Chỉ quản trị viên mới dùng được chức năng này.',
  RESEARCH_NOT_CONFIGURED: 'Máy chủ chưa đặt RESEARCH_SALT nên chưa xuất được số liệu (docs/DEPLOY.md mục 9).',
};

/** Trường bị trùng → câu dễ hiểu (backend chỉ báo tên trường) */
const DUPLICATE_FIELDS: Record<string, string> = {
  email: 'Email này đã được đăng ký.',
};

export interface ApiErrorInfo {
  code: string;
  message: string;
  /** Lỗi theo từng trường, vd { email: 'Email không hợp lệ' } */
  fields: Record<string, string>;
}

/** Chuyển mọi lỗi từ axios thành thông báo tiếng Việt để hiển thị */
export function toApiError(err: unknown): ApiErrorInfo {
  if (!isAxiosError(err)) {
    return { code: 'UNKNOWN', message: 'Đã có lỗi xảy ra.', fields: {} };
  }
  if (!err.response) {
    return { code: 'NETWORK', message: CODE_MESSAGES.NETWORK, fields: {} };
  }

  const data = err.response.data as ApiErrorBody | undefined;
  const code = data?.code ?? 'INTERNAL_ERROR';
  const fields: Record<string, string> = {};

  for (const e of data?.errors ?? []) {
    if (!e.field) continue;
    // "slots.male" → hiển thị chung ở ô "slots"
    const field = e.field.split('.')[0];
    const msg = code === 'DUPLICATE' ? (DUPLICATE_FIELDS[field] ?? CODE_MESSAGES.DUPLICATE) : (e.msg ?? '');
    fields[field] ??= msg;
  }

  const duplicateMsg = code === 'DUPLICATE' ? Object.values(fields)[0] : undefined;
  return {
    code,
    message: duplicateMsg ?? CODE_MESSAGES[code] ?? data?.message ?? 'Đã có lỗi xảy ra.',
    fields,
  };
}

/** Gửi một ảnh (trường `image`). Phải đặt multipart, nếu không axios đổi FormData thành JSON */
export function imageForm(file: File) {
  const form = new FormData();
  form.append('image', file);
  return [form, { headers: { 'Content-Type': 'multipart/form-data' } }] as const;
}

export default client;
