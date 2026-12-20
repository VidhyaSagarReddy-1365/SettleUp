package com.settleup.settle.service;

import com.settleup.settle.dto.request.CreateSettlementRequest;
import com.settleup.settle.dto.request.RespondSettlementRequest;
import com.settleup.settle.dto.response.DebtSimplificationResponse;
import com.settleup.settle.dto.response.MemberBalanceResponse;
import com.settleup.settle.dto.response.PendingSettlementPlanResponse;
import com.settleup.settle.dto.response.SettlementOverviewResponse;
import com.settleup.settle.dto.response.SettlementResponse;
import com.settleup.settle.dto.response.SimplifiedDebtResponse;
import com.settleup.settle.entity.ExpenseGroup;
import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.entity.Settlement;
import com.settleup.settle.entity.User;
import com.settleup.settle.enums.NotificationType;
import com.settleup.settle.enums.SettlementAction;
import com.settleup.settle.enums.SettlementStatus;
import com.settleup.settle.exception.BadRequestException;
import com.settleup.settle.exception.ConflictException;
import com.settleup.settle.exception.ForbiddenException;
import com.settleup.settle.exception.ResourceNotFoundException;
import com.settleup.settle.repository.GroupMemberRepository;
import com.settleup.settle.repository.GroupRepository;
import com.settleup.settle.repository.SettlementRepository;
import com.settleup.settle.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Manages debt settlement payments between group members, including partial settlement
 * support, pending-payment balance caps, pessimistic locking, and confirmation revalidation.
 */
@Service
@RequiredArgsConstructor
public class SettlementService {

    private final SettlementRepository settlementRepository;
    private final GroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final GroupService groupService;
    private final BalanceService balanceService;
    private final DebtSimplificationService debtSimplificationService;
    private final NotificationService notificationService;
    private final UserService userService;

    /**
     * Records a new pending settlement payment from the authenticated user to another
     * active group member. Acquires a pessimistic lock on the group row to prevent
     * concurrent pending settlements from exceeding the available outstanding balance.
     *
     * @param groupId target group identifier
     * @param request validated settlement creation payload
     * @return created settlement record in PENDING status
     */
    @Transactional
    public SettlementResponse createSettlement(Long groupId, CreateSettlementRequest request) {
        User sender = userService.getCurrentUser();

        // Lock the group row to serialize concurrent settlement creation/confirmation in this group.
        ExpenseGroup group = groupRepository.findByIdForUpdate(groupId)
                .orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        if (group.isArchived()) {
            throw new BadRequestException("This group is archived and cannot be modified");
        }

        groupService.requireActiveMember(groupId, sender.getId());

        if (request.receiverId().equals(sender.getId())) {
            throw new BadRequestException("You cannot record a settlement to yourself");
        }

        GroupMember receiverMembership = groupMemberRepository
                .findByGroupIdAndUserIdAndActiveTrue(groupId, request.receiverId())
                .orElseThrow(() -> new BadRequestException("Receiver must be an active member of this group"));
        User receiver = receiverMembership.getUser();

        BigDecimal rawAmount = request.amount();
        if (rawAmount.scale() > MoneyUtils.SCALE && rawAmount.stripTrailingZeros().scale() > MoneyUtils.SCALE) {
            throw new BadRequestException("Settlement amount cannot have more than 2 decimal places");
        }
        BigDecimal amount = MoneyUtils.normalize(rawAmount);
        if (!MoneyUtils.isPositive(amount)) {
            throw new BadRequestException("Settlement amount must be greater than zero");
        }

        Map<Long, MemberBalanceResponse> balancesByUser = balanceService.calculateGroupBalancesInternal(groupId)
                .stream()
                .collect(Collectors.toMap(MemberBalanceResponse::userId, Function.identity()));

        BigDecimal senderNet = balancesByUser.containsKey(sender.getId())
                ? balancesByUser.get(sender.getId()).netBalance()
                : MoneyUtils.ZERO;
        BigDecimal receiverNet = balancesByUser.containsKey(receiver.getId())
                ? balancesByUser.get(receiver.getId()).netBalance()
                : MoneyUtils.ZERO;

        if (senderNet.compareTo(MoneyUtils.ZERO) >= 0) {
            throw new BadRequestException("You do not owe any balance in this group");
        }
        if (receiverNet.compareTo(MoneyUtils.ZERO) <= 0) {
            throw new BadRequestException("Selected receiver is not owed any balance in this group");
        }

        BigDecimal senderOwes = senderNet.negate();
        BigDecimal receiverOwed = receiverNet;

        // Account for already-pending settlements so multiple pending payments cannot exceed true debt/credit.
        List<Settlement> pendingSettlements =
                settlementRepository.findByGroupIdAndStatus(groupId, SettlementStatus.PENDING);

        BigDecimal pendingSentBySender = MoneyUtils.ZERO;
        BigDecimal pendingReceivedByReceiver = MoneyUtils.ZERO;
        for (Settlement pending : pendingSettlements) {
            BigDecimal pendingAmount = MoneyUtils.normalize(pending.getAmount());
            if (pending.getSender().getId().equals(sender.getId())) {
                pendingSentBySender = pendingSentBySender.add(pendingAmount);
            }
            if (pending.getReceiver().getId().equals(receiver.getId())) {
                pendingReceivedByReceiver = pendingReceivedByReceiver.add(pendingAmount);
            }
        }

        BigDecimal availableSenderDebt = senderOwes.subtract(pendingSentBySender);
        BigDecimal availableReceiverCredit = receiverOwed.subtract(pendingReceivedByReceiver);
        BigDecimal permittedMax = availableSenderDebt.min(availableReceiverCredit);

        if (permittedMax.compareTo(MoneyUtils.ZERO) <= 0 || amount.compareTo(permittedMax) > 0) {
            BigDecimal displayMax = permittedMax.max(MoneyUtils.ZERO);
            throw new BadRequestException(
                    "Settlement amount (" + amount + ") exceeds available outstanding balance (" + displayMax + ")"
            );
        }

        Settlement settlement = Settlement.builder()
                .group(group)
                .sender(sender)
                .receiver(receiver)
                .amount(amount)
                .paymentMethod(request.paymentMethod())
                .status(SettlementStatus.PENDING)
                .note(trimOrNull(request.note()))
                .build();

        Settlement saved = settlementRepository.save(settlement);

        notificationService.notifyUser(
                receiver,
                NotificationType.SETTLEMENT_REQUESTED,
                "Settlement payment recorded",
                sender.getName() + " recorded a payment of " + amount + " to you in \"" + group.getName() + "\".",
                saved.getId()
        );

        return toResponse(saved);
    }

