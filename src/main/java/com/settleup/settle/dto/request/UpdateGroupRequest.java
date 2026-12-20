package com.settleup.settle.dto.request;

import com.settleup.settle.enums.GroupCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Request payload for updating an existing group's metadata.
 *
 * @param name        updated group name
 * @param description updated description
 * @param category    updated group category
 */
public record UpdateGroupRequest(

        @NotBlank(message = "Group name is required")
        @Size(max = 100, message = "Group name cannot exceed 100 characters")
        String name,

        @Size(max = 500, message = "Group description cannot exceed 500 characters")
        String description,

        @NotNull(message = "Group category is required")
        GroupCategory category
) {
}
