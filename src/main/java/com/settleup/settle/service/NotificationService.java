package com.settleup.settle.service;

import com.settleup.settle.dto.response.NotificationResponse;
import com.settleup.settle.entity.Notification;
import com.settleup.settle.entity.User;
import com.settleup.settle.enums.NotificationType;
import com.settleup.settle.exception.ForbiddenException;
import com.settleup.settle.exception.ResourceNotFoundException;
import com.settleup.settle.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Manages creation, retrieval, access control, and read-state transitions for user notifications.
 */
@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserService userService;

    /**
     * Persists a new in-app notification for the specified recipient user.
     *
     * @param recipient   target user receiving the notification
     * @param type        event type
     * @param title       short heading
     * @param message     descriptive body
     * @param referenceId optional ID of the related entity (group, invitation, expense, or settlement)
     */
    @Transactional
    public void notifyUser(
            User recipient,
            NotificationType type,
            String title,
            String message,
            Long referenceId
    ) {
        Notification notification = Notification.builder()
                .user(recipient)
                .type(type)
                .title(title)
                .message(message)
                .referenceId(referenceId)
                .isRead(false)
                .build();
        notificationRepository.save(notification);
    }

    /**
     * Retrieves all notifications for the currently authenticated user ordered newest first.
     *
     * @return list of notification DTOs
     */
    @Transactional(readOnly = true)
    public List<NotificationResponse> getMyNotifications() {
        Long currentUserId = userService.getCurrentUserId();
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(currentUserId)
                .stream()
                .map(NotificationService::toResponse)
                .toList();
    }

    /**
     * Marks a single notification as read after verifying ownership by the logged-in user.
     *
     * @param notificationId notification primary key
     * @return updated notification DTO
     */
    @Transactional
    public NotificationResponse markAsRead(Long notificationId) {
        Long currentUserId = userService.getCurrentUserId();
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));

        if (!notification.getUser().getId().equals(currentUserId)) {
            throw new ForbiddenException("You cannot modify another user's notification");
        }

        notification.setRead(true);
        return toResponse(notificationRepository.save(notification));
    }

    /**
     * Marks all unread notifications belonging to the authenticated user as read.
     *
     * @return count of notifications updated
     */
    @Transactional
    public int markAllAsRead() {
        Long currentUserId = userService.getCurrentUserId();
        return notificationRepository.markAllAsReadByUserId(currentUserId);
    }

    /**
     * Maps a {@link Notification} entity to a {@link NotificationResponse}.
     *
     * @param n persisted notification
     * @return response DTO
     */
    public static NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getType(),
                n.getTitle(),
                n.getMessage(),
                n.getReferenceId(),
                n.isRead(),
                n.getCreatedAt()
        );
    }
}
