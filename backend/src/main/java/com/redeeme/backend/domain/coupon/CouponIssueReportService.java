package com.redeeme.backend.domain.coupon;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import com.redeeme.backend.domain.common.ReportSource;
import com.redeeme.backend.domain.coupon.dto.CouponIssueReportRequest;
import com.redeeme.backend.domain.coupon.dto.CouponIssueReportResponse;
import com.redeeme.backend.domain.user.User;
import com.redeeme.backend.domain.user.UserRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CouponIssueReportService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    // 만료 승인·반려로 함께 처리되는 사유(CouponIssueReportModal의 REASONS와 같은 문구).
    // 보상 오류·기타 신고는 만료와 무관하므로 남겨두고 관리자가 따로 처리한다
    private static final Set<String> EXPIRY_REASONS = Set.of("쿠폰이 만료됐어요", "코드가 작동하지 않아요");

    private final CouponIssueReportRepository couponIssueReportRepository;
    private final CouponRepository couponRepository;
    private final UserRepository userRepository;

    @Transactional
    public void createReport(Long reporterId, CouponIssueReportRequest dto) {
        // 비로그인 제보 허용: reporterId가 없으면 reporter 없이 저장
        User reporter = reporterId == null ? null : userRepository.findById(reporterId)
                .orElseThrow(() -> new IllegalArgumentException("존재하지 않는 유저입니다: " + reporterId));
        Coupon coupon = couponRepository.findById(dto.getCouponId())
                .orElseThrow(() -> new IllegalArgumentException("존재하지 않는 쿠폰입니다: " + dto.getCouponId()));

        CouponIssueReport report = new CouponIssueReport();
        report.setReporter(reporter);
        // 공개 API라 누구나 호출할 수 있으므로 항상 USER. AI 만료 제안은 AiCouponService에서만 만든다
        report.setSource(ReportSource.USER);
        report.setCoupon(coupon);
        report.setReason(dto.getReason());
        report.setDetail(dto.getDetail());

        couponIssueReportRepository.save(report);
    }

    @Transactional(readOnly = true)
    public List<CouponIssueReportResponse> getPendingReports(Long couponId) {
        List<CouponIssueReport> reports = couponId != null
                ? couponIssueReportRepository.findByCouponIdAndStatusOrderByCreatedAtDesc(couponId, IssueReportStatus.PENDING)
                : couponIssueReportRepository.findByStatusOrderByCreatedAtDesc(IssueReportStatus.PENDING);
        return reports.stream()
                .map(CouponIssueReportResponse::new)
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<Long, Long> getReportCounts() {
        Map<Long, Long> counts = new HashMap<>();
        for (CouponIssueReportRepository.CouponIssueReportCount row : couponIssueReportRepository.countGroupedByCoupon()) {
            counts.put(row.getCouponId(), row.getCount());
        }
        return counts;
    }

    // 만료 승인: 이 시점에 쿠폰 만료일이 바뀐다
    @Transactional
    public void approveExpiry(Long couponId, LocalDate expiredAt) {
        if (expiredAt == null || !expiredAt.isBefore(LocalDate.now(KST))) {
            throw new IllegalArgumentException("만료일은 어제 이전 날짜여야 합니다.");
        }
        Coupon coupon = couponRepository.findById(couponId)
                .orElseThrow(() -> new IllegalArgumentException("존재하지 않는 쿠폰입니다: " + couponId));
        processPending(couponId, IssueReportStatus.APPROVED);
        coupon.setExpiredAt(expiredAt);
    }

    // 아직 사용 가능: 쿠폰은 그대로 두고 신고만 처리한다
    @Transactional
    public void rejectExpiry(Long couponId) {
        processPending(couponId, IssueReportStatus.REJECTED);
    }

    private void processPending(Long couponId, IssueReportStatus status) {
        List<CouponIssueReport> reports = couponIssueReportRepository
                .findByCouponIdAndStatusOrderByCreatedAtDesc(couponId, IssueReportStatus.PENDING)
                .stream()
                .filter(report -> EXPIRY_REASONS.contains(report.getReason()))
                .toList();
        if (reports.isEmpty()) {
            throw new IllegalArgumentException("처리할 만료 신고가 없습니다: " + couponId);
        }
        LocalDateTime now = LocalDateTime.now();
        for (CouponIssueReport report : reports) {
            report.setStatus(status);
            report.setProcessedAt(now);
        }
    }

    @Transactional
    public void deleteReport(Long id) {
        if (!couponIssueReportRepository.existsById(id)) {
            throw new IllegalArgumentException("존재하지 않는 신고입니다: " + id);
        }
        couponIssueReportRepository.deleteById(id);
    }
}
