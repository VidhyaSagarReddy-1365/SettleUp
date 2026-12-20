package com.settleup.settle.service;

import com.settleup.settle.dto.request.CreateGroupRequest;
import com.settleup.settle.dto.request.UpdateGroupRequest;
import com.settleup.settle.dto.request.UpdateMemberRoleRequest;
import com.settleup.settle.dto.response.GroupMemberResponse;
import com.settleup.settle.dto.response.GroupResponse;
import com.settleup.settle.dto.response.GroupSummaryResponse;
import com.settleup.settle.dto.response.MemberBalanceResponse;
import com.settleup.settle.entity.ExpenseGroup;
import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.entity.User;
import com.settleup.settle.enums.GroupRole;
import com.settleup.settle.enums.InvitationStatus;
import com.settleup.settle.enums.NotificationType;
import com.settleup.settle.enums.SettlementStatus;
import com.settleup.settle.exception.BadRequestException;
import com.settleup.settle.exception.ForbiddenException;
import com.settleup.settle.exception.ResourceNotFoundException;
import com.settleup.settle.repository.ExpenseRepository;
import com.settleup.settle.repository.GroupMemberRepository;
import com.settleup.settle.repository.GroupRepository;
import com.settleup.settle.repository.InvitationRepository;
import com.settleup.settle.repository.SettlementRepository;
import com.settleup.settle.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Manages expense group creation, membership verification, role administration,
 * member removal, leaving groups, and soft archival.
 */
@Service
@RequiredArgsConstructor
public class GroupService {

    private final GroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final ExpenseRepository expenseRepository;
    private final InvitationRepository invitationRepository;
    private final SettlementRepository settlementRepository;
    private final BalanceService balanceService;
    private final NotificationService notificationService;
    private final UserService userService;

    /**
     * Creates a new expense group and registers the creator as an active ADMIN
     * inside a single database transaction.
     *
     * @param request validated group creation payload
     * @return full group details including the creator membership
     */
    @Transactional
    public GroupResponse createGroup(CreateGroupRequest request) {
        User creator = userService.getCurrentUser();

        ExpenseGroup group = ExpenseGroup.builder()
                .name(request.name().trim())
                .description(trimOrNull(request.description()))
                .category(request.category())
                .createdBy(creator)
                .archived(false)
                .build();

        ExpenseGroup savedGroup = groupRepository.save(group);

        GroupMember adminMembership = GroupMember.builder()
                .group(savedGroup)
                .user(creator)
                .role(GroupRole.ADMIN)
                .joinedAt(LocalDateTime.now())
                .active(true)
                .build();
        groupMemberRepository.save(adminMembership);

        return buildGroupResponse(savedGroup, GroupRole.ADMIN);
    }

    /**
     * Lists all active (non-archived) groups where the logged-in user is an active member.
     *
     * @return list of group summary cards including member count and live net balance
     */
    @Transactional(readOnly = true)
    public List<GroupSummaryResponse> getMyGroups() {
        Long currentUserId = userService.getCurrentUserId();
        List<GroupMember> memberships = groupMemberRepository.findActiveMembershipsForUser(currentUserId);

        return memberships.stream()
                .map(membership -> {
                    ExpenseGroup group = membership.getGroup();
                    long memberCount = groupMemberRepository.countByGroupIdAndActiveTrue(group.getId());
                    long expenseCount = expenseRepository.countByGroupIdAndDeletedFalse(group.getId());
                    BigDecimal totalExpense = MoneyUtils.normalize(
                            expenseRepository.sumActiveAmountByGroupId(group.getId())
                    );
                    long pendingInvitationCount = invitationRepository.countByGroupIdAndStatus(
                            group.getId(),
                            InvitationStatus.PENDING
                    );
                    BigDecimal netBalance = balanceService.getMemberNetBalance(group.getId(), currentUserId);
                    return new GroupSummaryResponse(
                            group.getId(),
                            group.getName(),
                            group.getDescription(),
                            group.getCategory(),
                            membership.getRole(),
                            memberCount,
                            expenseCount,
                            totalExpense,
                            pendingInvitationCount,
                            netBalance,
                            group.getCreatedAt()
                    );
                })
                .toList();
    }

    /**
     * Retrieves detailed information for a specific group if the caller is an active member.
     *
     * @param groupId target group identifier
     * @return detailed group DTO
     */
    @Transactional(readOnly = true)
    public GroupResponse getGroupDetails(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        ExpenseGroup group = getGroupOrThrow(groupId);
        GroupMember membership = requireActiveMember(groupId, currentUserId);
        return buildGroupResponse(group, membership.getRole());
    }

