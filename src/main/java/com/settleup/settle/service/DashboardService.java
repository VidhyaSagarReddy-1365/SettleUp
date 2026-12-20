package com.settleup.settle.service;

import com.settleup.settle.dto.response.CategoryBreakdownResponse;
import com.settleup.settle.dto.response.DashboardResponse;
import com.settleup.settle.dto.response.GroupSummaryResponse;
import com.settleup.settle.dto.response.RecentActivityResponse;
import com.settleup.settle.entity.Expense;
import com.settleup.settle.entity.ExpenseSplit;
import com.settleup.settle.entity.Settlement;
import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.enums.InvitationStatus;
import com.settleup.settle.repository.ExpenseRepository;
import com.settleup.settle.repository.ExpenseSplitRepository;
import com.settleup.settle.repository.InvitationRepository;
import com.settleup.settle.repository.NotificationRepository;
import com.settleup.settle.repository.SettlementRepository;
import com.settleup.settle.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Aggregates cross-group financial summaries, category-wise expense breakdowns,
 * recent activity feeds, and alert counters for the authenticated user's dashboard.
 */
@Service
@RequiredArgsConstructor
public class DashboardService {

    /** Maximum number of recent activities returned on the dashboard feed. */
    private static final int RECENT_ACTIVITY_LIMIT = 15;

    private final GroupService groupService;
    private final ExpenseRepository expenseRepository;
    private final ExpenseSplitRepository expenseSplitRepository;
    private final SettlementRepository settlementRepository;
    private final InvitationRepository invitationRepository;
    private final NotificationRepository notificationRepository;
    private final UserService userService;

    /**
     * Builds the complete dashboard snapshot for the currently authenticated user.
     *
     * @return aggregated {@link DashboardResponse}
     */
    @Transactional(readOnly = true)
    public DashboardResponse getDashboard() {
        Long currentUserId = userService.getCurrentUserId();

        List<GroupSummaryResponse> groupSummaries = groupService.getMyGroups();
        BigDecimal totalYouOwe = MoneyUtils.ZERO;
        BigDecimal totalOwedToYou = MoneyUtils.ZERO;

        for (GroupSummaryResponse summary : groupSummaries) {
            BigDecimal net = MoneyUtils.normalize(summary.netBalance());
            if (net.compareTo(MoneyUtils.ZERO) < 0) {
                totalYouOwe = totalYouOwe.add(net.abs());
            } else if (net.compareTo(MoneyUtils.ZERO) > 0) {
                totalOwedToYou = totalOwedToYou.add(net);
            }
        }

        List<Long> activeGroupIds = groupSummaries.stream()
                .map(GroupSummaryResponse::groupId)
                .toList();

        BigDecimal totalPersonalContribution = MoneyUtils.ZERO;
        BigDecimal totalPersonalShare = MoneyUtils.ZERO;
        List<CategoryBreakdownResponse> categoryBreakdown = List.of();
        List<RecentActivityResponse> recentActivities = List.of();

        // Guard IN (...) queries when the user is not yet a member of any active group.
        if (!activeGroupIds.isEmpty()) {
            totalPersonalContribution = MoneyUtils.normalize(
                    expenseRepository.sumPaidByUserInGroups(currentUserId, activeGroupIds)
            );

            List<ExpenseSplit> userSplits =
                    expenseSplitRepository.findActiveSplitsForUserInGroups(currentUserId, activeGroupIds);

            Map<ExpenseCategory, CategoryAccumulator> categoryMap = new EnumMap<>(ExpenseCategory.class);
            for (ExpenseSplit split : userSplits) {
                BigDecimal share = MoneyUtils.normalize(split.getShareAmount());
                totalPersonalShare = totalPersonalShare.add(share);

                ExpenseCategory category = split.getExpense().getCategory();
                CategoryAccumulator acc = categoryMap.computeIfAbsent(category, ignored -> new CategoryAccumulator());
                acc.totalAmount = acc.totalAmount.add(share);
                acc.count++;
            }

            categoryBreakdown = categoryMap.entrySet().stream()
                    .map(entry -> new CategoryBreakdownResponse(
                            entry.getKey(),
                            MoneyUtils.normalize(entry.getValue().totalAmount),
                            entry.getValue().count
                    ))
                    .sorted(Comparator
                            .comparing(CategoryBreakdownResponse::totalAmount).reversed()
                            .thenComparing(item -> item.category().name()))
                    .toList();

            recentActivities = buildRecentActivities(activeGroupIds);
        }

        long pendingInvitationsCount =
                invitationRepository.countByInvitedUserIdAndStatus(currentUserId, InvitationStatus.PENDING);
        long unreadNotificationsCount =
                notificationRepository.countByUserIdAndIsReadFalse(currentUserId);

        return new DashboardResponse(
                MoneyUtils.normalize(totalYouOwe),
                MoneyUtils.normalize(totalOwedToYou),
                totalPersonalContribution,
                MoneyUtils.normalize(totalPersonalShare),
                groupSummaries.size(),
                groupSummaries,
                categoryBreakdown,
                recentActivities,
                pendingInvitationsCount,
                unreadNotificationsCount
        );
    }

    /**
     * Merges recent non-deleted expenses and settlements across active groups sorted newest first.
     */
    private List<RecentActivityResponse> buildRecentActivities(List<Long> activeGroupIds) {
        List<RecentActivityResponse> activities = new ArrayList<>();

        List<Expense> expenses = expenseRepository.findRecentByGroupIds(activeGroupIds);
        int expenseLimit = Math.min(expenses.size(), RECENT_ACTIVITY_LIMIT);
        for (int i = 0; i < expenseLimit; i++) {
            Expense expense = expenses.get(i);
            activities.add(new RecentActivityResponse(
                    "EXPENSE",
                    expense.getId(),
                    expense.getGroup().getId(),
                    expense.getGroup().getName(),
                    expense.getTitle(),
                    "Paid by " + expense.getPaidBy().getName(),
                    expense.getCategory(),
                    MoneyUtils.normalize(expense.getAmount()),
                    expense.getSplitType().name(),
                    expense.getCreatedAt()
            ));
        }

        List<Settlement> settlements = settlementRepository.findRecentByGroupIds(activeGroupIds);
        int settlementLimit = Math.min(settlements.size(), RECENT_ACTIVITY_LIMIT);
        for (int i = 0; i < settlementLimit; i++) {
            Settlement settlement = settlements.get(i);
            activities.add(new RecentActivityResponse(
                    "SETTLEMENT",
                    settlement.getId(),
                    settlement.getGroup().getId(),
                    settlement.getGroup().getName(),
                    "Settlement payment",
                    settlement.getSender().getName() + " paid " + settlement.getReceiver().getName(),
                    null,
                    MoneyUtils.normalize(settlement.getAmount()),
                    settlement.getStatus().name(),
                    settlement.getCreatedAt()
            ));
        }

        return activities.stream()
                .sorted(Comparator.comparing(RecentActivityResponse::timestamp).reversed())
                .limit(RECENT_ACTIVITY_LIMIT)
                .toList();
    }

    /** Mutable accumulator for summing per-category shares and counts. */
    private static final class CategoryAccumulator {
        private BigDecimal totalAmount = MoneyUtils.ZERO;
        private long count = 0;
    }
}
