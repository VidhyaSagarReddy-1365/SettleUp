package com.settleup.settle.service;

import com.settleup.settle.dto.request.CreateExpenseRequest;
import com.settleup.settle.dto.request.ExpenseSplitRequest;
import com.settleup.settle.dto.request.UpdateExpenseRequest;
import com.settleup.settle.dto.response.ExpenseResponse;
import com.settleup.settle.dto.response.ExpenseSplitResponse;
import com.settleup.settle.entity.Expense;
import com.settleup.settle.entity.ExpenseGroup;
import com.settleup.settle.entity.ExpenseSplit;
import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.entity.User;
import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.enums.NotificationType;
import com.settleup.settle.enums.SplitType;
import com.settleup.settle.exception.BadRequestException;
import com.settleup.settle.exception.ForbiddenException;
import com.settleup.settle.exception.ResourceNotFoundException;
import com.settleup.settle.repository.ExpenseRepository;
import com.settleup.settle.repository.GroupMemberRepository;
import com.settleup.settle.util.MoneyUtils;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Manages expense creation, retrieval, updates, soft deletion, and deterministic
 * {@link BigDecimal} split calculation (EQUAL, EXACT, PERCENTAGE) within an {@link ExpenseGroup}.
 */
@Service
@RequiredArgsConstructor
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final GroupService groupService;
    private final NotificationService notificationService;
    private final UserService userService;
    private final EntityManager entityManager;

    /**
     * Records a new shared expense and its calculated participant splits in a single transaction.
     *
     * @param groupId target group identifier
     * @param request validated expense creation payload
     * @return persisted expense with calculated splits
     */
    @Transactional
    public ExpenseResponse createExpense(Long groupId, CreateExpenseRequest request) {
        User creator = userService.getCurrentUser();
        ExpenseGroup group = groupService.getActiveGroupOrThrow(groupId);
        groupService.requireActiveMember(groupId, creator.getId());

        ExpensePayload payload = new ExpensePayload(
                request.title(),
                request.description(),
                request.amount(),
                request.category(),
                request.paidByUserId(),
                request.splitType(),
                request.expenseDate(),
                request.splits()
        );

        Expense expense = Expense.builder()
                .group(group)
                .createdBy(creator)
                .deleted(false)
                .build();

        applyExpensePayload(expense, groupId, payload);
        Expense saved = expenseRepository.save(expense);

        notifyOtherActiveMembers(
                groupId,
                creator.getId(),
                NotificationType.EXPENSE_ADDED,
                "New expense added",
                creator.getName() + " added \"" + saved.getTitle() + "\" (" + saved.getAmount() + ") in \"" + group.getName() + "\".",
                saved.getId()
        );

        return toResponse(saved);
    }

    /**
     * Lists all non-deleted expenses in a group ordered by expense date and creation time descending.
     *
     * @param groupId target group identifier
     * @return list of active expenses with split breakdowns
     */
    @Transactional(readOnly = true)
    public List<ExpenseResponse> getGroupExpenses(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        groupService.getGroupOrThrow(groupId);
        groupService.requireActiveMember(groupId, currentUserId);

        return expenseRepository.findActiveExpensesByGroupIdWithSplits(groupId)
                .stream()
                .map(ExpenseService::toResponse)
                .toList();
    }

    /**
     * Retrieves full details and split breakdown for a single non-deleted expense in a group.
     *
     * @param groupId   target group identifier
     * @param expenseId target expense identifier
     * @return detailed expense DTO
     */
    @Transactional(readOnly = true)
    public ExpenseResponse getExpenseDetails(Long groupId, Long expenseId) {
        Long currentUserId = userService.getCurrentUserId();
        groupService.getGroupOrThrow(groupId);
        groupService.requireActiveMember(groupId, currentUserId);

        Expense expense = expenseRepository.findActiveByIdAndGroupIdWithSplits(expenseId, groupId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found in this group"));

        return toResponse(expense);
    }

    /**
     * Retrieves a non-deleted expense by its ID after verifying the caller is an active
     * member of the expense's parent group.
     *
     * @param expenseId target expense identifier
     * @return detailed expense DTO
     */
    @Transactional(readOnly = true)
    public ExpenseResponse getExpenseById(Long expenseId) {
        Long currentUserId = userService.getCurrentUserId();
        Expense expense = expenseRepository.findActiveByIdWithSplits(expenseId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
        groupService.requireActiveMember(expense.getGroup().getId(), currentUserId);
        return toResponse(expense);
    }

    /**
     * Updates an existing expense and recalculates its splits in a single transaction.
     * Only the original expense creator is authorized to modify it.
     *
     * @param groupId   target group identifier
     * @param expenseId target expense identifier
     * @param request   validated expense update payload
     * @return updated expense details
     */
    @Transactional
    public ExpenseResponse updateExpense(Long groupId, Long expenseId, UpdateExpenseRequest request) {
        User currentUser = userService.getCurrentUser();
        ExpenseGroup group = groupService.getActiveGroupOrThrow(groupId);
        groupService.requireActiveMember(groupId, currentUser.getId());

        Expense expense = expenseRepository.findActiveByIdAndGroupIdWithSplits(expenseId, groupId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found in this group"));

        if (!expense.getCreatedBy().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("Only the expense creator can edit this expense");
        }

        // Flush orphan deletions before inserting replacement splits so (expense_id, user_id) never collides.
        expense.getSplits().clear();
        entityManager.flush();

        ExpensePayload payload = new ExpensePayload(
                request.title(),
                request.description(),
                request.amount(),
                request.category(),
                request.paidByUserId(),
                request.splitType(),
                request.expenseDate(),
                request.splits()
        );
        applyExpensePayload(expense, groupId, payload);

        Expense saved = expenseRepository.save(expense);

        notifyOtherActiveMembers(
                groupId,
                currentUser.getId(),
                NotificationType.EXPENSE_UPDATED,
                "Expense updated",
                currentUser.getName() + " updated \"" + saved.getTitle() + "\" (" + saved.getAmount() + ") in \"" + group.getName() + "\".",
                saved.getId()
        );

        return toResponse(saved);
    }

    /**
     * Soft-deletes an expense so historical audit records remain intact while excluding
     * it from live group balances. Only the expense creator may delete their expense.
     *
     * @param groupId   target group identifier
     * @param expenseId target expense identifier
     */
    @Transactional
    public void deleteExpense(Long groupId, Long expenseId) {
        User currentUser = userService.getCurrentUser();
        ExpenseGroup group = groupService.getActiveGroupOrThrow(groupId);
        groupService.requireActiveMember(groupId, currentUser.getId());

        Expense expense = expenseRepository.findActiveByIdAndGroupIdWithSplits(expenseId, groupId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found in this group"));

        if (!expense.getCreatedBy().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("Only the expense creator can delete this expense");
        }

        expense.setDeleted(true);
        expenseRepository.save(expense);

        notifyOtherActiveMembers(
                groupId,
                currentUser.getId(),
                NotificationType.EXPENSE_DELETED,
                "Expense deleted",
                currentUser.getName() + " deleted \"" + expense.getTitle() + "\" from \"" + group.getName() + "\".",
                expense.getId()
        );
    }

    /**
     * Validates payer, participants, monetary scale, and split calculations, then populates
     * the target {@link Expense} and its {@link ExpenseSplit} collection.
     */
    private void applyExpensePayload(Expense expense, Long groupId, ExpensePayload payload) {
        validateAmountScale(payload.amount(), "Expense amount cannot have more than 2 decimal places");
        BigDecimal totalAmount = MoneyUtils.normalize(payload.amount());
        if (!MoneyUtils.isPositive(totalAmount)) {
            throw new BadRequestException("Expense amount must be greater than zero");
        }

        // Load all active members once to validate payer and participants cleanly.
        Map<Long, User> activeUsersById = groupMemberRepository.findActiveMembersWithUser(groupId)
                .stream()
                .map(GroupMember::getUser)
                .collect(Collectors.toMap(
                        User::getId,
                        Function.identity(),
                        (a, b) -> a,
                        LinkedHashMap::new
                ));

        User payer = activeUsersById.get(payload.paidByUserId());
        if (payer == null) {
            throw new BadRequestException("Payer must be an active member of the group");
        }

        if (payload.splits() == null || payload.splits().isEmpty()) {
            throw new BadRequestException("At least one participant is required");
        }

        Set<Long> seenParticipants = new LinkedHashSet<>();
        for (ExpenseSplitRequest splitReq : payload.splits()) {
            Long userId = splitReq.userId();
            if (!seenParticipants.add(userId)) {
                throw new BadRequestException("Duplicate participants are not allowed in expense splits");
            }
            if (!activeUsersById.containsKey(userId)) {
                throw new BadRequestException("All split participants must be active members of the group");
            }
        }

        Map<Long, BigDecimal> calculatedShares;
        Map<Long, BigDecimal> percentagesByUser = null;

        switch (payload.splitType()) {
            case EQUAL -> calculatedShares = MoneyUtils.calculateEqualSplits(
                    totalAmount,
                    new ArrayList<>(seenParticipants)
            );
            case EXACT -> {
                Map<Long, BigDecimal> exactMap = new LinkedHashMap<>();
                for (ExpenseSplitRequest splitReq : payload.splits()) {
                    if (splitReq.shareAmount() == null) {
                        throw new BadRequestException("Share amount is required for each participant in EXACT split");
                    }
                    exactMap.put(splitReq.userId(), splitReq.shareAmount());
                }
                calculatedShares = MoneyUtils.validateExactSplits(totalAmount, exactMap);
            }
            case PERCENTAGE -> {
                Map<Long, BigDecimal> pctMap = new LinkedHashMap<>();
                for (ExpenseSplitRequest splitReq : payload.splits()) {
                    BigDecimal pct = splitReq.percentage();
                    if (pct == null) {
                        throw new BadRequestException("Percentage is required for each participant in PERCENTAGE split");
                    }
                    validateAmountScale(pct, "Split percentage cannot have more than 2 decimal places");
                    pctMap.put(splitReq.userId(), MoneyUtils.normalize(pct));
                }
                calculatedShares = MoneyUtils.calculatePercentageSplits(totalAmount, pctMap);
                percentagesByUser = pctMap;
            }
            default -> throw new BadRequestException("Unsupported split type: " + payload.splitType());
        }

        expense.setTitle(payload.title().trim());
        expense.setDescription(trimOrNull(payload.description()));
        expense.setAmount(totalAmount);
        expense.setCategory(payload.category());
        expense.setPaidBy(payer);
        expense.setSplitType(payload.splitType());
        expense.setExpenseDate(payload.expenseDate());

        // Preserve deterministic participant order matching requested splits.
        for (Long participantId : seenParticipants) {
            ExpenseSplit split = ExpenseSplit.builder()
                    .expense(expense)
                    .user(activeUsersById.get(participantId))
                    .shareAmount(calculatedShares.get(participantId))
                    .percentage(percentagesByUser != null ? percentagesByUser.get(participantId) : null)
                    .build();
            expense.getSplits().add(split);
        }
    }

    /**
     * Dispatches an in-app notification to every active group member except the acting user.
     */
    private void notifyOtherActiveMembers(
            Long groupId,
            Long actorUserId,
            NotificationType type,
            String title,
            String message,
            Long referenceId
    ) {
        List<GroupMember> members = groupMemberRepository.findActiveMembersWithUser(groupId);
        for (GroupMember member : members) {
            if (!member.getUser().getId().equals(actorUserId)) {
                notificationService.notifyUser(member.getUser(), type, title, message, referenceId);
            }
        }
    }

    private static void validateAmountScale(BigDecimal value, String errorMessage) {
        if (value != null && value.scale() > MoneyUtils.SCALE && value.stripTrailingZeros().scale() > MoneyUtils.SCALE) {
            throw new BadRequestException(errorMessage);
        }
    }

    private static String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /**
     * Converts a persisted {@link Expense} and its splits into an {@link ExpenseResponse}.
     *
     * @param expense persisted expense entity
     * @return API response DTO
     */
    public static ExpenseResponse toResponse(Expense expense) {
        List<ExpenseSplitResponse> splitResponses = expense.getSplits().stream()
                .map(split -> new ExpenseSplitResponse(
                        split.getUser().getId(),
                        split.getUser().getName(),
                        split.getUser().getEmail(),
                        MoneyUtils.normalize(split.getShareAmount()),
                        split.getPercentage()
                ))
                .toList();

        return new ExpenseResponse(
                expense.getId(),
                expense.getGroup().getId(),
                expense.getTitle(),
                expense.getDescription(),
                MoneyUtils.normalize(expense.getAmount()),
                expense.getCategory(),
                expense.getPaidBy().getId(),
                expense.getPaidBy().getName(),
                expense.getCreatedBy().getId(),
                expense.getCreatedBy().getName(),
                expense.getSplitType(),
                expense.getExpenseDate(),
                expense.getCreatedAt(),
                expense.getUpdatedAt(),
                splitResponses
        );
    }

    /**
     * Internal normalized payload unifying expense creation and update inputs.
     */
    private record ExpensePayload(
            String title,
            String description,
            BigDecimal amount,
            ExpenseCategory category,
            Long paidByUserId,
            SplitType splitType,
            LocalDate expenseDate,
            List<ExpenseSplitRequest> splits
    ) {
    }
}
