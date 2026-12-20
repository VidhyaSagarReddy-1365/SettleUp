package com.settleup.settle.dto.response;

import java.math.BigDecimal;
import java.util.List;

/**
 * Comprehensive overview returned by {@code GET /api/v1/dashboard} for the logged-in user.
 *
 * @param totalYouOwe               sum of absolute negative net balances across active groups
 * @param totalOwedToYou            sum of positive net balances across active groups
 * @param totalPersonalContribution total amount the user paid across active group expenses
 * @param totalPersonalShare        total sum of the user's expense shares across active groups
 * @param activeGroupCount          number of non-archived groups the user belongs to
 * @param groupSummaries            per-group summary cards with live net balances
 * @param categoryBreakdown         category-wise breakdown of the user's personal shares
 * @param recentActivities          chronological recent expenses and settlements across active groups
 * @param pendingInvitationsCount   count of pending group invitations awaiting the user's response
 * @param unreadNotificationsCount  count of unread in-app notifications for the user
 */
public record DashboardResponse(
        BigDecimal totalYouOwe,
        BigDecimal totalOwedToYou,
        BigDecimal totalPersonalContribution,
        BigDecimal totalPersonalShare,
        int activeGroupCount,
        List<GroupSummaryResponse> groupSummaries,
        List<CategoryBreakdownResponse> categoryBreakdown,
        List<RecentActivityResponse> recentActivities,
        long pendingInvitationsCount,
        long unreadNotificationsCount
) {
}
