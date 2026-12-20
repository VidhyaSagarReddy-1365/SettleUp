package com.settleup.settle.dto.response;

import com.settleup.settle.enums.ExpenseCategory;

import java.math.BigDecimal;

/**
 * Aggregated personal expense share for a single {@link ExpenseCategory} used in dashboard charts.
 *
 * @param category     expense category
 * @param totalAmount  sum of the user's personal shares in this category
 * @param expenseCount number of active expenses in this category involving the user
 */
public record CategoryBreakdownResponse(
        ExpenseCategory category,
        BigDecimal totalAmount,
        long expenseCount
) {
}
