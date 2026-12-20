package com.settleup.settle.entity;

import com.settleup.settle.enums.NotificationType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Represents an in-app notification delivered to a {@link User}.
 */
@Entity
@Table(name = "notifications")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification {

    /** Unique notification identifier. */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Recipient user who owns this notification. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    /** Event category triggering the notification. */
    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 50)
    private NotificationType type;

    /** Short notification heading shown in the UI. */
    @Column(name = "title", nullable = false, length = 150)
    private String title;

    /** Descriptive notification body text. */
    @Column(name = "message", nullable = false, length = 500)
    private String message;

    /** Identifier of the related domain entity (group, invitation, expense, or settlement). */
    @Column(name = "reference_id")
    private Long referenceId;

    /** Whether the recipient has marked this notification as read. */
    @Column(name = "is_read", nullable = false)
    @Builder.Default
    private boolean isRead = false;

    /** Timestamp when the notification was generated. */
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    /**
     * Populates the creation timestamp prior to persisting a notification.
     */
    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }
}
