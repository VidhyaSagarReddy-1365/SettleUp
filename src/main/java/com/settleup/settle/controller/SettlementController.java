package com.settleup.settle.controller;

import com.settleup.settle.dto.request.CreateSettlementRequest;
import com.settleup.settle.dto.request.RespondSettlementRequest;
import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.SettlementOverviewResponse;
import com.settleup.settle.dto.response.SettlementResponse;
import com.settleup.settle.service.SettlementService;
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
 * Protected REST endpoints for recording, listing, confirming, and rejecting
 * debt settlement payments under {@code /api/v1}.
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class SettlementController {

    /** Service handling settlement validation, pessimistic locking, and balance revalidation. */
    private final SettlementService settlementService;

    /**
     * Records a new pending settlement payment from the authenticated sender to a group creditor.
     *
     * @param groupId target group identifier
     * @param request validated settlement creation payload
     * @return HTTP 201 Created with the created pending settlement
     */
    @PostMapping("/groups/{groupId}/settlements")
    public ResponseEntity<ApiResponse<SettlementResponse>> createSettlement(
            @PathVariable Long groupId,
            @Valid @RequestBody CreateSettlementRequest request
    ) {
        SettlementResponse created = settlementService.createSettlement(groupId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Settlement recorded successfully", created));
    }

    @GetMapping("/settlements")
    public ResponseEntity<ApiResponse<SettlementOverviewResponse>> getMySettlementOverview() {
        SettlementOverviewResponse overview = settlementService.getMySettlementOverview();
        return ResponseEntity.ok(ApiResponse.ok("Settlements overview fetched successfully", overview));
    }

    /**
     * Lists all settlements recorded within a group ordered newest first.
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK with list of settlements
     */
    @GetMapping("/groups/{groupId}/settlements")
    public ResponseEntity<ApiResponse<List<SettlementResponse>>> getGroupSettlements(@PathVariable Long groupId) {
        List<SettlementResponse> settlements = settlementService.getGroupSettlements(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Settlements fetched successfully", settlements));
    }

    /**
     * Allows the settlement receiver to confirm or reject a pending settlement payment.
     *
     * @param settlementId target settlement identifier
     * @param request      validated response action (CONFIRM or REJECT)
     * @return HTTP 200 OK with the updated settlement
     */
    @PatchMapping("/settlements/{settlementId}/respond")
    public ResponseEntity<ApiResponse<SettlementResponse>> respondToSettlement(
            @PathVariable Long settlementId,
            @Valid @RequestBody RespondSettlementRequest request
    ) {
        SettlementResponse updated = settlementService.respondToSettlement(settlementId, request);
        return ResponseEntity.ok(ApiResponse.ok("Settlement response recorded successfully", updated));
    }
}
