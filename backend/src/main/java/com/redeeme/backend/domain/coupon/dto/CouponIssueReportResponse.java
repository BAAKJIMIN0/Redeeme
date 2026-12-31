package com.redeeme.backend.domain.coupon.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.redeeme.backend.domain.common.ReportSource;
import com.redeeme.backend.domain.coupon.CouponIssueReason;
import com.redeeme.backend.domain.coupon.CouponIssueReport;

import lombok.Getter;

@Getter
public class CouponIssueReportResponse {
    private final Long id;
    private final Long reporterId;
    private final Long couponId;
    private final String couponCode;
    private final LocalDate couponExpiredAt;
    private final String korName;
    private final String server;
    private final CouponIssueReason reason;
    private final boolean expiryRelated;
    private final String detail;
    private final ReportSource source;
    private final LocalDate proposedExpiredAt;
    private final String sourceUrl;
    private final LocalDateTime createdAt;

    public CouponIssueReportResponse(CouponIssueReport report) {
        this.id = report.getId();
        this.reporterId = report.getReporter() != null ? report.getReporter().getId() : null;
        this.couponId = report.getCoupon().getId();
        this.couponCode = report.getCoupon().getCode();
        this.couponExpiredAt = report.getCoupon().getExpiredAt();
        this.korName = report.getCoupon().getGame().getKorName();
        this.server = report.getCoupon().getServer();
        this.reason = report.getReason();
        this.expiryRelated = report.getReason().isExpiryRelated();
        this.detail = report.getDetail();
        this.source = report.getSource() != null ? report.getSource() : ReportSource.USER;
        this.proposedExpiredAt = report.getProposedExpiredAt();
        this.sourceUrl = report.getSourceUrl();
        this.createdAt = report.getCreatedAt();
    }
}
