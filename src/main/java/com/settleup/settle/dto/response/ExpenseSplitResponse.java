package com.settleup.settle.dto.response;

import java.math.BigDecimal;

/**
 * Individual participant's calculated monetary share in an expense response.
 *
 * @param userId      participant's user ID
 * @param name        participant's display name
 * @param email       participant's normalized email
 * @param shareAmount calculated monetary share (2-decimal precision)
 * @param percentage  percentage share when split type is PERCENTAGE, otherwise null
 */
public record ExpenseSplitResponse(
        Long userId,
        String name,
        String email,
        BigDecimal shareAmount,
        BigDecimal percentage
) {
}
