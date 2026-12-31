package com.redeeme.backend.domain.coupon;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.redeeme.backend.domain.common.ReportSource;
import com.redeeme.backend.domain.user.User;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "coupon_issue_reports")
@Getter @Setter
@NoArgsConstructor
public class CouponIssueReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reporter_id")
    private User reporter;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "coupon_id", nullable = false)
    private Coupon coupon;

    @Convert(converter = CouponIssueReasonConverter.class)
    @Column(nullable = false)
    private CouponIssueReason reason;

    @Column(columnDefinition = "TEXT")
    private String detail;
    @Enumerated(EnumType.STRING)
    @Column(columnDefinition = "varchar(10) not null default 'USER'")
    private ReportSource source = ReportSource.USER;

    @Enumerated(EnumType.STRING)
    @Column(columnDefinition = "varchar(10) not null default 'PENDING'")
    private IssueReportStatus status = IssueReportStatus.PENDING;

    // AI 만료 제안에만 있는 값. 관리자가 승인하면 쿠폰 만료일이 된다
    private LocalDate proposedExpiredAt;

    @Column(length = 500)
    private String sourceUrl;

    // 관리자가 승인·반려한 시각
    private LocalDateTime processedAt;

    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
