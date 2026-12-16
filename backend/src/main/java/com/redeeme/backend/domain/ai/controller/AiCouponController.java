package com.redeeme.backend.domain.ai.controller;

import org.springframework.http.ResponseEntity;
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

    @PostMapping("/api/ai/coupons/{id}/expire")
    public ResponseEntity<AiResultResponse> expireCoupon(
            @PathVariable Long id,
            @RequestBody AiCouponExpireRequest request) {
        return ResponseEntity.ok(aiCouponService.expireCoupon(id, request));
    }
}
