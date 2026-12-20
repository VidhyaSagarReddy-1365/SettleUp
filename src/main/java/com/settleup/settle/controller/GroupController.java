package com.settleup.settle.controller;

import com.settleup.settle.dto.request.CreateGroupRequest;
import com.settleup.settle.dto.request.UpdateGroupRequest;
import com.settleup.settle.dto.request.UpdateMemberRoleRequest;
import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.GroupMemberResponse;
import com.settleup.settle.dto.response.GroupResponse;
import com.settleup.settle.dto.response.GroupSummaryResponse;
import com.settleup.settle.service.GroupService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Protected REST endpoints for creating, viewing, updating, leaving, and archiving
 * expense groups as well as managing active group memberships under {@code /api/v1/groups}.
 */
@RestController
@RequestMapping("/api/v1/groups")
@RequiredArgsConstructor
public class GroupController {

    /** Service handling group lifecycle, membership validation, and role administration. */
    private final GroupService groupService;

    /**
     * Creates a new expense group and assigns the authenticated creator as ADMIN.
     *
     * @param request validated group creation payload
     * @return HTTP 201 Created with full group details
     */
    @PostMapping
    public ResponseEntity<ApiResponse<GroupResponse>> createGroup(@Valid @RequestBody CreateGroupRequest request) {
        GroupResponse created = groupService.createGroup(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Group created successfully", created));
    }

    /**
     * Lists all non-archived groups where the authenticated user holds an active membership.
     *
     * @return HTTP 200 OK with group summary cards and live net balances
     */
    @GetMapping
    public ResponseEntity<ApiResponse<List<GroupSummaryResponse>>> getMyGroups() {
        List<GroupSummaryResponse> groups = groupService.getMyGroups();
        return ResponseEntity.ok(ApiResponse.ok("Groups fetched successfully", groups));
    }

    /**
     * Retrieves detailed metadata and active member list for a specific group.
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK with full group details
     */
    @GetMapping("/{groupId}")
    public ResponseEntity<ApiResponse<GroupResponse>> getGroupDetails(@PathVariable Long groupId) {
        GroupResponse group = groupService.getGroupDetails(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Group details fetched successfully", group));
    }

    /**
     * Updates a group's name, description, and category (admin only).
     *
     * @param groupId target group identifier
     * @param request validated group update payload
     * @return HTTP 200 OK with updated group details
     */
    @PutMapping("/{groupId}")
    public ResponseEntity<ApiResponse<GroupResponse>> updateGroup(
            @PathVariable Long groupId,
            @Valid @RequestBody UpdateGroupRequest request
    ) {
        GroupResponse updated = groupService.updateGroup(groupId, request);
        return ResponseEntity.ok(ApiResponse.ok("Group updated successfully", updated));
    }

    /**
     * Lists all active members belonging to the specified group.
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK with ordered list of active members
     */
    @GetMapping("/{groupId}/members")
    public ResponseEntity<ApiResponse<List<GroupMemberResponse>>> getGroupMembers(@PathVariable Long groupId) {
        List<GroupMemberResponse> members = groupService.getGroupMembers(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Group members fetched successfully", members));
    }

    /**
     * Promotes or demotes an active group member's role (admin only).
     *
     * @param groupId target group identifier
     * @param userId  target member's user ID
     * @param request validated role update payload
     * @return HTTP 200 OK with updated member details
     */
    @PatchMapping("/{groupId}/members/{userId}/role")
    public ResponseEntity<ApiResponse<GroupMemberResponse>> updateMemberRole(
            @PathVariable Long groupId,
            @PathVariable Long userId,
            @Valid @RequestBody UpdateMemberRoleRequest request
    ) {
        GroupMemberResponse updated = groupService.updateMemberRole(groupId, userId, request);
        return ResponseEntity.ok(ApiResponse.ok("Member role updated successfully", updated));
    }

    /**
     * Soft-removes an active member from a group when their balance is settled (admin only).
     *
     * @param groupId target group identifier
     * @param userId  user ID of the member to remove
     * @return HTTP 200 OK confirmation
     */
    @DeleteMapping("/{groupId}/members/{userId}")
    public ResponseEntity<ApiResponse<Void>> removeMember(
            @PathVariable Long groupId,
            @PathVariable Long userId
    ) {
        groupService.removeMember(groupId, userId);
        return ResponseEntity.ok(ApiResponse.ok("Member removed from group successfully"));
    }

    /**
     * Allows the currently authenticated user to leave a group once settled.
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK confirmation
     */
    @PostMapping("/{groupId}/leave")
    public ResponseEntity<ApiResponse<Void>> leaveGroup(@PathVariable Long groupId) {
        groupService.leaveGroup(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Left group successfully"));
    }

    /**
     * Soft-archives an eligible group once all member balances and pending settlements are cleared (admin only).
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK confirmation
     */
    @DeleteMapping("/{groupId}")
    public ResponseEntity<ApiResponse<Void>> archiveGroup(@PathVariable Long groupId) {
        groupService.archiveGroup(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Group archived successfully"));
    }
}
