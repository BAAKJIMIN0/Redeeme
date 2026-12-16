package com.redeeme.backend.domain.ai.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import lombok.Getter;
import lombok.Setter;

// AI 자동 등록 요청. 설명(description)은 받지 않는다 — AI 등록 쿠폰은 설명 없이 올라간다.
@Getter
@Setter
public class AiCouponCreateRequest {
    private Long gameId;
    private String server;
    private String code;
    private List<Map<String, Object>> rewards;
    private LocalDate expiredAt;
    private String quickUrl;
}
