import type { ReportSource } from '@/types/report';

export interface CouponIssueReport {
  id: number;
  reporterId: number | null;
  couponId: number;
  couponCode: string;
  couponExpiredAt?: string | null;
  korName: string;
  server: string;
  reason: string;
  detail?: string;
  source: ReportSource;
  proposedExpiredAt?: string | null; // AI 만료 제안에만 있음
  sourceUrl?: string | null;
  createdAt: string;
}
