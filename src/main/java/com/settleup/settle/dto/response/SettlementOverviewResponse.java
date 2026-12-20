package com.settleup.settle.dto.response;

import java.util.List;

/**
 * Cross-group settlement overview returned by {@code GET /api/v1/settlements}.
 *
 * @param pendingToPay         open simplified payments the user owes across active groups
 * @param awaitingConfirmation pending settlements sent or received by the user
 * @param history              confirmed or rejected settlements involving the user
 * @param all                  all settlements involving the user
 */
public record SettlementOverviewResponse(
        List<PendingSettlementPlanResponse> pendingToPay,
        List<SettlementResponse> awaitingConfirmation,
        List<SettlementResponse> history,
        List<SettlementResponse> all
) {
}
