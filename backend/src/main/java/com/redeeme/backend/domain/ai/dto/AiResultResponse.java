package com.redeeme.backend.domain.ai.dto;

import lombok.Getter;

// status: CREATED(새로 등록) | PENDING(만료 제안을 승인 대기함에 넣음) | SKIPPED(중복·이미 만료 등으로 건너뜀)
@Getter
public class AiResultResponse {
    private final String status;
    private final Long couponId;
    private final String message;

    public AiResultResponse(String status, Long couponId, String message) {
        this.status = status;
        this.couponId = couponId;
        this.message = message;
    }
}
