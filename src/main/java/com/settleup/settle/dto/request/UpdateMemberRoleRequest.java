package com.settleup.settle.dto.request;

import com.settleup.settle.enums.GroupRole;
import jakarta.validation.constraints.NotNull;

/**
 * Request payload for updating a group member's role (e.g., transferring or granting ADMIN).
 *
 * @param role target group role (ADMIN or MEMBER)
 */
public record UpdateMemberRoleRequest(
        @NotNull(message = "Role is required")
        GroupRole role
) {
}
