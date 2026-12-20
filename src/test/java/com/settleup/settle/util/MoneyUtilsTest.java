package com.settleup.settle.util;

import com.settleup.settle.exception.BadRequestException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Unit tests for {@link MoneyUtils} covering equal, exact, and percentage splits
 * as well as deterministic remainder paise allocation.
 */
class MoneyUtilsTest {

    @Test
    @DisplayName("Equal split of 100.00 among 3 users assigns remainder paisa to lowest user ID")
    void calculateEqualSplits_distributesRemainderDeterministically() {
        Map<Long, BigDecimal> shares = MoneyUtils.calculateEqualSplits(
                new BigDecimal("100.00"),
                List.of(30L, 10L, 20L)
        );

        assertThat(shares).containsEntry(10L, new BigDecimal("33.34"));
        assertThat(shares).containsEntry(20L, new BigDecimal("33.33"));
        assertThat(shares).containsEntry(30L, new BigDecimal("33.33"));

        BigDecimal sum = shares.values().stream().reduce(MoneyUtils.ZERO, BigDecimal::add);
        assertThat(sum).isEqualByComparingTo("100.00");
    }

    @Test
    @DisplayName("Equal split of 1000.00 among 4 users produces exact 250.00 each")
    void calculateEqualSplits_evenDivision() {
        Map<Long, BigDecimal> shares = MoneyUtils.calculateEqualSplits(
                new BigDecimal("1000"),
                List.of(1L, 2L, 3L, 4L)
        );

        assertThat(shares.values()).allSatisfy(share -> assertThat(share).isEqualByComparingTo("250.00"));
    }

    @Test
    @DisplayName("Exact split validates sum matches total amount and normalizes scale")
    void validateExactSplits_validSum() {
        Map<Long, BigDecimal> input = new LinkedHashMap<>();
        input.put(1L, new BigDecimal("400"));
        input.put(2L, new BigDecimal("300.00"));
        input.put(3L, new BigDecimal("200"));
        input.put(4L, new BigDecimal("100.0"));

        Map<Long, BigDecimal> result = MoneyUtils.validateExactSplits(new BigDecimal("1000.00"), input);

        assertThat(result.get(1L)).isEqualByComparingTo("400.00");
        assertThat(result.get(4L)).isEqualByComparingTo("100.00");
    }

    @Test
    @DisplayName("Exact split rejects sum mismatch and negative or excessive decimal shares")
    void validateExactSplits_invalidInputs() {
        assertThatThrownBy(() -> MoneyUtils.validateExactSplits(
                new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("60.00"), 2L, new BigDecimal("30.00"))
        )).isInstanceOf(BadRequestException.class);

        assertThatThrownBy(() -> MoneyUtils.validateExactSplits(
                new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("-10.00"), 2L, new BigDecimal("110.00"))
        )).isInstanceOf(BadRequestException.class);

        assertThatThrownBy(() -> MoneyUtils.validateExactSplits(
                new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("50.005"), 2L, new BigDecimal("49.995"))
        )).isInstanceOf(BadRequestException.class);
    }

    @Test
    @DisplayName("Percentage split uses largest fractional remainder with ascending userId tie-breaker")
    void calculatePercentageSplits_remainderAndTieBreaking() {
        // 10.00 split 33.33%, 33.33%, 33.34% -> exact paise: 333.3, 333.3, 333.4 -> remainder 0.4 wins -> 3.33, 3.33, 3.34
        Map<Long, BigDecimal> pcts = new LinkedHashMap<>();
        pcts.put(3L, new BigDecimal("33.34"));
        pcts.put(2L, new BigDecimal("33.33"));
        pcts.put(1L, new BigDecimal("33.33"));

        Map<Long, BigDecimal> shares = MoneyUtils.calculatePercentageSplits(new BigDecimal("10.00"), pcts);
        assertThat(shares.get(1L)).isEqualByComparingTo("3.33");
        assertThat(shares.get(2L)).isEqualByComparingTo("3.33");
        assertThat(shares.get(3L)).isEqualByComparingTo("3.34");

        // Equal fractional remainders tie-break by lowest userId: 100.01 split 50% / 50% -> 50.005 each
        Map<Long, BigDecimal> tiePcts = new LinkedHashMap<>();
        tiePcts.put(20L, new BigDecimal("50.00"));
        tiePcts.put(10L, new BigDecimal("50.00"));

        Map<Long, BigDecimal> tieShares = MoneyUtils.calculatePercentageSplits(new BigDecimal("100.01"), tiePcts);
        assertThat(tieShares.get(10L)).isEqualByComparingTo("50.01");
        assertThat(tieShares.get(20L)).isEqualByComparingTo("50.00");
    }

    @Test
    @DisplayName("Percentage split rejects totals not equal to 100%")
    void calculatePercentageSplits_rejectsNon100Sum() {
        assertThatThrownBy(() -> MoneyUtils.calculatePercentageSplits(
                new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("50.00"), 2L, new BigDecimal("49.00"))
        )).isInstanceOf(BadRequestException.class);
    }
}
