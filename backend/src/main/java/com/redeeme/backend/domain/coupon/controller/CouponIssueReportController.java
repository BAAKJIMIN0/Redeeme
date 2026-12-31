package com.redeeme.backend.domain.coupon.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import com.redeeme.backend.domain.coupon.CouponIssueReportService;
import com.redeeme.backend.domain.coupon.dto.CouponExpiryApproveRequest;
import com.redeeme.backend.domain.coupon.dto.CouponIssueReportRequest;
import com.redeeme.backend.domain.coupon.dto.CouponIssueReportResponse;

import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class CouponIssueReportController {

    private final CouponIssueReportService couponIssueReportService;

    @PostMapping("/api/coupon-issue-reports")
    public ResponseEntity<String> createReport(
            @AuthenticationPrincipal Long userId,
            @RequestBody CouponIssueReportRequest request) {
        couponIssueReportService.createReport(userId, request);
        return ResponseEntity.ok("쿠폰 신고가 접수되었습니다.");
    }

    @GetMapping("/api/admin/coupon-issue-reports")
    public ResponseEntity<List<CouponIssueReportResponse>> getReports(
            @RequestParam(required = false) Long couponId) {
        return ResponseEntity.ok(couponIssueReportService.getPendingReports(couponId));
    }

    @GetMapping("/api/admin/coupon-issue-reports/counts")
    public ResponseEntity<Map<Long, Long>> getReportCounts() {
        return ResponseEntity.ok(couponIssueReportService.getReportCounts());
    }

    @PostMapping("/api/admin/coupon-issue-reports/coupons/{couponId}/approve")
    public ResponseEntity<String> approveExpiry(
            @PathVariable Long couponId,
            @RequestBody CouponExpiryApproveRequest request) {
        couponIssueReportService.approveExpiry(couponId, request.getExpiredAt());
        return ResponseEntity.ok("쿠폰이 만료 처리되었습니다.");
    }

    @PostMapping("/api/admin/coupon-issue-reports/coupons/{couponId}/reject")
    public ResponseEntity<String> rejectExpiry(@PathVariable Long couponId) {
        couponIssueReportService.rejectExpiry(couponId);
        return ResponseEntity.ok("사용 가능한 쿠폰으로 처리되었습니다.");
    }

    @DeleteMapping("/api/admin/coupon-issue-reports/{id}")
    public ResponseEntity<String> deleteReport(@PathVariable Long id) {
        couponIssueReportService.deleteReport(id);
        return ResponseEntity.ok("신고가 삭제되었습니다.");
    }
}
