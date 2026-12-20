package com.settleup.settle.dto.response;

import com.settleup.settle.enums.GroupRole;

import java.time.LocalDateTime;

/**
 * Public representation of an active member inside an expense group.
 *
 * @param userId   member's user ID
 * @param name     member's display name
 * @param email    member's normalized email
 * @param role     member's role in the group (ADMIN or MEMBER)
 * @param joinedAt timestamp when the member joined
 */
public record GroupMemberResponse(
        Long userId,
        String name,
        String email,
        GroupRole role,
        LocalDateTime joinedAt
) {
}
