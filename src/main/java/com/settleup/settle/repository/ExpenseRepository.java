package com.settleup.settle.repository;

import com.settleup.settle.entity.Expense;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * Spring Data JPA repository for {@link Expense} entities.
 */
public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    /**
     * Lists all non-deleted expenses in a group with payer, creator, and splits pre-fetched.
     *
     * @param groupId group identifier
     * @return expenses sorted by expense date and creation time descending
     */
    @Query("SELECT DISTINCT e FROM Expense e "
            + "JOIN FETCH e.paidBy "
            + "JOIN FETCH e.createdBy "
            + "LEFT JOIN FETCH e.splits s "
            + "LEFT JOIN FETCH s.user "
            + "WHERE e.group.id = :groupId AND e.deleted = false "
            + "ORDER BY e.expenseDate DESC, e.createdAt DESC")
    List<Expense> findActiveExpensesByGroupIdWithSplits(@Param("groupId") Long groupId);

    /**
     * Loads a single non-deleted expense within a group including splits and user info.
     *
     * @param expenseId expense identifier
     * @param groupId   group identifier
     * @return optional expense
     */
    @Query("SELECT DISTINCT e FROM Expense e "
            + "JOIN FETCH e.paidBy "
            + "JOIN FETCH e.createdBy "
            + "LEFT JOIN FETCH e.splits s "
            + "LEFT JOIN FETCH s.user "
            + "WHERE e.id = :expenseId AND e.group.id = :groupId AND e.deleted = false")
    Optional<Expense> findActiveByIdAndGroupIdWithSplits(@Param("expenseId") Long expenseId, @Param("groupId") Long groupId);

    /**
     * Loads a single non-deleted expense by ID with group, payer, creator, and splits pre-fetched.
     *
     * @param expenseId expense identifier
     * @return optional active expense
     */
    @Query("SELECT DISTINCT e FROM Expense e "
            + "JOIN FETCH e.group "
            + "JOIN FETCH e.paidBy "
            + "JOIN FETCH e.createdBy "
            + "LEFT JOIN FETCH e.splits s "
            + "LEFT JOIN FETCH s.user "
            + "WHERE e.id = :expenseId AND e.deleted = false")
    Optional<Expense> findActiveByIdWithSplits(@Param("expenseId") Long expenseId);

    /**
     * Lists non-deleted expenses across multiple active groups with group, payer, and splits pre-fetched.
     *
     * @param groupIds list of active group IDs
     * @return expenses ordered by expense date and creation time descending
     */
    @Query("SELECT DISTINCT e FROM Expense e "
            + "JOIN FETCH e.group "
            + "JOIN FETCH e.paidBy "
            + "JOIN FETCH e.createdBy "
            + "LEFT JOIN FETCH e.splits s "
            + "LEFT JOIN FETCH s.user "
            + "WHERE e.group.id IN :groupIds AND e.deleted = false "
            + "ORDER BY e.expenseDate DESC, e.createdAt DESC")
    List<Expense> findActiveExpensesByGroupIdsWithSplits(@Param("groupIds") List<Long> groupIds);

    /**
     * Computes the total non-deleted expense spend for a group.
     *
     * @param groupId group identifier
     * @return sum of non-deleted expense amounts (zero when none)
     */
    @Query("SELECT COALESCE(SUM(e.amount), 0) FROM Expense e WHERE e.group.id = :groupId AND e.deleted = false")
    BigDecimal sumActiveAmountByGroupId(@Param("groupId") Long groupId);

    /**
     * Counts non-deleted expenses in a group.
     *
     * @param groupId group identifier
     * @return count of active expenses
     */
    long countByGroupIdAndDeletedFalse(Long groupId);

    /**
     * Fetches recent non-deleted expenses across a set of groups for dashboard activity feeds.
     *
     * @param groupIds list of active group IDs the user belongs to
     * @return ordered list of recent expenses
     */
    @Query("SELECT e FROM Expense e JOIN FETCH e.group JOIN FETCH e.paidBy WHERE e.group.id IN :groupIds AND e.deleted = false ORDER BY e.createdAt DESC")
    List<Expense> findRecentByGroupIds(@Param("groupIds") List<Long> groupIds);

    /**
     * Sums all non-deleted expenses paid by a user across a list of active groups.
     *
     * @param userId   user identifier
     * @param groupIds list of active group IDs
     * @return total amount paid by the user
     */
    @Query("SELECT COALESCE(SUM(e.amount), 0) FROM Expense e WHERE e.paidBy.id = :userId AND e.group.id IN :groupIds AND e.deleted = false")
    BigDecimal sumPaidByUserInGroups(@Param("userId") Long userId, @Param("groupIds") List<Long> groupIds);
}
