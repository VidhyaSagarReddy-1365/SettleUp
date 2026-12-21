package com.settleup.settle.service;

import com.settleup.settle.dto.response.DebtSimplificationResponse;
import com.settleup.settle.dto.response.MemberBalanceResponse;
import com.settleup.settle.dto.response.SimplifiedDebtResponse;
import com.settleup.settle.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.Set;

/**
 * Generates read-only debt simplification plans from live group balances.
 * Uses exact backtracking with pruning (plus exact-pair preprocessing) for small groups
 * to guarantee the minimum number of transactions, and falls back to a deterministic
 * greedy priority-queue algorithm for larger groups or when the search budget is exceeded.
 */
@Service
@RequiredArgsConstructor
public class DebtSimplificationService {

    /** Maximum number of non-zero balance members eligible for exact backtracking search. */
    static final int MAX_EXACT_PARTICIPANTS = 12;

    /** Hard cap on recursive search nodes to guarantee bounded response latency. */
    private static final int MAX_SEARCH_NODES = 250_000;

    /** Multiplier converting 2-decimal currency values into integer paise/cents. */
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final BalanceService balanceService;

    /**
     * Computes a suggested debt simplification plan for a group without modifying balances
     * or creating settlement records.
     *
     * @param groupId target group identifier
     * @return debt simplification response including optimality flag and suggested transactions
     */
    @Transactional(readOnly = true)
    public DebtSimplificationResponse simplifyGroupDebts(Long groupId) {
        List<MemberBalanceResponse> balances = balanceService.getGroupBalances(groupId);
        return simplifyBalances(groupId, balances);
    }

    /**
     * Simplifies a list of member balances into minimal debtor-to-creditor transactions.
     * Separated from persistence lookup so the algorithm can be unit-tested directly.
     *
     * @param groupId  group identifier for response metadata
     * @param balances live per-member balance entries
     * @return simplification plan with {@code guaranteedOptimal} indicator
     */
    public DebtSimplificationResponse simplifyBalances(Long groupId, List<MemberBalanceResponse> balances) {
        List<MemberAccount> creditors = new ArrayList<>();
        List<MemberAccount> debtors = new ArrayList<>();

        for (MemberBalanceResponse entry : balances) {
            long netPaise = toPaise(entry.netBalance());
            if (netPaise > 0) {
                creditors.add(new MemberAccount(entry.userId(), entry.name(), entry.email(), netPaise));
            } else if (netPaise < 0) {
                debtors.add(new MemberAccount(entry.userId(), entry.name(), entry.email(), -netPaise));
            }
        }

        if (creditors.isEmpty() || debtors.isEmpty()) {
            return new DebtSimplificationResponse(groupId, true, 0, List.of());
        }

        // Sort descending by amount, then ascending by userId for deterministic execution.
        Comparator<MemberAccount> deterministicOrder = Comparator
                .comparingLong(MemberAccount::amountPaise).reversed()
                .thenComparingLong(MemberAccount::userId);
        creditors.sort(deterministicOrder);
        debtors.sort(deterministicOrder);

        // Pre-match exact opposite pairs (debtor == creditor); every such pair is provably optimal.
        List<PaiseTransfer> exactPairTransfers = new ArrayList<>();
        List<MemberAccount> remainingDebtors = new ArrayList<>();
        List<MemberAccount> remainingCreditors = new ArrayList<>(creditors);

        for (MemberAccount debtor : debtors) {
            int matchIdx = findExactMatchIndex(remainingCreditors, debtor.amountPaise());
            if (matchIdx >= 0) {
                MemberAccount creditor = remainingCreditors.remove(matchIdx);
                exactPairTransfers.add(new PaiseTransfer(debtor, creditor, debtor.amountPaise()));
            } else {
                remainingDebtors.add(debtor);
            }
        }

        if (remainingDebtors.isEmpty() || remainingCreditors.isEmpty()) {
            List<SimplifiedDebtResponse> txs = toResponses(exactPairTransfers);
            return new DebtSimplificationResponse(groupId, true, txs.size(), txs);
        }

        int totalRemaining = remainingDebtors.size() + remainingCreditors.size();
        if (totalRemaining <= MAX_EXACT_PARTICIPANTS) {
            ExactSearchResult exactResult = runExactBacktracking(remainingDebtors, remainingCreditors);
            if (exactResult.completedWithinBudget()) {
                List<PaiseTransfer> allTransfers = new ArrayList<>(exactPairTransfers);
                allTransfers.addAll(exactResult.transfers());
                List<SimplifiedDebtResponse> txs = toResponses(allTransfers);
                return new DebtSimplificationResponse(groupId, true, txs.size(), txs);
            }
        }

        // Fast greedy priority-queue fallback for large groups or search budget exhaustion.
        List<PaiseTransfer> greedyTransfers = runGreedyPriorityQueue(remainingDebtors, remainingCreditors);
        List<PaiseTransfer> allTransfers = new ArrayList<>(exactPairTransfers);
        allTransfers.addAll(greedyTransfers);
        List<SimplifiedDebtResponse> txs = toResponses(allTransfers);
        return new DebtSimplificationResponse(groupId, false, txs.size(), txs);
    }

