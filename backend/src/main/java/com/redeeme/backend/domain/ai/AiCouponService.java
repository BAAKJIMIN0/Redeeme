package com.redeeme.backend.domain.ai;

import java.time.LocalDate;
import java.time.ZoneId;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.redeeme.backend.domain.ai.dto.AiCouponCreateRequest;
import com.redeeme.backend.domain.ai.dto.AiCouponExpireRequest;
import com.redeeme.backend.domain.ai.dto.AiResultResponse;
import com.redeeme.backend.domain.common.ReportSource;
import com.redeeme.backend.domain.coupon.Coupon;
import com.redeeme.backend.domain.coupon.CouponIssueReport;
import com.redeeme.backend.domain.coupon.CouponIssueReportRepository;
import com.redeeme.backend.domain.coupon.CouponRepository;
import com.redeeme.backend.domain.game.Game;
import com.redeeme.backend.domain.game.GameRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AI 자동 수집 결과를 관리자 검토 없이 바로 반영한다.
 * 사용자 제보 흐름(CouponReportService, CouponIssueReportService)과는 분리되어 있다.
 */
@Service
@RequiredArgsConstructor
public class AiCouponService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final String EXPIRE_REASON = "쿠폰이 만료됐어요";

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
    public AiResultResponse expireCoupon(Long couponId, AiCouponExpireRequest dto) {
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

        coupon.setExpiredAt(target);

        // 근거 기록: 관리자가 AI 판정을 되돌릴 때 참고할 수 있도록 문제 신고(source=AI)로 남긴다
        CouponIssueReport log = new CouponIssueReport();
        log.setCoupon(coupon);
        log.setSource(ReportSource.AI);
        log.setReason(EXPIRE_REASON);
        log.setDetail(buildDetail(target, dto));
        couponIssueReportRepository.save(log);

        return new AiResultResponse("EXPIRED", couponId, "만료일을 " + target + "(으)로 반영했습니다.");
    }

    private String buildDetail(LocalDate target, AiCouponExpireRequest dto) {
        String evidence = dto.getEvidence() != null ? dto.getEvidence() : "근거 미기재";
        String source = dto.getSourceUrl() != null ? dto.getSourceUrl() : "미기재";
        return "[AI 자동 반영] 만료일 " + target + " / " + evidence + " / 출처: " + source;
    }
}
