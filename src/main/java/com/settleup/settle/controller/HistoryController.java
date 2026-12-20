package com.settleup.settle.controller;

import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.HistoryResponse;
import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.service.HistoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * Protected REST endpoint serving the filterable cross-group activity timeline
 * under {@code /api/v1/history}.
 */
@RestController
@RequestMapping("/api/v1/history")
@RequiredArgsConstructor
public class HistoryController {

    /** Service assembling filtered expense and settlement timeline entries. */
    private final HistoryService historyService;

    /**
     * Lists expenses and settlements across the authenticated user's active groups.
     *
     * @param groupId  optional group filter
     * @param type     optional entry type ({@code EXPENSE} or {@code SETTLEMENT})
     * @param category optional expense category filter
     * @param fromDate optional inclusive start date (YYYY-MM-DD)
     * @param toDate   optional inclusive end date (YYYY-MM-DD)
     * @return HTTP 200 OK with matching history items
     */
    @GetMapping
    public ResponseEntity<ApiResponse<HistoryResponse>> getHistory(
            @RequestParam(required = false) Long groupId,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) ExpenseCategory category,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate
    ) {
        HistoryResponse history = historyService.getHistory(groupId, type, category, fromDate, toDate);
        return ResponseEntity.ok(ApiResponse.ok("History loaded successfully", history));
    }
}
