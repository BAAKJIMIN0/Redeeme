package com.redeeme.backend.domain.coupon.dto;

import com.redeeme.backend.domain.coupon.CouponIssueReason;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CouponIssueReportRequest {
    private Long couponId;
    private CouponIssueReason reason;
    private String detail;
}
