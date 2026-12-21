package com.settleup.settle.dto.request;

import com.settleup.settle.enums.SettlementAction;
import jakarta.validation.constraints.NotNull;

/**
 * Request payload for confirming or rejecting a pending settlement payment.
 *
 * @param action receiver's decision (CONFIRM or REJECT)
 */
public record RespondSettlementRequest(

        @NotNull(message = "Settlement action is required")
        SettlementAction action
) {
}
