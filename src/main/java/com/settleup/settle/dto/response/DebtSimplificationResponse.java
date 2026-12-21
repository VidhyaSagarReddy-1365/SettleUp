package com.settleup.settle.dto.response;

import java.util.List;

/**
 * Debt simplification plan for an expense group.
 * Indicates whether the suggested transaction count is guaranteed to be the mathematical minimum
 * (exact backtracking) or produced by the greedy priority-queue fallback for larger groups.
 *
 * @param groupId           target group identifier
 * @param guaranteedOptimal {@code true} if exact backtracking guaranteed minimum transactions
 * @param transactionCount  number of suggested settlement payments
 * @param transactions      ordered list of suggested debtor-to-creditor payments
 */
public record DebtSimplificationResponse(
        Long groupId,
        boolean guaranteedOptimal,
        int transactionCount,
        List<SimplifiedDebtResponse> transactions
) {
}
