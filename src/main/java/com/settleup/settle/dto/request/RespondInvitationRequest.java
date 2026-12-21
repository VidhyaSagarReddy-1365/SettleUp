package com.settleup.settle.dto.request;

import com.settleup.settle.enums.InvitationAction;
import jakarta.validation.constraints.NotNull;

/**
 * Request payload for accepting or rejecting a pending group invitation.
 *
 * @param action action chosen by the invited user (ACCEPT or REJECT)
 */
public record RespondInvitationRequest(

        @NotNull(message = "Invitation action is required")
        InvitationAction action
) {
}
