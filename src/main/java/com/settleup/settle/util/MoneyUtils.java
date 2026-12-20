package com.settleup.settle.util;

import com.settleup.settle.exception.BadRequestException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Utility methods for deterministic monetary calculations using {@link BigDecimal}
 * with 2-decimal (paise/cents) precision, avoiding floating-point rounding drift.
 */
public final class MoneyUtils {

    /** Standard currency scale (2 decimal places, e.g., INR paise). */
    public static final int SCALE = 2;

    /** Constant representing zero with standard 2-decimal scale. */
    public static final BigDecimal ZERO = BigDecimal.ZERO.setScale(SCALE, RoundingMode.HALF_UP);

    /** Constant representing 100.00 for percentage sum validation. */
    public static final BigDecimal ONE_HUNDRED = new BigDecimal("100.00");

    /** Smallest currency unit (0.01) used for deterministic remainder allocation. */
    private static final BigDecimal ONE_PAISA = new BigDecimal("0.01");

    /** Multiplier to convert currency amounts into integer minor units (paise). */
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private MoneyUtils() {
        // Prevent instantiation of utility class.
    }

    /**
     * Normalizes a monetary value to 2 decimal places using {@link RoundingMode#HALF_UP}.
     *
     * @param value monetary value (null defaults to 0.00)
     * @return scaled BigDecimal with 2 decimal places
     */
    public static BigDecimal normalize(BigDecimal value) {
        if (value == null) {
            return ZERO;
        }
        return value.setScale(SCALE, RoundingMode.HALF_UP);
    }

    /**
     * Checks whether a monetary amount is strictly greater than zero.
     *
     * @param value monetary amount to test
     * @return {@code true} if non-null and positive
     */
    public static boolean isPositive(BigDecimal value) {
        return value != null && value.compareTo(BigDecimal.ZERO) > 0;
    }

    /**
     * Checks whether a monetary amount equals zero after normalizing to 2 decimal places.
     *
     * @param value monetary amount to test
     * @return {@code true} if zero
     */
    public static boolean isZero(BigDecimal value) {
        return normalize(value).compareTo(ZERO) == 0;
    }

    /**
     * Splits {@code totalAmount} equally among {@code userIds}.
     * Leftover paise (due to division remainder) are distributed one paisa at a time
     * in ascending {@code userId} order so the sum of shares always equals {@code totalAmount}.
     *
     * @param totalAmount positive total expense amount
     * @param userIds     unique list of participating user IDs
     * @return ordered map of userId to exact 2-decimal share amount
     */
    public static Map<Long, BigDecimal> calculateEqualSplits(BigDecimal totalAmount, List<Long> userIds) {
        BigDecimal total = normalize(totalAmount);
        if (!isPositive(total)) {
            throw new BadRequestException("Expense amount must be positive");
        }
        if (userIds == null || userIds.isEmpty()) {
            throw new BadRequestException("At least one participant is required");
        }

        // Sort user IDs ascending so remainder paise allocation is deterministic.
        List<Long> sortedIds = userIds.stream().sorted().toList();
        int count = sortedIds.size();

        long totalPaise = total.multiply(HUNDRED).longValueExact();
        long basePaise = totalPaise / count;
        long remainderPaise = totalPaise % count;

        BigDecimal baseShare = BigDecimal.valueOf(basePaise, SCALE);
        Map<Long, BigDecimal> result = new LinkedHashMap<>();

        for (int i = 0; i < count; i++) {
            Long userId = sortedIds.get(i);
            // First `remainderPaise` users (in ascending userId order) receive +0.01.
            BigDecimal share = i < remainderPaise ? baseShare.add(ONE_PAISA) : baseShare;
            result.put(userId, share);
        }
        return result;
    }

