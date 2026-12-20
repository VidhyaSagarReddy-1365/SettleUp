package com.settleup.settle.dto.response;

import com.settleup.settle.enums.GroupCategory;
import com.settleup.settle.enums.GroupRole;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Summary card representation of an active group returned by {@code GET /api/v1/groups}.
 *
 * @param groupId                unique group identifier
 * @param name                   group display name
 * @param description            optional group description
 * @param category               group category
 * @param myRole                 authenticated user's role in this group
 * @param memberCount            number of active members in the group
 * @param expenseCount           number of active expenses in the group
 * @param totalExpense           sum of active expense amounts in the group
 * @param pendingInvitationCount number of pending invitations in the group
 * @param netBalance             authenticated user's live net balance in the group
 * @param createdAt              group creation timestamp
 */
public record GroupSummaryResponse(
        Long groupId,
        String name,
        String description,
        GroupCategory category,
        GroupRole myRole,
        long memberCount,
        long expenseCount,
        BigDecimal totalExpense,
        long pendingInvitationCount,
        BigDecimal netBalance,
        LocalDateTime createdAt
) {
}
