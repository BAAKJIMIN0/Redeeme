package com.redeeme.backend.domain.ai;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.redeeme.backend.domain.ai.dto.AiCouponCreateRequest;
import com.redeeme.backend.domain.ai.dto.AiCouponExpireRequest;
import com.redeeme.backend.domain.ai.dto.AiResultResponse;
import com.redeeme.backend.domain.common.ReportSource;
import com.redeeme.backend.domain.coupon.Coupon;
import com.redeeme.backend.domain.coupon.CouponIssueReason;
import com.redeeme.backend.domain.coupon.CouponIssueReport;
import com.redeeme.backend.domain.coupon.CouponIssueReportRepository;
import com.redeeme.backend.domain.coupon.CouponRepository;
import com.redeeme.backend.domain.coupon.IssueReportStatus;
import com.redeeme.backend.domain.game.Game;
import com.redeeme.backend.domain.game.GameRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AI 자동 수집 결과를 처리한다. 새 쿠폰은 바로 등록하고, 만료는 관리자 승인 대기함에 제안만 넣는다.
 * 사용자 제보 흐름(CouponReportService, CouponIssueReportService)과는 분리되어 있다.
 */
@Service
@RequiredArgsConstructor
public class AiCouponService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final int REJECT_COOLDOWN_DAYS = 14;

    private final CouponRepository couponRepository;
    private final CouponIssueReportRepository couponIssueReportRepository;
    private final GameRepository gameRepository;
    private final ObjectMapper objectMapper;

    @Transactional
    public AiResultResponse createCoupon(AiCouponCreateRequest dto) {
        if (dto.getCode() == null || dto.getCode().isBlank()) {
            throw new IllegalArgumentException("쿠폰 코드가 비어 있습니다.");
        }
        if (dto.getGameId() == null) {
            throw new IllegalArgumentException("게임 ID가 비어 있습니다.");
        }
        Game game = gameRepository.findById(dto.getGameId())
                .orElseThrow(() -> new IllegalArgumentException("존재하지 않는 게임 ID입니다: " + dto.getGameId()));
        String code = dto.getCode().trim();

        if (couponRepository.existsByGameIdAndCodeIgnoreCase(game.getId(), code)) {
            return new AiResultResponse("SKIPPED", null, "이미 등록된 쿠폰입니다.");
        }
        if (dto.getExpiredAt() != null && dto.getExpiredAt().isBefore(LocalDate.now(KST))) {
            return new AiResultResponse("SKIPPED", null, "이미 만료된 쿠폰입니다.");
        }

        Coupon coupon = new Coupon();
        coupon.setGame(game);
        coupon.setCode(code);
        coupon.setDescription(null);
        coupon.setServer(dto.getServer());
        coupon.setRewards(objectMapper.valueToTree(dto.getRewards()));
        coupon.setExpiredAt(dto.getExpiredAt());
        coupon.setQuickUrl(dto.getQuickUrl());
        coupon.setActive(true);
        couponRepository.save(coupon);

        return new AiResultResponse("CREATED", coupon.getId(), "쿠폰이 등록되었습니다.");
    }

    @Transactional
    public AiResultResponse proposeExpiry(Long couponId, AiCouponExpireRequest dto) {
        Coupon coupon = couponRepository.findById(couponId)
                .orElseThrow(() -> new IllegalArgumentException("존재하지 않는 쿠폰입니다: " + couponId));

        // 화면은 expiredAt이 지났는지로 만료를 판단하므로, 바로 만료로 보이도록 어제 이전 날짜를 넣는다
        LocalDate yesterday = LocalDate.now(KST).minusDays(1);
        LocalDate target = dto.getExpiredAt() != null && !dto.getExpiredAt().isAfter(yesterday)
                ? dto.getExpiredAt()
                : yesterday;

        if (coupon.getExpiredAt() != null && !coupon.getExpiredAt().isAfter(target)) {
            return new AiResultResponse("SKIPPED", couponId, "이미 만료 처리된 쿠폰입니다.");
        }

        if (couponIssueReportRepository.existsByCouponIdAndStatusAndProposedExpiredAtIsNotNull(
                couponId, IssueReportStatus.PENDING)) {
            return new AiResultResponse("SKIPPED", couponId, "이미 승인 대기 중인 쿠폰입니다.");
        }
        if (isRecentlyRejected(couponId, dto.getExpiredAt())) {
            return new AiResultResponse("SKIPPED", couponId, "관리자가 최근에 사용 가능으로 확인한 쿠폰입니다.");
        }

        // 쿠폰은 바꾸지 않는다. 관리자가 승인해야 만료일이 반영된다(CouponIssueReportService.approveExpiry)
        CouponIssueReport proposal = new CouponIssueReport();
        proposal.setCoupon(coupon);
        proposal.setSource(ReportSource.AI);
        proposal.setReason(CouponIssueReason.EXPIRED);
        proposal.setDetail(dto.getEvidence() != null ? dto.getEvidence() : "근거 미기재");
        proposal.setProposedExpiredAt(target);
        proposal.setSourceUrl(dto.getSourceUrl());
        couponIssueReportRepository.save(proposal);

        return new AiResultResponse("PENDING", couponId, "만료일 " + target + " 제안을 승인 대기함에 넣었습니다.");
    }

    @Transactional(readOnly = true)
    public List<Long> getPendingExpiryCouponIds() {
        return couponIssueReportRepository.findCouponIdsWithPendingProposal();
    }

    // 관리자가 반려한 쿠폰을 매일 다시 제안하지 않는다. 단, 반려한 날 이후의 종료일이 확인되면 새 근거로 본다
    private boolean isRecentlyRejected(Long couponId, LocalDate confirmedExpiredAt) {
        return couponIssueReportRepository
                .findFirstByCouponIdAndStatusAndProposedExpiredAtIsNotNullOrderByProcessedAtDesc(
                        couponId, IssueReportStatus.REJECTED)
                .map(CouponIssueReport::getProcessedAt)
                .filter(rejectedAt -> rejectedAt.isAfter(LocalDateTime.now().minusDays(REJECT_COOLDOWN_DAYS)))
                .filter(rejectedAt -> confirmedExpiredAt == null
                        || confirmedExpiredAt.isBefore(rejectedAt.toLocalDate()))
                .isPresent();
    }
}
