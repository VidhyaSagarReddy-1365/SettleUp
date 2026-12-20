package com.settleup.settle.controller;

import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.DebtSimplificationResponse;
import com.settleup.settle.dto.response.MemberBalanceResponse;
import com.settleup.settle.service.BalanceService;
import com.settleup.settle.service.DebtSimplificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Protected REST endpoints for viewing live group member balances and read-only
 * debt simplification suggestions under {@code /api/v1/groups/{groupId}}.
 */
@RestController
@RequestMapping("/api/v1/groups/{groupId}")
@RequiredArgsConstructor
public class BalanceController {

    /** Service dynamically computing net member balances from expenses and confirmed settlements. */
    private final BalanceService balanceService;

    /** Service generating suggested debt simplification payment plans. */
    private final DebtSimplificationService debtSimplificationService;

    /**
     * Retrieves live net balances for all members of the specified group.
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK with per-member paid, share, settlement, and net balance breakdown
     */
    @GetMapping("/balances")
    public ResponseEntity<ApiResponse<List<MemberBalanceResponse>>> getGroupBalances(@PathVariable Long groupId) {
        List<MemberBalanceResponse> balances = balanceService.getGroupBalances(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Group balances calculated successfully", balances));
    }

    /**
     * Generates a read-only debt simplification payment plan minimizing transactions across group members.
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK with suggested transactions and optimality flag
     */
    @GetMapping("/simplify")
    public ResponseEntity<ApiResponse<DebtSimplificationResponse>> simplifyGroupDebts(@PathVariable Long groupId) {
        DebtSimplificationResponse plan = debtSimplificationService.simplifyGroupDebts(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Debt simplification plan generated successfully", plan));
    }
}
