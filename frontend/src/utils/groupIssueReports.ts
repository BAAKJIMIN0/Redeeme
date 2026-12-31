import type { CouponIssueReport } from '@/types';
import { isExpired } from '@/utils/couponExpiry';

export interface IssueReportGroup {
  couponId: number;
  reports: CouponIssueReport[];
  proposal?: CouponIssueReport; // AI 만료 제안
  hasExpiryReport: boolean;
  alreadyExpired: boolean;
}

const sourceRank = (report: CouponIssueReport) => (report.source === 'AI' ? 0 : 1);

// 같은 쿠폰의 신고를 묶는다. 카드 안에서는 AI 제보가 먼저, 유저 제보가 다음이고 각각 최신순이다.
// 승인할 AI 제안이 있는 쿠폰이 먼저, 이미 만료된 쿠폰이 마지막에 온다
export const groupIssueReports = (reports: CouponIssueReport[]): IssueReportGroup[] => {
  const byCoupon = new Map<number, CouponIssueReport[]>();
  for (const report of reports) {
    byCoupon.set(report.couponId, [...(byCoupon.get(report.couponId) ?? []), report]);
  }

  const groups = [...byCoupon].map(([couponId, list]) => ({
    couponId,
    reports: [...list].sort((a, b) => sourceRank(a) - sourceRank(b)),
    proposal: list.find((r) => r.proposedExpiredAt),
    hasExpiryReport: list.some((r) => r.expiryRelated),
    alreadyExpired: isExpired(list[0].couponExpiredAt),
  }));

  const rank = (g: IssueReportGroup) => (g.alreadyExpired ? 2 : g.proposal ? 0 : 1);
  return groups.sort((a, b) => rank(a) - rank(b));
};
