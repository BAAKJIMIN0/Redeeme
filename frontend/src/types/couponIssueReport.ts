import type { ReportSource } from '@/types/report';

export type CouponIssueReason = 'EXPIRED' | 'NOT_WORKING' | 'WRONG_REWARD' | 'OTHER';

export interface CouponIssueReport {
  id: number;
  reporterId: number | null;
  couponId: number;
  couponCode: string;
  couponExpiredAt?: string | null;
  korName: string;
  server: string;
  reason: CouponIssueReason;
  expiryRelated: boolean; // 만료 승인·반려로 함께 처리되는 신고인지
  detail?: string;
  source: ReportSource;
  proposedExpiredAt?: string | null; // AI 만료 제안에만 있음
  sourceUrl?: string | null;
  createdAt: string;
}
