package com.redeeme.backend.domain.coupon;

import com.fasterxml.jackson.annotation.JsonCreator;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

// 쿠폰 신고 사유. 화면 문구는 프론트 utils/issueReasons.ts에 있다
@Getter
@RequiredArgsConstructor
public enum CouponIssueReason {
    EXPIRED("쿠폰이 만료됐어요", true),
    NOT_WORKING("코드가 작동하지 않아요", true),
    WRONG_REWARD("보상이 잘못 작성됐어요", false),
    OTHER("기타", false);

    // 코드값으로 바꾸기 전에 DB에 저장하던 문구. 예전 신고를 읽을 때만 쓴다
    private final String legacyText;
    // 만료 승인·반려로 함께 처리되는 사유인지
    private final boolean expiryRelated;

    @JsonCreator
    public static CouponIssueReason from(String value) {
        for (CouponIssueReason reason : values()) {
            if (reason.name().equals(value) || reason.legacyText.equals(value)) {
                return reason;
            }
        }
        return OTHER;
    }
}
