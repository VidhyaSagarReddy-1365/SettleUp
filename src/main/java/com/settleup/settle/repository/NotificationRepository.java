package com.settleup.settle.repository;

import com.settleup.settle.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
 * Spring Data JPA repository for {@link Notification} records.
 */
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    /**
     * Retrieves all notifications belonging to a user ordered newest first.
     *
     * @param userId recipient user ID
     * @return ordered notification list
     */
    List<Notification> findByUserIdOrderByCreatedAtDesc(Long userId);

    /**
     * Counts unread notifications for a user.
     *
     * @param userId recipient user ID
     * @return number of unread notifications
     */
    long countByUserIdAndIsReadFalse(Long userId);

    /**
     * Marks all unread notifications belonging to a user as read.
     *
     * @param userId recipient user ID
     * @return number of rows updated
     */
    @Modifying
    @Query("UPDATE Notification n SET n.isRead = true WHERE n.user.id = :userId AND n.isRead = false")
    int markAllAsReadByUserId(@Param("userId") Long userId);
}
