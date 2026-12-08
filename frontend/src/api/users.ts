import client, { imageForm, type ApiResponse } from './client';
import type { BankAccount, LevelRatingSummary, PostSummary, User } from '../types';

export type ProfileInput = Partial<Pick<User, 'displayName' | 'gender' | 'level'>> & {
  /** "" = xóa số điện thoại */
  phone?: string;
};

export interface MyPosts {
  /** Kèo tôi đã đăng */
  authored: PostSummary[];
  /** Kèo tôi đã tham gia */
  joined: PostSummary[];
}

/** Chi tiêu theo tháng (US-36) */
export interface Spending {
  /** 6 tháng, cũ → mới; month = "YYYY-MM"; estimated = số kèo tính theo giá dự kiến */
  months: { month: string; total: number; posts: number; estimated: number }[];
  total: number;
}

/** Độ tin cậy của chính mình (US-29); rate = null khi chưa đủ minMarked kèo được điểm danh */
export interface Reliability {
  marked: number;
  played: number;
  absent: number;
  lateLeaves: number;
  rate: number | null;
  minMarked: number;
  /** US-30: đang tạm không tham gia kèo mới được tới lúc này (null = không bị hạn chế) */
  restrictedUntil: string | null;
  /** US-21: người cùng chơi đánh giá trình độ (ở trình độ hiện tại), null = chưa đủ minRatings lượt */
  levelRating: LevelRatingSummary | null;
  levelRatingCount: number;
  minRatings: number;
}

export const usersApi = {
  async reliability() {
    const res = await client.get<ApiResponse<Reliability>>('/users/me/reliability');
    return res.data.data;
  },

  async spending() {
    const res = await client.get<ApiResponse<Spending>>('/users/me/spending');
    return res.data.data;
  },

  async me() {
    const res = await client.get<ApiResponse<User>>('/users/me');
    return res.data.data;
  },

  async updateMe(input: ProfileInput) {
    const res = await client.put<ApiResponse<User>>('/users/me', input);
    return res.data.data;
  },

  /** Lưu / sửa tài khoản nhận tiền (server tự bỏ khoảng trắng, đổi tên sang in hoa không dấu) */
  async setBankAccount(input: BankAccount) {
    const res = await client.put<ApiResponse<User>>('/users/me/bank-account', input);
    return res.data.data;
  },

  /** Tải ảnh đại diện (server tự cắt 256×256, đổi WebP, xóa EXIF / GPS) */
  async uploadAvatar(file: File) {
    const res = await client.put<ApiResponse<User>>('/users/me/avatar', ...imageForm(file));
    return res.data.data;
  },

  async deleteAvatar() {
    const res = await client.delete<ApiResponse<User>>('/users/me/avatar');
    return res.data.data;
  },

  /** 3 tiện ích của thanh dưới, lưu theo tài khoản; null = về mặc định */
  async setTabBar(items: string[] | null) {
    const res = await client.put<ApiResponse<User>>('/users/me/tab-bar', { items });
    return res.data.data;
  },

  async deleteBankAccount() {
    const res = await client.delete<ApiResponse<User>>('/users/me/bank-account');
    return res.data.data;
  },

  /** Kèo đã đăng và đã tham gia (gồm cả kèo đã qua / đã hủy), mới nhất trước */
  async myPosts() {
    const res = await client.get<ApiResponse<MyPosts>>('/users/me/posts');
    return res.data.data;
  },
};
