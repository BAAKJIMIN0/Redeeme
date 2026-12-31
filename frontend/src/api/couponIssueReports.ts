import { client } from '@/api/client';
import type { CouponIssueReason } from '@/types';

export const createCouponIssueReport = async (data: { couponId: number; reason: CouponIssueReason; detail?: string }) => {
  const response = await client.post('/coupon-issue-reports', data);
  return response.data;
};
