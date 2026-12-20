package com.settleup.settle.dto.response;

import com.settleup.settle.enums.GroupCategory;
import com.settleup.settle.enums.GroupRole;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Detailed view of an expense group including its active member roster.
 *
 * @param groupId     unique group identifier
 * @param name        group display name
 * @param description optional group description
 * @param category    group category
 * @param createdById user ID of the group creator
 * @param createdByName display name of the group creator
 * @param createdAt   timestamp when the group was created
 * @param archived    whether the group has been archived
 * @param myRole      authenticated user's role in the group
 * @param memberCount number of active members
 * @param members     active group members
 */
public record GroupResponse(
        Long groupId,
        String name,
        String description,
        GroupCategory category,
        Long createdById,
        String createdByName,
        LocalDateTime createdAt,
        boolean archived,
        GroupRole myRole,
        int memberCount,
        List<GroupMemberResponse> members
) {
}
