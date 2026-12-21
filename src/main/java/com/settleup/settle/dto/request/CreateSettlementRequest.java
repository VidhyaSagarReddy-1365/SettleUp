package com.settleup.settle.dto.request;

import com.settleup.settle.enums.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Request payload for recording a settlement payment from the authenticated sender
 * to another active group member.
 *
 * @param receiverId    user ID of the creditor receiving payment
 * @param amount        positive settlement amount (supports partial settlements)
 * @param paymentMethod payment channel used (UPI, CASH, BANK_TRANSFER, CARD, OTHER)
 * @param note          optional payment reference or memo
 */
public record CreateSettlementRequest(

        @NotNull(message = "Receiver user ID is required")
        Long receiverId,

        @NotNull(message = "Settlement amount is required")
        @DecimalMin(value = "0.01", message = "Settlement amount must be greater than zero")
        BigDecimal amount,

        @NotNull(message = "Payment method is required")
        PaymentMethod paymentMethod,

        @Size(max = 500, message = "Note cannot exceed 500 characters")
        String note
) {
}
