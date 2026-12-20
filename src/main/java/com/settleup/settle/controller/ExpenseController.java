package com.settleup.settle.controller;

import com.settleup.settle.dto.request.CreateExpenseRequest;
import com.settleup.settle.dto.request.UpdateExpenseRequest;
import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.ExpenseResponse;
import com.settleup.settle.service.ExpenseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Protected REST endpoints for recording, listing, viewing, editing, and soft-deleting
 * shared expenses within a group under {@code /api/v1/groups/{groupId}/expenses}.
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ExpenseController {

    /** Service handling expense validation, deterministic splitting, and persistence. */
    private final ExpenseService expenseService;

    /**
     * Records a new shared expense and computes participant splits on the backend.
     *
     * @param groupId target group identifier
     * @param request validated expense payload
     * @return HTTP 201 Created with the persisted expense and split breakdown
     */
    @PostMapping("/groups/{groupId}/expenses")
    public ResponseEntity<ApiResponse<ExpenseResponse>> createExpense(
            @PathVariable Long groupId,
            @Valid @RequestBody CreateExpenseRequest request
    ) {
        ExpenseResponse created = expenseService.createExpense(groupId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Expense recorded successfully", created));
    }

    /**
     * Lists all active (non-deleted) expenses recorded in the specified group.
     *
     * @param groupId target group identifier
     * @return HTTP 200 OK with ordered list of expenses
     */
    @GetMapping("/groups/{groupId}/expenses")
    public ResponseEntity<ApiResponse<List<ExpenseResponse>>> getGroupExpenses(@PathVariable Long groupId) {
        List<ExpenseResponse> expenses = expenseService.getGroupExpenses(groupId);
        return ResponseEntity.ok(ApiResponse.ok("Expenses fetched successfully", expenses));
    }

    /**
     * Retrieves detailed information and participant splits for a single expense.
     *
     * @param groupId   target group identifier
     * @param expenseId target expense identifier
     * @return HTTP 200 OK with expense details
     */
    @GetMapping("/groups/{groupId}/expenses/{expenseId}")
    public ResponseEntity<ApiResponse<ExpenseResponse>> getExpenseDetails(
            @PathVariable Long groupId,
            @PathVariable Long expenseId
    ) {
        ExpenseResponse expense = expenseService.getExpenseDetails(groupId, expenseId);
        return ResponseEntity.ok(ApiResponse.ok("Expense details fetched successfully", expense));
    }

    /**
     * Retrieves detailed information for an expense by ID without requiring groupId in the URL.
     *
     * @param expenseId target expense identifier
     * @return HTTP 200 OK with expense details
     */
    @GetMapping("/expenses/{expenseId}")
    public ResponseEntity<ApiResponse<ExpenseResponse>> getExpenseById(@PathVariable Long expenseId) {
        ExpenseResponse expense = expenseService.getExpenseById(expenseId);
        return ResponseEntity.ok(ApiResponse.ok("Expense details fetched successfully", expense));
    }

    /**
     * Updates an existing expense and recalculates its splits (creator only).
     *
     * @param groupId   target group identifier
     * @param expenseId target expense identifier
     * @param request   validated update payload
     * @return HTTP 200 OK with updated expense details
     */
    @PutMapping("/groups/{groupId}/expenses/{expenseId}")
    public ResponseEntity<ApiResponse<ExpenseResponse>> updateExpense(
            @PathVariable Long groupId,
            @PathVariable Long expenseId,
            @Valid @RequestBody UpdateExpenseRequest request
    ) {
        ExpenseResponse updated = expenseService.updateExpense(groupId, expenseId, request);
        return ResponseEntity.ok(ApiResponse.ok("Expense updated successfully", updated));
    }

    /**
     * Soft-deletes an expense from the group (creator only).
     *
     * @param groupId   target group identifier
     * @param expenseId target expense identifier
     * @return HTTP 200 OK confirmation
     */
    @DeleteMapping("/groups/{groupId}/expenses/{expenseId}")
    public ResponseEntity<ApiResponse<Void>> deleteExpense(
            @PathVariable Long groupId,
            @PathVariable Long expenseId
    ) {
        expenseService.deleteExpense(groupId, expenseId);
        return ResponseEntity.ok(ApiResponse.ok("Expense deleted successfully"));
    }
}
