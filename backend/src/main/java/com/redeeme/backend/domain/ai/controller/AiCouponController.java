package com.redeeme.backend.domain.ai.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.redeeme.backend.domain.ai.AiCouponService;
import com.redeeme.backend.domain.ai.dto.AiCouponCreateRequest;
import com.redeeme.backend.domain.ai.dto.AiCouponExpireRequest;
import com.redeeme.backend.domain.ai.dto.AiResultResponse;

import lombok.RequiredArgsConstructor;

// AI 자동 수집 전용 API. X-AI-Key 인증(AiKeyFilter, ROLE_AI)이 필요하다.
@RestController
@RequiredArgsConstructor
public class AiCouponController {

    private final AiCouponService aiCouponService;

    @PostMapping("/api/ai/coupons")
    public ResponseEntity<AiResultResponse> createCoupon(@RequestBody AiCouponCreateRequest request) {
        return ResponseEntity.ok(aiCouponService.createCoupon(request));
    }

    // 승인 대기 중이라 다시 점검할 필요가 없는 쿠폰 ID
    @GetMapping("/api/ai/coupons/pending-expiry")
    public ResponseEntity<List<Long>> getPendingExpiryCouponIds() {
        return ResponseEntity.ok(aiCouponService.getPendingExpiryCouponIds());
    }

    // 만료 제안. 쿠폰은 관리자가 승인해야 바뀐다
    @PostMapping("/api/ai/coupons/{id}/expire")
    public ResponseEntity<AiResultResponse> proposeExpiry(
            @PathVariable Long id,
            @RequestBody AiCouponExpireRequest request) {
        return ResponseEntity.ok(aiCouponService.proposeExpiry(id, request));
    }
}