    /**
     * Lists all settlements recorded within a group ordered newest first.
     *
     * @param groupId target group identifier
     * @return list of group settlements
     */
    @Transactional(readOnly = true)
    public List<SettlementResponse> getGroupSettlements(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        groupService.getGroupOrThrow(groupId);
        groupService.requireActiveMember(groupId, currentUserId);

        return settlementRepository.findAllByGroupIdDetailed(groupId)
                .stream()
                .map(SettlementService::toResponse)
                .toList();
    }

    /**
     * Builds the authenticated user's cross-group settlement overview containing
     * simplified outgoing amounts due, pending settlements awaiting confirmation,
     * and settled/rejected payment history.
     *
     * @return aggregated {@link SettlementOverviewResponse}
     */
    @Transactional(readOnly = true)
    public SettlementOverviewResponse getMySettlementOverview() {
        Long currentUserId = userService.getCurrentUserId();
        List<GroupMember> memberships = groupMemberRepository.findActiveMembershipsForUser(currentUserId);
        if (memberships.isEmpty()) {
            return new SettlementOverviewResponse(List.of(), List.of(), List.of(), List.of());
        }

        List<Long> groupIds = memberships.stream()
                .map(m -> m.getGroup().getId())
                .toList();

        List<Settlement> recentSettlements = settlementRepository.findRecentByGroupIds(groupIds);
        List<SettlementResponse> awaitingConfirmation = new ArrayList<>();
        List<SettlementResponse> history = new ArrayList<>();
        List<SettlementResponse> allInvolvingUser = new ArrayList<>();

        for (Settlement s : recentSettlements) {
            boolean involvesUser = s.getSender().getId().equals(currentUserId)
                    || s.getReceiver().getId().equals(currentUserId);
            if (!involvesUser) {
                continue;
            }
            SettlementResponse dto = toResponse(s);
            allInvolvingUser.add(dto);
            if (s.getStatus() == SettlementStatus.PENDING) {
                awaitingConfirmation.add(dto);
            } else {
                history.add(dto);
            }
        }

        List<PendingSettlementPlanResponse> pendingToPay = new ArrayList<>();
        for (GroupMember membership : memberships) {
            ExpenseGroup group = membership.getGroup();
            DebtSimplificationResponse plan = debtSimplificationService.simplifyGroupDebts(group.getId());
            for (SimplifiedDebtResponse tx : plan.transactions()) {
                if (!tx.fromUserId().equals(currentUserId)) {
                    continue;
                }
                BigDecimal pendingRecorded = recentSettlements.stream()
                        .filter(s -> s.getGroup().getId().equals(group.getId())
                                && s.getStatus() == SettlementStatus.PENDING
                                && s.getSender().getId().equals(currentUserId)
                                && s.getReceiver().getId().equals(tx.toUserId()))
                        .map(s -> MoneyUtils.normalize(s.getAmount()))
                        .reduce(MoneyUtils.ZERO, BigDecimal::add);

                BigDecimal remaining = MoneyUtils.normalize(tx.amount())
                        .subtract(pendingRecorded)
                        .max(MoneyUtils.ZERO);

                pendingToPay.add(new PendingSettlementPlanResponse(
                        group.getId(),
                        group.getName(),
                        tx.toUserId(),
                        tx.toUserName(),
                        MoneyUtils.normalize(tx.amount()),
                        pendingRecorded,
                        remaining
                ));
            }
        }

        return new SettlementOverviewResponse(pendingToPay, awaitingConfirmation, history, allInvolvingUser);
    }