    /**
     * Searches for the minimum-transaction settlement plan using backtracking with
     * lower-bound pruning (`max(remainingDebtors, remainingCreditors)`) and duplicate-value skipping.
     */
    private ExactSearchResult runExactBacktracking(List<MemberAccount> debtors, List<MemberAccount> creditors) {
        int dCount = debtors.size();
        int cCount = creditors.size();

        long[] dAmounts = new long[dCount];
        for (int i = 0; i < dCount; i++) {
            dAmounts[i] = debtors.get(i).amountPaise();
        }
        long[] cAmounts = new long[cCount];
        for (int i = 0; i < cCount; i++) {
            cAmounts[i] = creditors.get(i).amountPaise();
        }

        // Seed upper bound with the greedy solution so branches worse than greedy prune immediately.
        List<PaiseTransfer> greedySeed = runGreedyPriorityQueue(debtors, creditors);
        BacktrackState state = new BacktrackState(debtors, creditors, dAmounts, cAmounts, greedySeed);

        backtrack(state, 0, 0, new ArrayList<>());
        return new ExactSearchResult(!state.budgetExceeded, state.bestTransfers);
    }

    /**
     * Recursive DFS settling debtor {@code debtorIdx} against creditors starting at {@code minCreditorIdx}.
     * Advancing {@code minCreditorIdx} while on the same debtor eliminates symmetric permutations.
     */
    private void backtrack(
            BacktrackState state,
            int debtorIdx,
            int minCreditorIdx,
            List<PaiseTransfer> currentPath
    ) {
        if (state.budgetExceeded) {
            return;
        }
        if (++state.visitedNodes > MAX_SEARCH_NODES) {
            state.budgetExceeded = true;
            return;
        }

        // Advance past any debtors whose debt has already been completely settled.
        while (debtorIdx < state.dAmounts.length && state.dAmounts[debtorIdx] == 0) {
            debtorIdx++;
            minCreditorIdx = 0;
        }

        if (debtorIdx == state.dAmounts.length) {
            if (currentPath.size() < state.bestTransfers.size()) {
                state.bestTransfers = new ArrayList<>(currentPath);
            }
            return;
        }

        // Admissible lower bound: each payment settles at most one debtor or one creditor unless exact match.
        int remainingDebtors = 0;
        for (int i = debtorIdx; i < state.dAmounts.length; i++) {
            if (state.dAmounts[i] > 0) {
                remainingDebtors++;
            }
        }
        int remainingCreditors = 0;
        for (long cAmt : state.cAmounts) {
            if (cAmt > 0) {
                remainingCreditors++;
            }
        }
        int lowerBound = Math.max(remainingDebtors, remainingCreditors);
        if (currentPath.size() + lowerBound >= state.bestTransfers.size()) {
            return;
        }

        long debt = state.dAmounts[debtorIdx];
        Set<Long> triedCreditorAmounts = new HashSet<>();

        for (int cIdx = minCreditorIdx; cIdx < state.cAmounts.length; cIdx++) {
            long credit = state.cAmounts[cIdx];
            if (credit == 0 || !triedCreditorAmounts.add(credit)) {
                continue;
            }

            long transfer = Math.min(debt, credit);
            state.dAmounts[debtorIdx] -= transfer;
            state.cAmounts[cIdx] -= transfer;
            currentPath.add(new PaiseTransfer(state.debtors.get(debtorIdx), state.creditors.get(cIdx), transfer));

            if (state.dAmounts[debtorIdx] == 0) {
                backtrack(state, debtorIdx + 1, 0, currentPath);
            } else {
                backtrack(state, debtorIdx, cIdx + 1, currentPath);
            }

            currentPath.remove(currentPath.size() - 1);
            state.dAmounts[debtorIdx] += transfer;
            state.cAmounts[cIdx] += transfer;

            // If this payment settled both debtor and creditor identically, no other split for this debtor beats it.
            if (debt == credit) {
                break;
            }
        }
    }