    /**
     * Updates a group's name, description, and category. Only active group ADMINs may perform this.
     *
     * @param groupId target group identifier
     * @param request validated update payload
     * @return updated group details
     */
    @Transactional
    public GroupResponse updateGroup(Long groupId, UpdateGroupRequest request) {
        Long currentUserId = userService.getCurrentUserId();
        ExpenseGroup group = getActiveGroupOrThrow(groupId);
        GroupMember membership = requireAdmin(groupId, currentUserId);

        group.setName(request.name().trim());
        group.setDescription(trimOrNull(request.description()));
        group.setCategory(request.category());

        ExpenseGroup saved = groupRepository.save(group);
        return buildGroupResponse(saved, membership.getRole());
    }

    /**
     * Lists all active members of a group. Caller must be an active member.
     *
     * @param groupId target group identifier
     * @return ordered list of active members
     */
    @Transactional(readOnly = true)
    public List<GroupMemberResponse> getGroupMembers(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        getGroupOrThrow(groupId);
        requireActiveMember(groupId, currentUserId);
        return fetchMemberResponses(groupId);
    }

    /**
     * Allows an active group ADMIN to promote or demote another active member's role.
     * Prevents demoting the last active ADMIN while other members remain.
     *
     * @param groupId      target group identifier
     * @param targetUserId target member's user ID
     * @param request      desired role payload
     * @return updated member details
     */
    @Transactional
    public GroupMemberResponse updateMemberRole(Long groupId, Long targetUserId, UpdateMemberRoleRequest request) {
        Long currentUserId = userService.getCurrentUserId();
        getActiveGroupOrThrow(groupId);
        requireAdmin(groupId, currentUserId);

        GroupMember target = groupMemberRepository.findByGroupIdAndUserIdAndActiveTrue(groupId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Active group member not found"));

        if (target.getRole() == GroupRole.ADMIN && request.role() == GroupRole.MEMBER) {
            long adminCount = groupMemberRepository.countByGroupIdAndRoleAndActiveTrue(groupId, GroupRole.ADMIN);
            if (adminCount <= 1) {
                throw new BadRequestException("Cannot demote the last active admin of the group");
            }
        }

        target.setRole(request.role());
        GroupMember saved = groupMemberRepository.save(target);
        return toMemberResponse(saved);
    }

    /**
     * Soft-removes a member from the group. Only an active ADMIN may remove members,
     * and the target member must have zero net balance and no pending settlements.
     *
     * @param groupId      target group identifier
     * @param targetUserId user ID of the member to remove
     */
    @Transactional
    public void removeMember(Long groupId, Long targetUserId) {
        Long currentUserId = userService.getCurrentUserId();
        ExpenseGroup group = getActiveGroupOrThrow(groupId);
        requireAdmin(groupId, currentUserId);

        if (currentUserId.equals(targetUserId)) {
            throw new BadRequestException("Use the leave group endpoint to leave the group yourself");
        }

        GroupMember target = groupMemberRepository.findByGroupIdAndUserIdAndActiveTrue(groupId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Active group member not found"));

        ensureMemberCanExit(groupId, targetUserId);

        if (target.getRole() == GroupRole.ADMIN) {
            long adminCount = groupMemberRepository.countByGroupIdAndRoleAndActiveTrue(groupId, GroupRole.ADMIN);
            if (adminCount <= 1) {
                throw new BadRequestException("Cannot remove the last active admin");
            }
        }

        target.setActive(false);
        groupMemberRepository.save(target);

        notificationService.notifyUser(
                target.getUser(),
                NotificationType.MEMBER_REMOVED,
                "Removed from group",
                "You have been removed from group \"" + group.getName() + "\".",
                group.getId()
        );
    }

    /**
     * Allows the currently authenticated member to leave a group when they have
     * zero net balance and no pending settlements. The last admin must transfer
     * administration or archive the group instead of leaving other members without an admin.
     *
     * @param groupId target group identifier
     */
    @Transactional
    public void leaveGroup(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        getActiveGroupOrThrow(groupId);
        GroupMember membership = requireActiveMember(groupId, currentUserId);

        ensureMemberCanExit(groupId, currentUserId);

        if (membership.getRole() == GroupRole.ADMIN) {
            long adminCount = groupMemberRepository.countByGroupIdAndRoleAndActiveTrue(groupId, GroupRole.ADMIN);
            long totalMembers = groupMemberRepository.countByGroupIdAndActiveTrue(groupId);
            if (adminCount <= 1 && totalMembers > 1) {
                throw new BadRequestException(
                        "You are the last admin. Transfer admin role to another member before leaving."
                );
            }
            if (adminCount <= 1) {
                throw new BadRequestException(
                        "You are the last admin. Archive the group instead of leaving."
                );
            }
        }

        membership.setActive(false);
        groupMemberRepository.save(membership);
    }

    /**
     * Soft-archives an eligible group. Only an active ADMIN may archive a group,
     * and all member balances must be settled with no pending settlements.
     *
     * @param groupId target group identifier
     */
    @Transactional
    public void archiveGroup(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        ExpenseGroup group = getActiveGroupOrThrow(groupId);
        requireAdmin(groupId, currentUserId);

        if (settlementRepository.existsByGroupIdAndStatus(groupId, SettlementStatus.PENDING)) {
            throw new BadRequestException("Cannot archive group while pending settlements exist");
        }

        List<MemberBalanceResponse> balances = balanceService.calculateGroupBalancesInternal(groupId);
        boolean hasUnsettledBalance = balances.stream()
                .anyMatch(balance -> !MoneyUtils.isZero(balance.netBalance()));
        if (hasUnsettledBalance) {
            throw new BadRequestException("Cannot archive group while members have unsettled balances");
        }

        group.setArchived(true);
        groupRepository.save(group);

        List<GroupMember> members = groupMemberRepository.findActiveMembersWithUser(groupId);
        for (GroupMember member : members) {
            if (!member.getUser().getId().equals(currentUserId)) {
                notificationService.notifyUser(
                        member.getUser(),
                        NotificationType.GROUP_ARCHIVED,
                        "Group archived",
                        "Group \"" + group.getName() + "\" has been archived by an admin.",
                        group.getId()
                );
            }
        }
    }

    /**
     * Loads a group or throws 404 Not Found.
     */
    public ExpenseGroup getGroupOrThrow(Long groupId) {
        return groupRepository.findById(groupId)
                .orElseThrow(() -> new ResourceNotFoundException("Group not found"));
    }

    /**
     * Loads a non-archived group or throws 404 / 400.
     */
    public ExpenseGroup getActiveGroupOrThrow(Long groupId) {
        ExpenseGroup group = getGroupOrThrow(groupId);
        if (group.isArchived()) {
            throw new BadRequestException("This group is archived and cannot be modified");
        }
        return group;
    }

    /**
     * Ensures the user holds an active membership in the group.
     */
    public GroupMember requireActiveMember(Long groupId, Long userId) {
        return groupMemberRepository.findByGroupIdAndUserIdAndActiveTrue(groupId, userId)
                .orElseThrow(() -> new ForbiddenException("You are not an active member of this group"));
    }

    /**
     * Ensures the user holds an active ADMIN membership in the group.
     */
    public GroupMember requireAdmin(Long groupId, Long userId) {
        GroupMember member = requireActiveMember(groupId, userId);
        if (member.getRole() != GroupRole.ADMIN) {
            throw new ForbiddenException("Only group admins can perform this action");
        }
        return member;
    }

    /**
     * Verifies a member has zero net balance and no pending settlements before leaving or removal.
     */
    private void ensureMemberCanExit(Long groupId, Long userId) {
        BigDecimal netBalance = balanceService.getMemberNetBalance(groupId, userId);
        if (!MoneyUtils.isZero(netBalance)) {
            throw new BadRequestException("Member cannot exit with an outstanding balance (" + netBalance + ")");
        }
        if (settlementRepository.existsPendingForUserInGroup(groupId, userId, SettlementStatus.PENDING)) {
            throw new BadRequestException("Member cannot exit while a pending settlement exists");
        }
    }

    private GroupResponse buildGroupResponse(ExpenseGroup group, GroupRole myRole) {
        List<GroupMemberResponse> members = fetchMemberResponses(group.getId());
        return new GroupResponse(
                group.getId(),
                group.getName(),
                group.getDescription(),
                group.getCategory(),
                group.getCreatedBy().getId(),
                group.getCreatedBy().getName(),
                group.getCreatedAt(),
                group.isArchived(),
                myRole,
                members.size(),
                members
        );
    }

    private List<GroupMemberResponse> fetchMemberResponses(Long groupId) {
        return groupMemberRepository.findActiveMembersWithUser(groupId)
                .stream()
                .map(GroupService::toMemberResponse)
                .toList();
    }

    private static GroupMemberResponse toMemberResponse(GroupMember member) {
        return new GroupMemberResponse(
                member.getUser().getId(),
                member.getUser().getName(),
                member.getUser().getEmail(),
                member.getRole(),
                member.getJoinedAt()
        );
    }

    private static String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
