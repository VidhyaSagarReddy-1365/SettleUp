package com.settleup.settle.controller;

import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.DashboardResponse;
import com.settleup.settle.service.DashboardService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Protected REST endpoint serving the user's cross-group financial dashboard
 * under {@code /api/v1/dashboard}.
 */
@RestController
@RequestMapping("/api/v1/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    /** Service aggregating balances, category breakdowns, activities, and alerts. */
    private final DashboardService dashboardService;

    /**
     * Retrieves the complete financial dashboard overview for the authenticated user.
     *
     * @return HTTP 200 OK with {@link DashboardResponse}
     */
    @GetMapping
    public ResponseEntity<ApiResponse<DashboardResponse>> getDashboard() {
        DashboardResponse dashboard = dashboardService.getDashboard();
        return ResponseEntity.ok(ApiResponse.ok("Dashboard loaded successfully", dashboard));
    }
}