    /**
     * Validates and normalizes exact split amounts supplied for each participant.
     * Ensures each share is non-negative and the sum equals {@code totalAmount}.
     *
     * @param totalAmount  positive total expense amount
     * @param exactShares  map of userId to supplied exact share
     * @return normalized map of userId to 2-decimal share amount
     */
    public static Map<Long, BigDecimal> validateExactSplits(BigDecimal totalAmount, Map<Long, BigDecimal> exactShares) {
        BigDecimal total = normalize(totalAmount);
        if (!isPositive(total)) {
            throw new BadRequestException("Expense amount must be positive");
        }
        if (exactShares == null || exactShares.isEmpty()) {
            throw new BadRequestException("Exact split shares are required");
        }

        BigDecimal sum = ZERO;
        Map<Long, BigDecimal> normalized = new LinkedHashMap<>();
        for (Map.Entry<Long, BigDecimal> entry : exactShares.entrySet()) {
            BigDecimal share = entry.getValue();
            if (share == null || share.compareTo(BigDecimal.ZERO) < 0) {
                throw new BadRequestException("Split share amount cannot be negative");
            }
            if (share.scale() > SCALE && share.stripTrailingZeros().scale() > SCALE) {
                throw new BadRequestException("Split share amount cannot have more than 2 decimal places");
            }
            BigDecimal scaled = normalize(share);
            normalized.put(entry.getKey(), scaled);
            sum = sum.add(scaled);
        }

        if (sum.compareTo(total) != 0) {
            throw new BadRequestException(
                    "Sum of exact shares (" + sum + ") must equal total expense amount (" + total + ")"
            );
        }
        return normalized;
    }

    /**
     * Calculates participant shares from percentages summing to 100%.
     * Uses largest fractional remainder allocation with ascending {@code userId} as the tie-breaker
     * so the sum of shares always equals {@code totalAmount}.
     *
     * @param totalAmount     positive total expense amount
     * @param userPercentages map of userId to percentage (0.00 to 100.00)
     * @return map of userId to computed 2-decimal share amount
     */
    public static Map<Long, BigDecimal> calculatePercentageSplits(
            BigDecimal totalAmount,
            Map<Long, BigDecimal> userPercentages
    ) {
        BigDecimal total = normalize(totalAmount);
        if (!isPositive(total)) {
            throw new BadRequestException("Expense amount must be positive");
        }
        if (userPercentages == null || userPercentages.isEmpty()) {
            throw new BadRequestException("Percentage split values are required");
        }

        BigDecimal percentageSum = ZERO;
        for (BigDecimal pct : userPercentages.values()) {
            if (pct == null || pct.compareTo(BigDecimal.ZERO) < 0) {
                throw new BadRequestException("Split percentage cannot be negative");
            }
            percentageSum = percentageSum.add(normalize(pct));
        }
        if (percentageSum.compareTo(ONE_HUNDRED) != 0) {
            throw new BadRequestException("Split percentages must add up to 100%");
        }

        // Convert total to paise, compute exact raw paise = totalPaise * pct / 100,
        // floor to integer paise, and track the fractional remainder for tie-breaking.
        BigDecimal totalPaiseBd = total.multiply(HUNDRED);
        long totalPaise = totalPaiseBd.longValueExact();

        record RemainderHolder(Long userId, long flooredPaise, BigDecimal fractionalRemainder) {}
        List<RemainderHolder> holders = new ArrayList<>();
        long allocatedPaise = 0;

        for (Map.Entry<Long, BigDecimal> entry : userPercentages.entrySet()) {
            BigDecimal pct = normalize(entry.getValue());
            // Exact unrounded share in paise: totalPaise * pct / 100
            BigDecimal exactPaise = totalPaiseBd.multiply(pct).divide(ONE_HUNDRED, 10, RoundingMode.DOWN);
            long floored = exactPaise.longValue();
            BigDecimal remainder = exactPaise.subtract(BigDecimal.valueOf(floored));
            holders.add(new RemainderHolder(entry.getKey(), floored, remainder));
            allocatedPaise += floored;
        }

        long leftoverPaise = totalPaise - allocatedPaise;

        // Sort descending by fractional remainder, then ascending by userId for deterministic ties.
        holders.sort(Comparator
                .comparing(RemainderHolder::fractionalRemainder).reversed()
                .thenComparing(RemainderHolder::userId));

        Map<Long, BigDecimal> shares = new LinkedHashMap<>();
        for (int i = 0; i < holders.size(); i++) {
            RemainderHolder holder = holders.get(i);
            long finalPaise = holder.flooredPaise() + (i < leftoverPaise ? 1L : 0L);
            shares.put(holder.userId(), BigDecimal.valueOf(finalPaise, SCALE));
        }
        return shares;
    }
}
