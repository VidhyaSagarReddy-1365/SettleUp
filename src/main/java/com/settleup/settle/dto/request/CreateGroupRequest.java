package com.settleup.settle.dto.request;

import com.settleup.settle.enums.GroupCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Request payload for creating a new shared expense group.
 *
 * @param name        display name of the group
 * @param description optional group description
 * @param category    group category (TRIP, HOME, COUPLE, WORK, EVENT, OTHER)
 */
public record CreateGroupRequest(

        @NotBlank(message = "Group name is required")
        @Size(max = 100, message = "Group name cannot exceed 100 characters")
        String name,

        @Size(max = 500, message = "Group description cannot exceed 500 characters")
        String description,

        @NotNull(message = "Group category is required")
        GroupCategory category
) {
}
