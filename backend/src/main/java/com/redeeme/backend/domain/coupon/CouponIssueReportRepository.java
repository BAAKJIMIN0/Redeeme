package com.redeeme.backend.domain.coupon;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface CouponIssueReportRepository extends JpaRepository<CouponIssueReport, Long> {
    List<CouponIssueReport> findByStatusOrderByCreatedAtDesc(IssueReportStatus status);
    List<CouponIssueReport> findByCouponIdAndStatusOrderByCreatedAtDesc(Long couponId, IssueReportStatus status);
    boolean existsByCouponIdAndStatusAndProposedExpiredAtIsNotNull(Long couponId, IssueReportStatus status);
    Optional<CouponIssueReport> findFirstByCouponIdAndStatusAndProposedExpiredAtIsNotNullOrderByProcessedAtDesc(
            Long couponId, IssueReportStatus status);
    void deleteByCouponId(Long couponId);

    @Query("SELECT r.coupon.id AS couponId, COUNT(r) AS count FROM CouponIssueReport r WHERE r.status = com.redeeme.backend.domain.coupon.IssueReportStatus.PENDING GROUP BY r.coupon.id")
    List<CouponIssueReportCount> countGroupedByCoupon();

    @Query("SELECT DISTINCT r.coupon.id FROM CouponIssueReport r WHERE r.status = com.redeeme.backend.domain.coupon.IssueReportStatus.PENDING AND r.proposedExpiredAt IS NOT NULL")
    List<Long> findCouponIdsWithPendingProposal();

    interface CouponIssueReportCount {
        Long getCouponId();
        Long getCount();
    }
}
