package com.settleup.settle.dto.response;

import java.math.BigDecimal;

/**
 * Per-member financial balance breakdown within an expense group.
 * Calculated dynamically using:
 * {@code netBalance = totalPaid - totalShare + settlementsSent - settlementsReceived}.
 *
 * @param userId              member's user ID
 * @param name                member's display name
 * @param email               member's email address
 * @param totalPaid           sum of active group expenses paid by this member
 * @param totalShare          sum of active expense splits assigned to this member
 * @param settlementsSent     sum of confirmed settlements paid out by this member
 * @param settlementsReceived sum of confirmed settlements received by this member
 * @param netBalance          net group balance (positive = owed money, negative = owes money)
 */
public record MemberBalanceResponse(
        Long userId,
        String name,
        String email,
        BigDecimal totalPaid,
        BigDecimal totalShare,
        BigDecimal settlementsSent,
        BigDecimal settlementsReceived,
        BigDecimal netBalance
) {
}
