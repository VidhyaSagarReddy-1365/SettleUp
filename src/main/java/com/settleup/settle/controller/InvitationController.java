package com.settleup.settle.controller;

import com.settleup.settle.dto.request.CreateInvitationRequest;
import com.settleup.settle.dto.request.RespondInvitationRequest;
import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.InvitationResponse;
import com.settleup.settle.service.InvitationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Protected REST endpoints for sending, listing, responding to, and cancelling
 * group invitations under {@code /api/v1}.
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class InvitationController {

    /** Service handling invitation validation, acceptance/rejection, and notifications. */
    private final InvitationService invitationService;

    /**
     * Sends a group invitation to a registered user by email (group admin only).
     *
     * @param groupId target group identifier
     * @param request validated invitation payload
     * @return HTTP 201 Created with the created invitation
     */
    @PostMapping("/groups/{groupId}/invitations")
    public ResponseEntity<ApiResponse<InvitationResponse>> sendInvitation(
            @PathVariable Long groupId,
            @Valid @RequestBody CreateInvitationRequest request
    ) {
        InvitationResponse invitation = invitationService.sendInvitation(groupId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Invitation sent successfully", invitation));
    }

    /**
     * Lists all invitations sent for a specific group (group admin only).
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK with list of group invitations
     */
    @GetMapping("/groups/{groupId}/invitations")
    public ResponseEntity<ApiResponse<List<InvitationResponse>>> getGroupInvitations(@PathVariable Long groupId) {
        List<InvitationResponse> invitations = invitationService.getGroupInvitations(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Group invitations fetched successfully", invitations));
    }

    /**
     * Lists all invitations received by the currently authenticated user.
     *
     * @return HTTP 200 OK with list of received invitations
     */
    @GetMapping("/invitations/received")
    public ResponseEntity<ApiResponse<List<InvitationResponse>>> getReceivedInvitations() {
        List<InvitationResponse> invitations = invitationService.getReceivedInvitations();
        return ResponseEntity.ok(ApiResponse.ok("Received invitations fetched successfully", invitations));
    }

    /**
     * Accepts or rejects a pending invitation belonging to the authenticated user.
     *
     * @param invitationId target invitation identifier
     * @param request      validated response action (ACCEPT or REJECT)
     * @return HTTP 200 OK with updated invitation details
     */
    @PatchMapping("/invitations/{invitationId}/respond")
    public ResponseEntity<ApiResponse<InvitationResponse>> respondToInvitation(
            @PathVariable Long invitationId,
            @Valid @RequestBody RespondInvitationRequest request
    ) {
        InvitationResponse updated = invitationService.respondToInvitation(invitationId, request);
        return ResponseEntity.ok(ApiResponse.ok("Invitation response recorded successfully", updated));
    }

    /**
     * Cancels a pending group invitation (group admin only).
     *
     * @param invitationId target invitation identifier
     * @return HTTP 200 OK with cancelled invitation details
     */
    @PatchMapping("/invitations/{invitationId}/cancel")
    public ResponseEntity<ApiResponse<InvitationResponse>> cancelInvitation(@PathVariable Long invitationId) {
        InvitationResponse cancelled = invitationService.cancelInvitation(invitationId);
        return ResponseEntity.ok(ApiResponse.ok("Invitation cancelled successfully", cancelled));
    }
}
