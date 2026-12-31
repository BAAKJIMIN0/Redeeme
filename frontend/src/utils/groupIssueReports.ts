import type { CouponIssueReport } from '@/types';
import { kstDate } from '@/utils/kstDate';

// 만료 승인·반려로 처리되는 사유. 백엔드 CouponIssueReportService.EXPIRY_REASONS와 같아야 한다
const EXPIRY_REASONS = ['쿠폰이 만료됐어요', '코드가 작동하지 않아요'];

export interface IssueReportGroup {
  couponId: number;
  reports: CouponIssueReport[];
  proposal?: CouponIssueReport; // AI 만료 제안
  hasExpiryReport: boolean;
  alreadyExpired: boolean;
}

export const isExpiryReport = (report: CouponIssueReport) => EXPIRY_REASONS.includes(report.reason);

const sourceRank = (report: CouponIssueReport) => (report.source === 'AI' ? 0 : 1);

// 같은 쿠폰의 신고를 묶는다. 카드 안에서는 AI 제보가 먼저, 유저 제보가 다음이고 각각 최신순이다.
// 승인할 AI 제안이 있는 쿠폰이 먼저, 이미 만료된 쿠폰이 마지막에 온다
export const groupIssueReports = (reports: CouponIssueReport[]): IssueReportGroup[] => {
  const byCoupon = new Map<number, CouponIssueReport[]>();
  for (const report of reports) {
    byCoupon.set(report.couponId, [...(byCoupon.get(report.couponId) ?? []), report]);
  }

  const today = kstDate();
  const groups = [...byCoupon].map(([couponId, list]) => ({
    couponId,
    reports: [...list].sort((a, b) => sourceRank(a) - sourceRank(b)),
    proposal: list.find((r) => r.proposedExpiredAt),
    hasExpiryReport: list.some(isExpiryReport),
    alreadyExpired: Boolean(list[0].couponExpiredAt && list[0].couponExpiredAt < today),
  }));

  const rank = (g: IssueReportGroup) => (g.alreadyExpired ? 2 : g.proposal ? 0 : 1);
  return groups.sort((a, b) => rank(a) - rank(b));
};
