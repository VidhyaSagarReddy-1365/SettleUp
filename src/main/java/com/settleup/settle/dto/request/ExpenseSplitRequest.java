package com.settleup.settle.dto.request;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

/**
 * Participant split specification supplied when creating or updating an expense.
 * Depending on {@code splitType}, callers provide:
 * <ul>
 *   <li>{@code EQUAL}: only {@code userId} is required</li>
 *   <li>{@code EXACT}: {@code userId} and {@code shareAmount} are required</li>
 *   <li>{@code PERCENTAGE}: {@code userId} and {@code percentage} are required</li>
 * </ul>
 *
 * @param userId      active group member's user ID
 * @param shareAmount exact monetary share for {@code EXACT} splits
 * @param percentage  percentage share (0.00 - 100.00) for {@code PERCENTAGE} splits
 */
public record ExpenseSplitRequest(

        @NotNull(message = "Participant user ID is required")
        Long userId,

        BigDecimal shareAmount,

        BigDecimal percentage
) {
}
