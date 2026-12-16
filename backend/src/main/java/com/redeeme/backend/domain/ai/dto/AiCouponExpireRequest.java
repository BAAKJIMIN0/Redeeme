package com.redeeme.backend.domain.ai.dto;

import java.time.LocalDate;

import lombok.Getter;
import lombok.Setter;

// AI 만료 반영 요청. expiredAt은 확인된 종료일(모르면 생략 → 어제 날짜로 처리)
@Getter
@Setter
public class AiCouponExpireRequest {
    private LocalDate expiredAt;
    private String evidence;
    private String sourceUrl;
}
