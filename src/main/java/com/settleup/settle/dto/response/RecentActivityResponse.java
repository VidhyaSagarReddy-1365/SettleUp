package com.settleup.settle.dto.response;

import com.settleup.settle.enums.ExpenseCategory;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Unified activity feed entry representing either a recent group expense or settlement.
 *
 * @param activityType {@code EXPENSE} or {@code SETTLEMENT}
 * @param referenceId  expense ID or settlement ID
 * @param groupId      group identifier where the activity occurred
 * @param groupName    display name of the group
 * @param title        short activity title
 * @param description  contextual summary (e.g., payer or settlement parties)
 * @param category     expense category (null for settlements)
 * @param amount       monetary amount
 * @param status       split type (for expenses) or settlement status
 * @param timestamp    creation timestamp used for chronological sorting
 */
public record RecentActivityResponse(
        String activityType,
        Long referenceId,
        Long groupId,
        String groupName,
        String title,
        String description,
        ExpenseCategory category,
        BigDecimal amount,
        String status,
        LocalDateTime timestamp
) {
}
