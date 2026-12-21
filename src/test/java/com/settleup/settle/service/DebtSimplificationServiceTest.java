package com.settleup.settle.service;

import com.settleup.settle.dto.response.DebtSimplificationResponse;
import com.settleup.settle.dto.response.MemberBalanceResponse;
import com.settleup.settle.dto.response.SimplifiedDebtResponse;
import com.settleup.settle.util.MoneyUtils;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Unit tests for {@link DebtSimplificationService} verifying exact backtracking optimality,
 * zero-sum flow preservation, and greedy fallback for large groups.
 */
class DebtSimplificationServiceTest {

    private final DebtSimplificationService debtSimplificationService = new DebtSimplificationService(null);

    @Test
    @DisplayName("Settled group returns zero transactions and guaranteedOptimal=true")
    void simplifyBalances_allZero() {
        List<MemberBalanceResponse> balances = List.of(
                balance(1L, "Alice", "0.00"),
                balance(2L, "Bob", "0.00")
        );

        DebtSimplificationResponse result = debtSimplificationService.simplifyBalances(1L, balances);

        assertThat(result.guaranteedOptimal()).isTrue();
        assertThat(result.transactionCount()).isZero();
        assertThat(result.transactions()).isEmpty();
    }

    @Test
    @DisplayName("Roadmap example: Sagar +2000, Rahul +500, Shivam -1500, Ajay -1000 settles in 3 transactions")
    void simplifyBalances_roadmapExample() {
        List<MemberBalanceResponse> balances = List.of(
                balance(1L, "Sagar", "2000.00"),
                balance(2L, "Rahul", "500.00"),
                balance(3L, "Shivam", "-1500.00"),
                balance(4L, "Ajay", "-1000.00")
        );

        DebtSimplificationResponse result = debtSimplificationService.simplifyBalances(10L, balances);

        assertThat(result.guaranteedOptimal()).isTrue();
        assertThat(result.transactionCount()).isEqualTo(3);
        assertNetFlowsConserved(balances, result.transactions());
    }

    @Test
    @DisplayName("Backtracking beats greedy: D={-9,-8,-3}, C={+11,+9} settles in 3 optimal transactions")
    void simplifyBalances_backtrackingBeatsGreedy() {
        // Greedy matches largest debtor (-9) with largest creditor (+11), needing 4 transactions.
        // Exact backtracking matches -9->+9, -8->+8, -3->+3 in 3 transactions.
        List<MemberBalanceResponse> balances = List.of(
                balance(1L, "Creditor11", "11.00"),
                balance(2L, "Creditor9", "9.00"),
                balance(3L, "Debtor9", "-9.00"),
                balance(4L, "Debtor8", "-8.00"),
                balance(5L, "Debtor3", "-3.00")
        );

        DebtSimplificationResponse result = debtSimplificationService.simplifyBalances(20L, balances);

        assertThat(result.guaranteedOptimal()).isTrue();
        assertThat(result.transactionCount()).isEqualTo(3);
        assertNetFlowsConserved(balances, result.transactions());
    }

    @Test
    @DisplayName("Large group exceeding exact participant limit uses greedy fallback with guaranteedOptimal=false")
    void simplifyBalances_largeGroupUsesGreedyFallback() {
        List<MemberBalanceResponse> balances = new ArrayList<>();
        // 7 creditors and 7 debtors with distinct amounts (14 non-zero > MAX_EXACT_PARTICIPANTS=12)
        long total = 0;
        for (int i = 1; i <= 7; i++) {
            long credit = 100 + i * 7L;
            total += credit;
            balances.add(balance((long) i, "C" + i, credit + ".00"));
        }
        long assigned = 0;
        for (int i = 1; i <= 6; i++) {
            long debt = 90 + i * 5L;
            assigned += debt;
            balances.add(balance(10L + i, "D" + i, "-" + debt + ".00"));
        }
        long lastDebt = total - assigned;
        balances.add(balance(17L, "D7", "-" + lastDebt + ".00"));

        DebtSimplificationResponse result = debtSimplificationService.simplifyBalances(30L, balances);

        assertThat(result.guaranteedOptimal()).isFalse();
        assertThat(result.transactions()).isNotEmpty();
        assertNetFlowsConserved(balances, result.transactions());
    }

    private static MemberBalanceResponse balance(Long userId, String name, String net) {
        return new MemberBalanceResponse(
                userId,
                name,
                name.toLowerCase() + "@test.com",
                MoneyUtils.ZERO,
                MoneyUtils.ZERO,
                MoneyUtils.ZERO,
                MoneyUtils.ZERO,
                new BigDecimal(net)
        );
    }

    private static void assertNetFlowsConserved(
            List<MemberBalanceResponse> initialBalances,
            List<SimplifiedDebtResponse> transactions
    ) {
        Map<Long, BigDecimal> remaining = new HashMap<>();
        for (MemberBalanceResponse b : initialBalances) {
            remaining.put(b.userId(), MoneyUtils.normalize(b.netBalance()));
        }

        for (SimplifiedDebtResponse tx : transactions) {
            assertThat(tx.amount()).isPositive();
            assertThat(remaining.get(tx.fromUserId())).isNegative();
            assertThat(remaining.get(tx.toUserId())).isPositive();

            remaining.put(tx.fromUserId(), remaining.get(tx.fromUserId()).add(tx.amount()));
            remaining.put(tx.toUserId(), remaining.get(tx.toUserId()).subtract(tx.amount()));
        }

        assertThat(remaining.values()).allSatisfy(v -> assertThat(v).isEqualByComparingTo("0.00"));
    }
}
