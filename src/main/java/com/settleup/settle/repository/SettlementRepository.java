package com.settleup.settle.repository;

import com.settleup.settle.entity.Settlement;
import com.settleup.settle.enums.SettlementStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 * Spring Data JPA repository for {@link Settlement} payment records.
 */
public interface SettlementRepository extends JpaRepository<Settlement, Long> {

    /**
     * Loads a settlement with pessimistic write lock during confirmation or rejection
     * to prevent duplicate state transitions.
     *
     * @param settlementId settlement identifier
     * @return optional locked settlement
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Settlement s WHERE s.id = :settlementId")
    Optional<Settlement> findByIdForUpdate(@Param("settlementId") Long settlementId);

    /**
     * Lists all settlements in a group ordered newest first with sender and receiver loaded.
     *
     * @param groupId group identifier
     * @return list of group settlements
     */
    @Query("SELECT s FROM Settlement s JOIN FETCH s.sender JOIN FETCH s.receiver WHERE s.group.id = :groupId ORDER BY s.createdAt DESC")
    List<Settlement> findAllByGroupIdDetailed(@Param("groupId") Long groupId);

    /**
     * Finds settlements in a group matching a specific status (e.g., CONFIRMED or PENDING).
     *
     * @param groupId group identifier
     * @param status  settlement status
     * @return matching settlements
     */
    @Query("SELECT s FROM Settlement s JOIN FETCH s.sender JOIN FETCH s.receiver WHERE s.group.id = :groupId AND s.status = :status")
    List<Settlement> findByGroupIdAndStatus(@Param("groupId") Long groupId, @Param("status") SettlementStatus status);

    /**
     * Checks whether a user has any settlement in a specific status within a group
     * (either as sender or receiver). Used to block leaving/removal while settlements are pending.
     *
     * @param groupId group identifier
     * @param userId  user identifier
     * @param status  settlement status (typically PENDING)
     * @return {@code true} if at least one matching settlement exists
     */
    @Query("SELECT CASE WHEN COUNT(s) > 0 THEN true ELSE false END FROM Settlement s "
            + "WHERE s.group.id = :groupId AND s.status = :status AND (s.sender.id = :userId OR s.receiver.id = :userId)")
    boolean existsPendingForUserInGroup(@Param("groupId") Long groupId, @Param("userId") Long userId, @Param("status") SettlementStatus status);

    /**
     * Checks whether any settlement exists in a group with the specified status.
     *
     * @param groupId group identifier
     * @param status  settlement status
     * @return {@code true} if any matching settlement exists
     */
    boolean existsByGroupIdAndStatus(Long groupId, SettlementStatus status);

    /**
     * Fetches recent settlements across active groups for dashboard activity feeds.
     *
     * @param groupIds list of active group IDs
     * @return ordered list of settlements
     */
    @Query("SELECT s FROM Settlement s JOIN FETCH s.group JOIN FETCH s.sender JOIN FETCH s.receiver WHERE s.group.id IN :groupIds ORDER BY s.createdAt DESC")
    List<Settlement> findRecentByGroupIds(@Param("groupIds") List<Long> groupIds);
}
