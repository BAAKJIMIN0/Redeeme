package com.redeeme.backend.domain.coupon;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

// 새 신고는 코드값(EXPIRED 등)으로 저장하고, 예전에 문구로 저장된 신고도 그대로 읽는다
@Converter
public class CouponIssueReasonConverter implements AttributeConverter<CouponIssueReason, String> {

    @Override
    public String convertToDatabaseColumn(CouponIssueReason reason) {
        return reason == null ? null : reason.name();
    }

    @Override
    public CouponIssueReason convertToEntityAttribute(String value) {
        return value == null ? null : CouponIssueReason.from(value);
    }
}
