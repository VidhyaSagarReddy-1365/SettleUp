package com.settleup.settle.dto.response;

import java.math.BigDecimal;

/**
 * Represents a single suggested debt settlement transaction produced by
 * {@link com.settleup.settle.service.DebtSimplificationService}.
 *
 * @param fromUserId    debtor user ID who should pay
 * @param fromUserName  debtor display name
 * @param fromUserEmail debtor email address
 * @param toUserId      creditor user ID who should receive payment
 * @param toUserName    creditor display name
 * @param toUserEmail   creditor email address
 * @param amount        suggested payment amount (2-decimal precision)
 */
public record SimplifiedDebtResponse(
        Long fromUserId,
        String fromUserName,
        String fromUserEmail,
        Long toUserId,
        String toUserName,
        String toUserEmail,
        BigDecimal amount
) {
}
