package com.settleup.settle.dto.request;

import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.enums.SplitType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Request payload for recording a new shared expense inside an expense group.
 *
 * @param title        short expense title
 * @param description  optional detailed notes
 * @param amount       positive total expense amount (2 decimal precision)
 * @param category     expense category for filtering and analytics
 * @param paidByUserId active group member who paid for the expense
 * @param splitType    splitting strategy (EQUAL, EXACT, or PERCENTAGE)
 * @param expenseDate  calendar date when the expense occurred
 * @param splits       participant share specifications
 */
public record CreateExpenseRequest(

        @NotBlank(message = "Expense title is required")
        @Size(max = 150, message = "Expense title cannot exceed 150 characters")
        String title,

        @Size(max = 500, message = "Expense description cannot exceed 500 characters")
        String description,

        @NotNull(message = "Expense amount is required")
        @DecimalMin(value = "0.01", message = "Expense amount must be greater than zero")
        BigDecimal amount,

        @NotNull(message = "Expense category is required")
        ExpenseCategory category,

        @NotNull(message = "Payer user ID is required")
        Long paidByUserId,

        @NotNull(message = "Split type is required")
        SplitType splitType,

        @NotNull(message = "Expense date is required")
        LocalDate expenseDate,

        @NotEmpty(message = "At least one participant split is required")
        List<@Valid ExpenseSplitRequest> splits
) {
}
