package com.settleup.settle.controller;

import com.settleup.settle.dto.response.ApiResponse;
import com.settleup.settle.dto.response.NotificationResponse;
import com.settleup.settle.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Protected REST endpoints for viewing and marking in-app notifications as read
 * for the authenticated user under {@code /api/v1/notifications}.
 */
@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    /** Service managing notification queries and ownership-checked read transitions. */
    private final NotificationService notificationService;

    /**
     * Retrieves all notifications belonging to the authenticated user ordered newest first.
     *
     * @return HTTP 200 OK with list of notifications
     */
    @GetMapping
    public ResponseEntity<ApiResponse<List<NotificationResponse>>> getMyNotifications() {
        List<NotificationResponse> notifications = notificationService.getMyNotifications();
        return ResponseEntity.ok(ApiResponse.ok("Notifications fetched successfully", notifications));
    }

    /**
     * Marks a single notification owned by the authenticated user as read.
     *
     * @param notificationId notification identifier
     * @return HTTP 200 OK with the updated notification
     */
    @PatchMapping("/{notificationId}/read")
    public ResponseEntity<ApiResponse<NotificationResponse>> markAsRead(@PathVariable Long notificationId) {
        NotificationResponse updated = notificationService.markAsRead(notificationId);
        return ResponseEntity.ok(ApiResponse.ok("Notification marked as read", updated));
    }

    /**
     * Marks all unread notifications belonging to the authenticated user as read.
     *
     * @return HTTP 200 OK with count of notifications marked as read
     */
    @PatchMapping("/read-all")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> markAllAsRead() {
        int updatedCount = notificationService.markAllAsRead();
        return ResponseEntity.ok(
                ApiResponse.ok("All notifications marked as read", Map.of("updatedCount", updatedCount))
        );
    }
}
