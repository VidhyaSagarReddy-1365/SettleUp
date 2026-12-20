package com.settleup.settle.dto.response;

import com.settleup.settle.enums.PaymentMethod;
import com.settleup.settle.enums.SettlementStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Detailed view of a settlement payment between two members of an expense group.
 *
 * @param settlementId  unique settlement identifier
 * @param groupId       parent group identifier
 * @param groupName     parent group display name
 * @param senderId      user ID of the member who paid
 * @param senderName    display name of the sender
 * @param senderEmail   email of the sender
 * @param receiverId    user ID of the member receiving payment
 * @param receiverName  display name of the receiver
 * @param receiverEmail email of the receiver
 * @param amount        settlement monetary amount
 * @param paymentMethod payment channel used
 * @param status        lifecycle status (PENDING, CONFIRMED, REJECTED)
 * @param note          optional memo or transaction reference
 * @param createdAt     timestamp when recorded
 * @param confirmedAt   timestamp when confirmed or rejected (null if pending)
 */
public record SettlementResponse(
        Long settlementId,
        Long groupId,
        String groupName,
        Long senderId,
        String senderName,
        String senderEmail,
        Long receiverId,
        String receiverName,
        String receiverEmail,
        BigDecimal amount,
        PaymentMethod paymentMethod,
        SettlementStatus status,
        String note,
        LocalDateTime createdAt,
        LocalDateTime confirmedAt
) {
}
