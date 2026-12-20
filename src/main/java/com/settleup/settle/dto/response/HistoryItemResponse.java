package com.settleup.settle.dto.response;

import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.enums.PaymentMethod;
import com.settleup.settle.enums.SettlementStatus;
import com.settleup.settle.enums.SplitType;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Unified timeline entry returned by {@code GET /api/v1/history} representing either
 * a shared expense or a settlement payment.
 *
 * @param id            expense or settlement identifier
 * @param type          {@code EXPENSE} or {@code SETTLEMENT}
 * @param groupId       parent group ID
 * @param groupName     parent group name
 * @param title         display title
 * @param description   optional notes
 * @param amount        monetary amount
 * @param date          calendar date used for chronological grouping
 * @param category      expense category (null for settlements)
 * @param paidByName    payer display name (for expenses)
 * @param splitType     split strategy (for expenses)
 * @param myShare       authenticated user's share amount (for expenses)
 * @param paymentMethod payment channel (for settlements)
 * @param status        settlement status (for settlements)
 */
public record HistoryItemResponse(
        Long id,
        String type,
        Long groupId,
        String groupName,
        String title,
        String description,
        BigDecimal amount,
        LocalDate date,
        ExpenseCategory category,
        String paidByName,
        SplitType splitType,
        BigDecimal myShare,
        PaymentMethod paymentMethod,
        SettlementStatus status
) {
}
