package com.settleup.settle.repository;

import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.enums.GroupRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 * Spring Data JPA repository for {@link GroupMember} records.
 */
public interface GroupMemberRepository extends JpaRepository<GroupMember, Long> {

    /**
     * Retrieves any membership record (active or inactive) for a user in a group.
     *
     * @param groupId group identifier
     * @param userId  user identifier
     * @return optional membership record
     */
    Optional<GroupMember> findByGroupIdAndUserId(Long groupId, Long userId);

    /**
     * Retrieves an active membership record for a user in a group.
     *
     * @param groupId group identifier
     * @param userId  user identifier
     * @return optional active membership
     */
    Optional<GroupMember> findByGroupIdAndUserIdAndActiveTrue(Long groupId, Long userId);

    /**
     * Checks whether a user is currently an active member of a group.
     *
     * @param groupId group identifier
     * @param userId  user identifier
     * @return {@code true} if active membership exists
     */
    boolean existsByGroupIdAndUserIdAndActiveTrue(Long groupId, Long userId);

    /**
     * Fetches all active memberships for a group with user details eagerly loaded.
     *
     * @param groupId group identifier
     * @return ordered list of active members
     */
    @Query("SELECT gm FROM GroupMember gm JOIN FETCH gm.user WHERE gm.group.id = :groupId AND gm.active = true ORDER BY gm.joinedAt ASC")
    List<GroupMember> findActiveMembersWithUser(@Param("groupId") Long groupId);

    /**
     * Fetches all active memberships for a user in non-archived groups.
     *
     * @param userId user identifier
     * @return list of active memberships with group details
     */
    @Query("SELECT gm FROM GroupMember gm JOIN FETCH gm.group g WHERE gm.user.id = :userId AND gm.active = true AND g.archived = false ORDER BY g.createdAt DESC")
    List<GroupMember> findActiveMembershipsForUser(@Param("userId") Long userId);

    /**
     * Counts active members in a group.
     *
     * @param groupId group identifier
     * @return active member count
     */
    long countByGroupIdAndActiveTrue(Long groupId);

    /**
     * Counts active members holding a specific role (e.g., ADMIN) in a group.
     *
     * @param groupId group identifier
     * @param role    target role
     * @return count of matching active members
     */
    long countByGroupIdAndRoleAndActiveTrue(Long groupId, GroupRole role);
}