    /**
     * Greedy max-heap heuristic repeatedly matching the largest remaining debtor with
     * the largest remaining creditor. Runs in O((D + C) log(D + C)) time.
     */
    private List<PaiseTransfer> runGreedyPriorityQueue(
            List<MemberAccount> debtors,
            List<MemberAccount> creditors
    ) {
        Comparator<MemberAccount> maxHeapOrder = Comparator
                .comparingLong(MemberAccount::amountPaise).reversed()
                .thenComparingLong(MemberAccount::userId);

        PriorityQueue<MemberAccount> debtorQueue = new PriorityQueue<>(maxHeapOrder);
        PriorityQueue<MemberAccount> creditorQueue = new PriorityQueue<>(maxHeapOrder);

        debtorQueue.addAll(debtors);
        creditorQueue.addAll(creditors);

        List<PaiseTransfer> transfers = new ArrayList<>();
        while (!debtorQueue.isEmpty() && !creditorQueue.isEmpty()) {
            MemberAccount debtor = debtorQueue.poll();
            MemberAccount creditor = creditorQueue.poll();

            long payment = Math.min(debtor.amountPaise(), creditor.amountPaise());
            transfers.add(new PaiseTransfer(debtor, creditor, payment));

            long remainingDebt = debtor.amountPaise() - payment;
            long remainingCredit = creditor.amountPaise() - payment;

            if (remainingDebt > 0) {
                debtorQueue.add(debtor.withAmount(remainingDebt));
            }
            if (remainingCredit > 0) {
                creditorQueue.add(creditor.withAmount(remainingCredit));
            }
        }
        return transfers;
    }

    private static int findExactMatchIndex(List<MemberAccount> creditors, long targetAmountPaise) {
        for (int i = 0; i < creditors.size(); i++) {
            if (creditors.get(i).amountPaise() == targetAmountPaise) {
                return i;
            }
        }
        return -1;
    }

    private static long toPaise(BigDecimal amount) {
        return MoneyUtils.normalize(amount).multiply(HUNDRED).longValueExact();
    }

    private static List<SimplifiedDebtResponse> toResponses(List<PaiseTransfer> transfers) {
        // Combine any accidental parallel edges between the same debtor and creditor, though exact/greedy avoid them.
        Map<String, PaiseTransfer> merged = new HashMap<>();
        List<String> insertionOrder = new ArrayList<>();

        for (PaiseTransfer tx : transfers) {
            String key = tx.from().userId() + "->" + tx.to().userId();
            if (merged.containsKey(key)) {
                PaiseTransfer existing = merged.get(key);
                merged.put(key, new PaiseTransfer(tx.from(), tx.to(), existing.amountPaise() + tx.amountPaise()));
            } else {
                merged.put(key, tx);
                insertionOrder.add(key);
            }
        }

        List<SimplifiedDebtResponse> result = new ArrayList<>(insertionOrder.size());
        for (String key : insertionOrder) {
            PaiseTransfer tx = merged.get(key);
            result.add(new SimplifiedDebtResponse(
                    tx.from().userId(),
                    tx.from().name(),
                    tx.from().email(),
                    tx.to().userId(),
                    tx.to().name(),
                    tx.to().email(),
                    BigDecimal.valueOf(tx.amountPaise(), MoneyUtils.SCALE)
            ));
        }
        return result;
    }

    /** Immutable participant account snapshot expressed in integer minor units (paise). */
    private record MemberAccount(Long userId, String name, String email, long amountPaise) {
        private MemberAccount withAmount(long updatedAmountPaise) {
            return new MemberAccount(userId, name, email, updatedAmountPaise);
        }
    }

    /** Internal representation of a directed payment in paise. */
    private record PaiseTransfer(MemberAccount from, MemberAccount to, long amountPaise) {
    }

    /** Outcome wrapper indicating whether exact backtracking finished within node budget. */
    private record ExactSearchResult(boolean completedWithinBudget, List<PaiseTransfer> transfers) {
    }

    /** Mutable search state shared across recursive backtracking calls. */
    private static final class BacktrackState {
        private final List<MemberAccount> debtors;
        private final List<MemberAccount> creditors;
        private final long[] dAmounts;
        private final long[] cAmounts;
        private List<PaiseTransfer> bestTransfers;
        private int visitedNodes;
        private boolean budgetExceeded;

        private BacktrackState(
                List<MemberAccount> debtors,
                List<MemberAccount> creditors,
                long[] dAmounts,
                long[] cAmounts,
                List<PaiseTransfer> initialBest
        ) {
            this.debtors = debtors;
            this.creditors = creditors;
            this.dAmounts = dAmounts;
            this.cAmounts = cAmounts;
            this.bestTransfers = new ArrayList<>(initialBest);
        }
    }
}
