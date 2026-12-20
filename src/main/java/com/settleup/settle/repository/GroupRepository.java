package com.settleup.settle.repository;

import com.settleup.settle.entity.ExpenseGroup;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

/**
 * Spring Data JPA repository for {@link ExpenseGroup} entities.
 */
public interface GroupRepository extends JpaRepository<ExpenseGroup, Long> {

    /**
     * Acquires a pessimistic write lock on the group row to serialize concurrent
     * settlement creation/confirmation and membership mutations.
     *
     * @param groupId target group identifier
     * @return optional locked group entity
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM ExpenseGroup g WHERE g.id = :groupId")
    Optional<ExpenseGroup> findByIdForUpdate(@Param("groupId") Long groupId);
}
