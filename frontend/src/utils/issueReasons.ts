import type { CouponIssueReason } from '@/types';

// 신고 사유의 화면 문구. 자유롭게 고쳐도 된다(서버와는 코드값으로만 주고받는다)
export const ISSUE_REASON_LABELS: Record<CouponIssueReason, string> = {
  EXPIRED: '쿠폰이 만료됐어요',
  NOT_WORKING: '코드가 작동하지 않아요',
  WRONG_REWARD: '보상이 잘못 작성됐어요',
  OTHER: '기타',
};

// 신고 창에 보여주는 순서
export const ISSUE_REASONS: CouponIssueReason[] = ['EXPIRED', 'NOT_WORKING', 'WRONG_REWARD', 'OTHER'];
