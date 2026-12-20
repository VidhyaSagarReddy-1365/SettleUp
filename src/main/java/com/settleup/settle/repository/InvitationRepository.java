package com.settleup.settle.repository;

import com.settleup.settle.entity.GroupInvitation;
import com.settleup.settle.enums.InvitationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 * Spring Data JPA repository for {@link GroupInvitation} records.
 */
public interface InvitationRepository extends JpaRepository<GroupInvitation, Long> {

    /**
     * Checks whether a pending invitation already exists for the specified group and user.
     *
     * @param groupId       target group ID
     * @param invitedUserId target user ID
     * @param status        expected status (typically PENDING)
     * @return {@code true} if a matching invitation exists
     */
    boolean existsByGroupIdAndInvitedUserIdAndStatus(Long groupId, Long invitedUserId, InvitationStatus status);

    /**
     * Loads an invitation with its group, sender, and recipient eagerly fetched.
     *
     * @param invitationId invitation ID
     * @return optional detailed invitation
     */
    @Query("SELECT i FROM GroupInvitation i JOIN FETCH i.group JOIN FETCH i.invitedBy JOIN FETCH i.invitedUser WHERE i.id = :invitationId")
    Optional<GroupInvitation> findDetailedById(@Param("invitationId") Long invitationId);

    /**
     * Lists all invitations belonging to a group ordered newest first.
     *
     * @param groupId group identifier
     * @return list of group invitations
     */
    @Query("SELECT i FROM GroupInvitation i JOIN FETCH i.group JOIN FETCH i.invitedBy JOIN FETCH i.invitedUser WHERE i.group.id = :groupId ORDER BY i.createdAt DESC")
    List<GroupInvitation> findAllByGroupIdDetailed(@Param("groupId") Long groupId);

    /**
     * Lists all invitations received by a user ordered newest first.
     *
     * @param userId recipient user ID
     * @return list of received invitations
     */
    @Query("SELECT i FROM GroupInvitation i JOIN FETCH i.group JOIN FETCH i.invitedBy JOIN FETCH i.invitedUser WHERE i.invitedUser.id = :userId ORDER BY i.createdAt DESC")
    List<GroupInvitation> findAllReceivedByUserId(@Param("userId") Long userId);

    /**
     * Counts invitations with a given status in a group.
     *
     * @param groupId group identifier
     * @param status  status filter (e.g., PENDING)
     * @return number of matching invitations
     */
    long countByGroupIdAndStatus(Long groupId, InvitationStatus status);

    /**
     * Counts invitations with a given status received by a user.
     *
     * @param invitedUserId recipient user ID
     * @param status        status filter (e.g., PENDING)
     * @return number of matching invitations
     */
    long countByInvitedUserIdAndStatus(Long invitedUserId, InvitationStatus status);
}
