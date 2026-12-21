package com.settleup.settle.dto.response;

import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.enums.SplitType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Detailed view of a shared expense including payer, creator, and participant split breakdown.
 *
 * @param expenseId     unique expense identifier
 * @param groupId       parent group identifier
 * @param title         expense title
 * @param description   optional expense notes
 * @param amount        total expense amount
 * @param category      expense category
 * @param paidById      user ID of the member who paid
 * @param paidByName    display name of the payer
 * @param createdById   user ID of the creator (permitted to edit/delete)
 * @param createdByName display name of the creator
 * @param splitType     splitting method used (EQUAL, EXACT, PERCENTAGE)
 * @param expenseDate   date of the expense
 * @param createdAt     creation timestamp
 * @param updatedAt     last modification timestamp
 * @param splits        calculated per-participant shares
 */
public record ExpenseResponse(
        Long expenseId,
        Long groupId,
        String title,
        String description,
        BigDecimal amount,
        ExpenseCategory category,
        Long paidById,
        String paidByName,
        Long createdById,
        String createdByName,
        SplitType splitType,
        LocalDate expenseDate,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<ExpenseSplitResponse> splits
) {
}
