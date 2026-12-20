package com.settleup.settle.service;

import com.settleup.settle.dto.response.HistoryItemResponse;
import com.settleup.settle.dto.response.HistoryResponse;
import com.settleup.settle.entity.Expense;
import com.settleup.settle.entity.ExpenseSplit;
import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.entity.Settlement;
import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.repository.ExpenseRepository;
import com.settleup.settle.repository.GroupMemberRepository;
import com.settleup.settle.repository.SettlementRepository;
import com.settleup.settle.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Builds the filterable cross-group expense and settlement timeline for {@code GET /api/v1/history}.
 */
@Service
@RequiredArgsConstructor
public class HistoryService {

    private final GroupMemberRepository groupMemberRepository;
    private final GroupService groupService;
    private final ExpenseRepository expenseRepository;
    private final SettlementRepository settlementRepository;
    private final UserService userService;

    /**
     * Retrieves unified, chronologically sorted activity history across the authenticated
     * user's active groups with optional filtering by group, activity type, category, and dates.
     *
     * @param groupId  optional group filter
     * @param type     optional activity type filter ({@code EXPENSE} or {@code SETTLEMENT})
     * @param category optional expense category filter
     * @param fromDate optional inclusive start date
     * @param toDate   optional inclusive end date
     * @return filtered history timeline
     */
    @Transactional(readOnly = true)
    public HistoryResponse getHistory(
            Long groupId,
            String type,
            ExpenseCategory category,
            LocalDate fromDate,
            LocalDate toDate
    ) {
        Long currentUserId = userService.getCurrentUserId();

        List<Long> targetGroupIds;
        if (groupId != null) {
            groupService.getGroupOrThrow(groupId);
            groupService.requireActiveMember(groupId, currentUserId);
            targetGroupIds = List.of(groupId);
        } else {
            targetGroupIds = groupMemberRepository.findActiveMembershipsForUser(currentUserId)
                    .stream()
                    .map(GroupMember::getGroup)
                    .map(g -> g.getId())
                    .toList();
        }

        if (targetGroupIds.isEmpty()) {
            return new HistoryResponse(List.of(), 0);
        }

        boolean includeExpenses = type == null || type.isBlank() || "EXPENSE".equalsIgnoreCase(type);
        boolean includeSettlements = (type == null || type.isBlank() || "SETTLEMENT".equalsIgnoreCase(type))
                && category == null;

        List<HistoryItemResponse> items = new ArrayList<>();

        if (includeExpenses) {
            List<Expense> expenses = expenseRepository.findActiveExpensesByGroupIdsWithSplits(targetGroupIds);
            for (Expense expense : expenses) {
                if (category != null && expense.getCategory() != category) {
                    continue;
                }
                LocalDate date = expense.getExpenseDate();
                if (fromDate != null && date.isBefore(fromDate)) {
                    continue;
                }
                if (toDate != null && date.isAfter(toDate)) {
                    continue;
                }

                BigDecimal myShare = expense.getSplits().stream()
                        .filter(s -> s.getUser().getId().equals(currentUserId))
                        .map(ExpenseSplit::getShareAmount)
                        .map(MoneyUtils::normalize)
                        .findFirst()
                        .orElse(MoneyUtils.ZERO);

                items.add(new HistoryItemResponse(
                        expense.getId(),
                        "EXPENSE",
                        expense.getGroup().getId(),
                        expense.getGroup().getName(),
                        expense.getTitle(),
                        expense.getDescription(),
                        MoneyUtils.normalize(expense.getAmount()),
                        date,
                        expense.getCategory(),
                        expense.getPaidBy().getName(),
                        expense.getSplitType(),
                        myShare,
                        null,
                        null
                ));
            }
        }

        if (includeSettlements) {
            List<Settlement> settlements = settlementRepository.findRecentByGroupIds(targetGroupIds);
            for (Settlement settlement : settlements) {
                LocalDate date = settlement.getCreatedAt().toLocalDate();
                if (fromDate != null && date.isBefore(fromDate)) {
                    continue;
                }
                if (toDate != null && date.isAfter(toDate)) {
                    continue;
                }

                items.add(new HistoryItemResponse(
                        settlement.getId(),
                        "SETTLEMENT",
                        settlement.getGroup().getId(),
                        settlement.getGroup().getName(),
                        settlement.getSender().getName() + " → " + settlement.getReceiver().getName(),
                        settlement.getNote(),
                        MoneyUtils.normalize(settlement.getAmount()),
                        date,
                        null,
                        null,
                        null,
                        MoneyUtils.ZERO,
                        settlement.getPaymentMethod(),
                        settlement.getStatus()
                ));
            }
        }

        items.sort(Comparator.comparing(HistoryItemResponse::date).reversed()
                .thenComparing(HistoryItemResponse::id, Comparator.reverseOrder()));

        return new HistoryResponse(items, items.size());
    }
}
