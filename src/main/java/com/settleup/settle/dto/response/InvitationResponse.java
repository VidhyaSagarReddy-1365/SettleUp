package com.settleup.settle.dto.response;

import com.settleup.settle.enums.InvitationStatus;

import java.time.LocalDateTime;

/**
 * Detailed view of a group invitation returned to group admins and recipients.
 *
 * @param invitationId     unique invitation identifier
 * @param groupId          target group identifier
 * @param groupName        target group display name
 * @param invitedById      user ID of the inviting admin
 * @param invitedByName    display name of the inviting admin
 * @param invitedUserId    user ID of the invitee
 * @param invitedUserName  display name of the invitee
 * @param invitedUserEmail normalized email of the invitee
 * @param status           current invitation lifecycle state
 * @param createdAt        timestamp when the invitation was sent
 * @param respondedAt      timestamp when accepted, rejected, or cancelled (null if pending)
 */
public record InvitationResponse(
        Long invitationId,
        Long groupId,
        String groupName,
        Long invitedById,
        String invitedByName,
        Long invitedUserId,
        String invitedUserName,
        String invitedUserEmail,
        InvitationStatus status,
        LocalDateTime createdAt,
        LocalDateTime respondedAt
) {
}
