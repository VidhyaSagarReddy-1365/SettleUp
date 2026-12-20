package com.settleup.settle.dto.response;

import com.settleup.settle.enums.NotificationType;

import java.time.LocalDateTime;

/**
 * Representation of an in-app notification returned to the recipient user.
 *
 * @param notificationId unique notification identifier
 * @param type           notification event type
 * @param title          short heading
 * @param message        notification body text
 * @param referenceId    related domain entity ID
 * @param read           whether the user has read the notification
 * @param createdAt      timestamp when created
 */
public record NotificationResponse(
        Long notificationId,
        NotificationType type,
        String title,
        String message,
        Long referenceId,
        boolean read,
        LocalDateTime createdAt
) {
}