    /**
     * Allows the settlement receiver to CONFIRM or REJECT a pending payment.
     * Uses deterministic lock ordering (group row lock, then settlement row lock) and
     * revalidates live balances before confirmation so concurrent edits or duplicate
     * confirmations cannot corrupt balances.
     *
     * @param settlementId target settlement identifier
     * @param request      validated receiver decision (CONFIRM or REJECT)
     * @return updated settlement record
     */
    @Transactional
    public SettlementResponse respondToSettlement(Long settlementId, RespondSettlementRequest request) {
        User currentUser = userService.getCurrentUser();

        Settlement initialLookup = settlementRepository.findById(settlementId)
                .orElseThrow(() -> new ResourceNotFoundException("Settlement not found"));

        // Acquire group lock before settlement lock to match createSettlement's lock order and prevent deadlocks.
        ExpenseGroup group = groupRepository.findByIdForUpdate(initialLookup.getGroup().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        if (group.isArchived()) {
            throw new BadRequestException("This group is archived and cannot be modified");
        }

        Settlement settlement = settlementRepository.findByIdForUpdate(settlementId)
                .orElseThrow(() -> new ResourceNotFoundException("Settlement not found"));

        if (!settlement.getReceiver().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("Only the payment receiver can confirm or reject this settlement");
        }

        groupService.requireActiveMember(group.getId(), currentUser.getId());

        if (settlement.getStatus() != SettlementStatus.PENDING) {
            throw new ConflictException(
                    "Settlement has already been " + settlement.getStatus().name().toLowerCase()
            );
        }

        LocalDateTime now = LocalDateTime.now();
        settlement.setConfirmedAt(now);

        if (request.action() == SettlementAction.REJECT) {
            settlement.setStatus(SettlementStatus.REJECTED);
            Settlement saved = settlementRepository.save(settlement);

            notificationService.notifyUser(
                    settlement.getSender(),
                    NotificationType.SETTLEMENT_REJECTED,
                    "Settlement rejected",
                    currentUser.getName() + " rejected your payment of " + settlement.getAmount()
                            + " in \"" + group.getName() + "\".",
                    saved.getId()
            );
            return toResponse(saved);
        }

        // Revalidate live balances prior to confirmation in case expenses changed while pending.
        BigDecimal senderNet = balanceService.getMemberNetBalance(group.getId(), settlement.getSender().getId());
        BigDecimal receiverNet = balanceService.getMemberNetBalance(group.getId(), settlement.getReceiver().getId());

        BigDecimal senderOwes = senderNet.compareTo(MoneyUtils.ZERO) < 0 ? senderNet.negate() : MoneyUtils.ZERO;
        BigDecimal receiverOwed = receiverNet.compareTo(MoneyUtils.ZERO) > 0 ? receiverNet : MoneyUtils.ZERO;
        BigDecimal maxConfirmable = senderOwes.min(receiverOwed);

        BigDecimal settlementAmount = MoneyUtils.normalize(settlement.getAmount());
        if (settlementAmount.compareTo(maxConfirmable) > 0) {
            throw new BadRequestException(
                    "Cannot confirm settlement: amount (" + settlementAmount
                            + ") exceeds current outstanding balance (" + maxConfirmable + ")"
            );
        }

        settlement.setStatus(SettlementStatus.CONFIRMED);
        Settlement saved = settlementRepository.save(settlement);

        notificationService.notifyUser(
                settlement.getSender(),
                NotificationType.SETTLEMENT_CONFIRMED,
                "Settlement confirmed",
                currentUser.getName() + " confirmed your payment of " + settlementAmount
                        + " in \"" + group.getName() + "\".",
                saved.getId()
        );

        return toResponse(saved);
    }

    /**
     * Maps a {@link Settlement} entity to a {@link SettlementResponse} DTO.
     *
     * @param settlement persisted settlement entity
     * @return settlement response DTO
     */
    public static SettlementResponse toResponse(Settlement settlement) {
        return new SettlementResponse(
                settlement.getId(),
                settlement.getGroup().getId(),
                settlement.getGroup().getName(),
                settlement.getSender().getId(),
                settlement.getSender().getName(),
                settlement.getSender().getEmail(),
                settlement.getReceiver().getId(),
                settlement.getReceiver().getName(),
                settlement.getReceiver().getEmail(),
                MoneyUtils.normalize(settlement.getAmount()),
                settlement.getPaymentMethod(),
                settlement.getStatus(),
                settlement.getNote(),
                settlement.getCreatedAt(),
                settlement.getConfirmedAt()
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
