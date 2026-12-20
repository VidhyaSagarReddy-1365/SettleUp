package com.settleup.settle.service;

import com.settleup.settle.dto.request.CreateInvitationRequest;
import com.settleup.settle.dto.request.RespondInvitationRequest;
import com.settleup.settle.dto.response.InvitationResponse;
import com.settleup.settle.entity.ExpenseGroup;
import com.settleup.settle.entity.GroupInvitation;
import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.entity.User;
import com.settleup.settle.enums.GroupRole;
import com.settleup.settle.enums.InvitationAction;
import com.settleup.settle.enums.InvitationStatus;
import com.settleup.settle.enums.NotificationType;
import com.settleup.settle.exception.BadRequestException;
import com.settleup.settle.exception.ConflictException;
import com.settleup.settle.exception.ForbiddenException;
import com.settleup.settle.exception.ResourceNotFoundException;
import com.settleup.settle.repository.GroupMemberRepository;
import com.settleup.settle.repository.InvitationRepository;
import com.settleup.settle.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Manages sending, listing, cancelling, accepting, and rejecting {@link GroupInvitation}s,
 * including membership activation and notification dispatch within atomic transactions.
 */
@Service
@RequiredArgsConstructor
public class InvitationService {

    private final InvitationRepository invitationRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final UserRepository userRepository;
    private final GroupService groupService;
    private final NotificationService notificationService;
    private final UserService userService;

    /**
     * Sends a group invitation from an active group ADMIN to a registered user by email.
     *
     * @param groupId target group identifier
     * @param request invitation request containing invitee email
     * @return persisted invitation details
     */
    @Transactional
    public InvitationResponse sendInvitation(Long groupId, CreateInvitationRequest request) {
        User inviter = userService.getCurrentUser();
        ExpenseGroup group = groupService.getActiveGroupOrThrow(groupId);
        groupService.requireAdmin(groupId, inviter.getId());

        String normalizedEmail = AuthService.normalizeEmail(request.email());
        User invitee = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ResourceNotFoundException("No registered user found with email: " + normalizedEmail));

        if (invitee.getId().equals(inviter.getId())) {
            throw new BadRequestException("You cannot invite yourself to the group");
        }
        if (groupMemberRepository.existsByGroupIdAndUserIdAndActiveTrue(groupId, invitee.getId())) {
            throw new ConflictException("User is already an active member of this group");
        }
        if (invitationRepository.existsByGroupIdAndInvitedUserIdAndStatus(groupId, invitee.getId(), InvitationStatus.PENDING)) {
            throw new ConflictException("A pending invitation already exists for this user");
        }

        GroupInvitation invitation = GroupInvitation.builder()
                .group(group)
                .invitedBy(inviter)
                .invitedUser(invitee)
                .status(InvitationStatus.PENDING)
                .build();

        GroupInvitation saved = invitationRepository.save(invitation);

        notificationService.notifyUser(
                invitee,
                NotificationType.GROUP_INVITATION,
                "New group invitation",
                inviter.getName() + " invited you to join \"" + group.getName() + "\".",
                saved.getId()
        );

