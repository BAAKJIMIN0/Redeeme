package com.redeeme.backend.domain.coupon;

// 쿠폰 신고 처리 상태. PENDING(관리자 확인 대기) → APPROVED(만료 승인) | REJECTED(아직 사용 가능)
public enum IssueReportStatus {
    PENDING,
    APPROVED,
    REJECTED
}
