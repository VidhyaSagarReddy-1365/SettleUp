package com.settleup.settle.repository;

import com.settleup.settle.entity.ExpenseSplit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
 * Spring Data JPA repository for {@link ExpenseSplit} participant share records.
 */
public interface ExpenseSplitRepository extends JpaRepository<ExpenseSplit, Long> {

    /**
     * Fetches all active (non-deleted) splits for a given user across specified active groups,
     * along with parent expense metadata for category breakdowns.
     *
     * @param userId   user identifier
     * @param groupIds active group IDs
     * @return list of expense splits belonging to non-deleted expenses
     */
    @Query("SELECT s FROM ExpenseSplit s JOIN FETCH s.expense e WHERE s.user.id = :userId AND e.group.id IN :groupIds AND e.deleted = false")
    List<ExpenseSplit> findActiveSplitsForUserInGroups(@Param("userId") Long userId, @Param("groupIds") List<Long> groupIds);
}
