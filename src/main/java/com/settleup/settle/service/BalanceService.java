package com.settleup.settle.service;

import com.settleup.settle.dto.response.MemberBalanceResponse;
import com.settleup.settle.entity.Expense;
import com.settleup.settle.entity.ExpenseGroup;
import com.settleup.settle.entity.ExpenseSplit;
import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.entity.Settlement;
import com.settleup.settle.enums.SettlementStatus;
import com.settleup.settle.exception.ForbiddenException;
import com.settleup.settle.exception.ResourceNotFoundException;
import com.settleup.settle.repository.ExpenseRepository;
import com.settleup.settle.repository.GroupMemberRepository;
import com.settleup.settle.repository.GroupRepository;
import com.settleup.settle.repository.SettlementRepository;
import com.settleup.settle.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Dynamically calculates member balances within an {@link ExpenseGroup} from
 * non-deleted expenses, expense splits, and confirmed settlements.
 */
@Service
@RequiredArgsConstructor
public class BalanceService {

    private final GroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final ExpenseRepository expenseRepository;
    private final SettlementRepository settlementRepository;
    private final UserService userService;

    /**
     * Computes live balances for all active members of a group after verifying
     * the requesting user is an active member.
     *
     * @param groupId target group identifier
     * @return list of member balance breakdowns
     */
    @Transactional(readOnly = true)
    public List<MemberBalanceResponse> getGroupBalances(Long groupId) {
        Long currentUserId = userService.getCurrentUserId();
        ensureGroupExists(groupId);
        ensureActiveMembership(groupId, currentUserId);
        return calculateGroupBalancesInternal(groupId);
    }

    /**
     * Computes live balances for all active members (and any historical participants
     * with non-zero ledger activity) without repeating caller authorization.
     *
     * @param groupId target group identifier
     * @return ordered list of per-member balance entries
     */
    @Transactional(readOnly = true)
    public List<MemberBalanceResponse> calculateGroupBalancesInternal(Long groupId) {
        List<GroupMember> activeMembers = groupMemberRepository.findActiveMembersWithUser(groupId);
        List<Expense> expenses = expenseRepository.findActiveExpensesByGroupIdWithSplits(groupId);
        List<Settlement> confirmedSettlements =
                settlementRepository.findByGroupIdAndStatus(groupId, SettlementStatus.CONFIRMED);

        // Track totals per userId initialized for all active members
        Map<Long, MutableLedger> ledgers = new LinkedHashMap<>();
        for (GroupMember member : activeMembers) {
            ledgers.put(
                    member.getUser().getId(),
                    new MutableLedger(
                            member.getUser().getId(),
                            member.getUser().getName(),
                            member.getUser().getEmail()
                    )
            );
        }

        // Accumulate paid amounts and individual shares from non-deleted expenses
        for (Expense expense : expenses) {
            Long payerId = expense.getPaidBy().getId();
            MutableLedger payerLedger = ledgers.computeIfAbsent(
                    payerId,
                    id -> new MutableLedger(id, expense.getPaidBy().getName(), expense.getPaidBy().getEmail())
            );
            payerLedger.totalPaid = payerLedger.totalPaid.add(MoneyUtils.normalize(expense.getAmount()));

            for (ExpenseSplit split : expense.getSplits()) {
                Long participantId = split.getUser().getId();
                MutableLedger participantLedger = ledgers.computeIfAbsent(
                        participantId,
                        id -> new MutableLedger(id, split.getUser().getName(), split.getUser().getEmail())
                );
                participantLedger.totalShare = participantLedger.totalShare.add(MoneyUtils.normalize(split.getShareAmount()));
            }
        }

        // Accumulate confirmed settlements only (pending/rejected settlements do not alter balances)
        for (Settlement settlement : confirmedSettlements) {
            BigDecimal amount = MoneyUtils.normalize(settlement.getAmount());
            Long senderId = settlement.getSender().getId();
            Long receiverId = settlement.getReceiver().getId();

            MutableLedger senderLedger = ledgers.computeIfAbsent(
                    senderId,
                    id -> new MutableLedger(id, settlement.getSender().getName(), settlement.getSender().getEmail())
            );
            senderLedger.settlementsSent = senderLedger.settlementsSent.add(amount);

            MutableLedger receiverLedger = ledgers.computeIfAbsent(
                    receiverId,
                    id -> new MutableLedger(id, settlement.getReceiver().getName(), settlement.getReceiver().getEmail())
            );
            receiverLedger.settlementsReceived = receiverLedger.settlementsReceived.add(amount);
        }

        List<MemberBalanceResponse> responses = new ArrayList<>(ledgers.size());
        for (MutableLedger ledger : ledgers.values()) {
            BigDecimal net = ledger.totalPaid
                    .subtract(ledger.totalShare)
                    .add(ledger.settlementsSent)
                    .subtract(ledger.settlementsReceived);
            responses.add(new MemberBalanceResponse(
                    ledger.userId,
                    ledger.name,
                    ledger.email,
                    MoneyUtils.normalize(ledger.totalPaid),
                    MoneyUtils.normalize(ledger.totalShare),
                    MoneyUtils.normalize(ledger.settlementsSent),
                    MoneyUtils.normalize(ledger.settlementsReceived),
                    MoneyUtils.normalize(net)
            ));
        }
        return responses;
    }

    /**
     * Returns the live net balance for a specific user in a group.
     *
     * @param groupId target group identifier
     * @param userId  target user identifier
     * @return net balance (positive = owed money, negative = owes money, zero = settled)
     */
    @Transactional(readOnly = true)
    public BigDecimal getMemberNetBalance(Long groupId, Long userId) {
        return calculateGroupBalancesInternal(groupId).stream()
                .filter(entry -> entry.userId().equals(userId))
                .map(MemberBalanceResponse::netBalance)
                .findFirst()
                .orElse(MoneyUtils.ZERO);
    }

    /**
     * Verifies a group exists and returns it.
     */
    private ExpenseGroup ensureGroupExists(Long groupId) {
        return groupRepository.findById(groupId)
                .orElseThrow(() -> new ResourceNotFoundException("Group not found"));
    }

    /**
     * Verifies that the specified user holds an active membership in the group.
     */
    private void ensureActiveMembership(Long groupId, Long userId) {
        if (!groupMemberRepository.existsByGroupIdAndUserIdAndActiveTrue(groupId, userId)) {
            throw new ForbiddenException("You are not an active member of this group");
        }
    }

    /**
     * Internal mutable accumulator used while aggregating expenses and settlements per member.
     */
    private static final class MutableLedger {
        private final Long userId;
        private final String name;
        private final String email;
        private BigDecimal totalPaid = MoneyUtils.ZERO;
        private BigDecimal totalShare = MoneyUtils.ZERO;
        private BigDecimal settlementsSent = MoneyUtils.ZERO;
        private BigDecimal settlementsReceived = MoneyUtils.ZERO;

        private MutableLedger(Long userId, String name, String email) {
            this.userId = userId;
            this.name = name;
            this.email = email;
        }
    }
}