        return toResponse(saved);
    }

    /**
     * Lists all invitations belonging to a group. Only active group ADMINs can view them.
     *
     * @param groupId target group identifier
     * @return ordered list of group invitations
     */
    @Transactional(readOnly = true)
    public List<InvitationResponse> getGroupInvitations(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        groupService.getGroupOrThrow(groupId);
        groupService.requireAdmin(groupId, currentUserId);

        return invitationRepository.findAllByGroupIdDetailed(groupId)
                .stream()
                .map(InvitationService::toResponse)
                .toList();
    }

    /**
     * Lists all invitations received by the currently authenticated user.
     *
     * @return ordered list of received invitations
     */
    @Transactional(readOnly = true)
    public List<InvitationResponse> getReceivedInvitations() {
        Long currentUserId = userService.getCurrentUserId();
        return invitationRepository.findAllReceivedByUserId(currentUserId)
                .stream()
                .map(InvitationService::toResponse)
                .toList();
    }

    /**
     * Allows the invited user to ACCEPT or REJECT a pending invitation.
     * Acceptance updates the invitation, creates or reactivates the group membership,
     * and notifies the inviting admin inside a single database transaction.
     *
     * @param invitationId target invitation identifier
     * @param request      validated action payload (ACCEPT or REJECT)
     * @return updated invitation details
     */
    @Transactional
    public InvitationResponse respondToInvitation(Long invitationId, RespondInvitationRequest request) {
        User currentUser = userService.getCurrentUser();
        GroupInvitation invitation = invitationRepository.findDetailedById(invitationId)
                .orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));

        if (!invitation.getInvitedUser().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("Only the invited user can respond to this invitation");
        }
        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new ConflictException("Invitation has already been " + invitation.getStatus().name().toLowerCase());
        }

        ExpenseGroup group = groupService.getActiveGroupOrThrow(invitation.getGroup().getId());
        LocalDateTime now = LocalDateTime.now();
        invitation.setRespondedAt(now);

        if (request.action() == InvitationAction.ACCEPT) {
            invitation.setStatus(InvitationStatus.ACCEPTED);

            // Reuse any prior inactive membership row to honor the unique (group_id, user_id) constraint.
            GroupMember membership = groupMemberRepository.findByGroupIdAndUserId(group.getId(), currentUser.getId())
                    .map(existing -> {
                        existing.setActive(true);
                        existing.setRole(GroupRole.MEMBER);
                        existing.setJoinedAt(now);
                        return existing;
                    })
                    .orElseGet(() -> GroupMember.builder()
                            .group(group)
                            .user(currentUser)
                            .role(GroupRole.MEMBER)
                            .joinedAt(now)
                            .active(true)
                            .build());
            groupMemberRepository.save(membership);

            notificationService.notifyUser(
                    invitation.getInvitedBy(),
                    NotificationType.INVITATION_ACCEPTED,
                    "Invitation accepted",
                    currentUser.getName() + " accepted your invitation to join \"" + group.getName() + "\".",
                    group.getId()
            );
        } else {
            invitation.setStatus(InvitationStatus.REJECTED);

            notificationService.notifyUser(
                    invitation.getInvitedBy(),
                    NotificationType.INVITATION_REJECTED,
                    "Invitation declined",
                    currentUser.getName() + " declined your invitation to join \"" + group.getName() + "\".",
                    group.getId()
            );
        }

        GroupInvitation saved = invitationRepository.save(invitation);
        return toResponse(saved);
    }

    /**
     * Allows an active group ADMIN to cancel a still-pending invitation.
     *
     * @param invitationId target invitation identifier
     * @return updated invitation details with CANCELLED status
     */
    @Transactional
    public InvitationResponse cancelInvitation(Long invitationId) {
        Long currentUserId = userService.getCurrentUserId();
        GroupInvitation invitation = invitationRepository.findDetailedById(invitationId)
                .orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));

        ExpenseGroup group = groupService.getActiveGroupOrThrow(invitation.getGroup().getId());
        groupService.requireAdmin(group.getId(), currentUserId);

        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new ConflictException("Only pending invitations can be cancelled");
        }

        invitation.setStatus(InvitationStatus.CANCELLED);
        invitation.setRespondedAt(LocalDateTime.now());

        GroupInvitation saved = invitationRepository.save(invitation);
        return toResponse(saved);
    }

    /**
     * Maps a {@link GroupInvitation} entity to an {@link InvitationResponse} DTO.
     *
     * @param invitation persisted invitation entity
     * @return invitation response DTO
     */
    public static InvitationResponse toResponse(GroupInvitation invitation) {
        return new InvitationResponse(
                invitation.getId(),
                invitation.getGroup().getId(),
                invitation.getGroup().getName(),
                invitation.getInvitedBy().getId(),
                invitation.getInvitedBy().getName(),
                invitation.getInvitedUser().getId(),
                invitation.getInvitedUser().getName(),
                invitation.getInvitedUser().getEmail(),
                invitation.getStatus(),
                invitation.getCreatedAt(),
                invitation.getRespondedAt()
        );
    }
}
