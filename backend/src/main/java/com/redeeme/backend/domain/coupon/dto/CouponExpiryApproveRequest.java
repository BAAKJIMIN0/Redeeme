package com.redeeme.backend.domain.coupon.dto;

import java.time.LocalDate;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CouponExpiryApproveRequest {
    private LocalDate expiredAt;
}
