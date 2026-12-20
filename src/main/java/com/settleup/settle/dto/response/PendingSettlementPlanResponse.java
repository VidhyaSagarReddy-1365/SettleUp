package com.settleup.settle.dto.response;

import java.math.BigDecimal;

/**
 * Represents an open simplified debt payment owed by the authenticated user in a group,
 * accounting for any pending payments already awaiting receiver confirmation.
 *
 * @param groupId               group identifier
 * @param groupName             group display name
 * @param toUserId              creditor user ID
 * @param toUserName            creditor display name
 * @param amountDue             total simplified debt owed to this creditor
 * @param pendingRecordedAmount sum of PENDING settlements already submitted to this creditor
 * @param remainingAmount       remaining unsettled amount that can still be submitted
 */
public record PendingSettlementPlanResponse(
        Long groupId,
        String groupName,
        Long toUserId,
        String toUserName,
        BigDecimal amountDue,
        BigDecimal pendingRecordedAmount,
        BigDecimal remainingAmount
) {
}
