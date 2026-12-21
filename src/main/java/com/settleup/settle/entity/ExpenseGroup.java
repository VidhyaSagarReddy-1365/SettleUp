package com.settleup.settle.entity;

import com.settleup.settle.enums.GroupCategory;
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
 * Represents a shared expense group stored in {@code expense_groups}.
 * Named {@code expense_groups} to avoid SQL reserved keyword conflicts with {@code groups}.
 */
@Entity
@Table(name = "expense_groups")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ExpenseGroup {

    /** Unique auto-generated group identifier. */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Human-readable group name. */
    @Column(name = "name", nullable = false, length = 100)
    private String name;

    /** Optional summary describing the purpose of the group. */
    @Column(name = "description", length = 500)
    private String description;

    /** Classification category of the group (e.g., TRIP, HOME). */
    @Enumerated(EnumType.STRING)
    @Column(name = "category", nullable = false, length = 30)
    private GroupCategory category;

    /** User who originally created the group. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    /** Timestamp when the group was created. */
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    /** Soft-archival flag preserving historical expenses and settlements. */
    @Column(name = "archived", nullable = false)
    @Builder.Default
    private boolean archived = false;

    /**
     * Initializes the creation timestamp before persisting a new group.
     */
    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }
}
