package com.settleup.settle.service;

import com.settleup.settle.dto.response.MemberBalanceResponse;
import com.settleup.settle.entity.Expense;
import com.settleup.settle.entity.ExpenseGroup;
import com.settleup.settle.entity.ExpenseSplit;
import com.settleup.settle.entity.GroupMember;
import com.settleup.settle.entity.Settlement;
import com.settleup.settle.entity.User;
import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.enums.GroupCategory;
import com.settleup.settle.enums.GroupRole;
import com.settleup.settle.enums.PaymentMethod;
import com.settleup.settle.enums.SettlementStatus;
import com.settleup.settle.enums.SplitType;
import com.settleup.settle.repository.ExpenseRepository;
import com.settleup.settle.repository.GroupMemberRepository;
import com.settleup.settle.repository.GroupRepository;
import com.settleup.settle.repository.SettlementRepository;
import com.settleup.settle.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Persistence-backed tests for {@link BalanceService} verifying the dynamic balance formula
 * and confirming that only CONFIRMED settlements (and non-deleted expenses) affect balances.
 */
@SpringBootTest
@Transactional
class BalanceServiceTest {

    @Autowired
    private BalanceService balanceService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private GroupRepository groupRepository;

    @Autowired
    private GroupMemberRepository groupMemberRepository;

    @Autowired
    private ExpenseRepository expenseRepository;

    @Autowired
    private SettlementRepository settlementRepository;

    @Test
    @DisplayName("Calculates netBalance = totalPaid - totalShare + confirmedSent - confirmedReceived")
    void calculateGroupBalancesInternal_appliesConfirmedSettlementsAndIgnoresPendingRejectedAndDeleted() {
        User sagar = userRepository.save(User.builder().name("Sagar").email("bal-sagar@test.com").passwordHash("hash").build());
        User rahul = userRepository.save(User.builder().name("Rahul").email("bal-rahul@test.com").passwordHash("hash").build());
        User shivam = userRepository.save(User.builder().name("Shivam").email("bal-shivam@test.com").passwordHash("hash").build());

        ExpenseGroup group = groupRepository.save(ExpenseGroup.builder()
                .name("Balance Test Trip")
                .category(GroupCategory.TRIP)
                .createdBy(sagar)
                .build());

        groupMemberRepository.save(GroupMember.builder().group(group).user(sagar).role(GroupRole.ADMIN).active(true).build());
        groupMemberRepository.save(GroupMember.builder().group(group).user(rahul).role(GroupRole.MEMBER).active(true).build());
        groupMemberRepository.save(GroupMember.builder().group(group).user(shivam).role(GroupRole.MEMBER).active(true).build());

        Expense dinner = Expense.builder()
                .group(group)
                .title("Dinner")
                .amount(new BigDecimal("3000.00"))
                .category(ExpenseCategory.FOOD)
                .paidBy(sagar)
                .createdBy(sagar)
                .splitType(SplitType.EQUAL)
                .expenseDate(LocalDate.now())
                .deleted(false)
                .build();
        dinner.getSplits().addAll(List.of(
                ExpenseSplit.builder().expense(dinner).user(sagar).shareAmount(new BigDecimal("1000.00")).build(),
                ExpenseSplit.builder().expense(dinner).user(rahul).shareAmount(new BigDecimal("1000.00")).build(),
                ExpenseSplit.builder().expense(dinner).user(shivam).shareAmount(new BigDecimal("1000.00")).build()
        ));
        expenseRepository.save(dinner);

        // Soft-deleted expense must be ignored completely
        Expense deletedExpense = Expense.builder()
                .group(group)
                .title("Cancelled Booking")
                .amount(new BigDecimal("900.00"))
                .category(ExpenseCategory.TRAVEL)
                .paidBy(shivam)
                .createdBy(shivam)
                .splitType(SplitType.EQUAL)
                .expenseDate(LocalDate.now())
                .deleted(true)
                .build();
        deletedExpense.getSplits().addAll(List.of(
                ExpenseSplit.builder().expense(deletedExpense).user(sagar).shareAmount(new BigDecimal("300.00")).build(),
                ExpenseSplit.builder().expense(deletedExpense).user(rahul).shareAmount(new BigDecimal("300.00")).build(),
                ExpenseSplit.builder().expense(deletedExpense).user(shivam).shareAmount(new BigDecimal("300.00")).build()
        ));
        expenseRepository.save(deletedExpense);

        // Confirmed settlement updates balance
        settlementRepository.save(Settlement.builder()
                .group(group).sender(rahul).receiver(sagar)
                .amount(new BigDecimal("400.00")).paymentMethod(PaymentMethod.UPI)
                .status(SettlementStatus.CONFIRMED).build());

        // Pending and rejected settlements must NOT affect balance
        settlementRepository.save(Settlement.builder()
                .group(group).sender(shivam).receiver(sagar)
                .amount(new BigDecimal("500.00")).paymentMethod(PaymentMethod.CASH)
                .status(SettlementStatus.PENDING).build());
        settlementRepository.save(Settlement.builder()
                .group(group).sender(shivam).receiver(sagar)
                .amount(new BigDecimal("250.00")).paymentMethod(PaymentMethod.CARD)
                .status(SettlementStatus.REJECTED).build());

        Map<Long, MemberBalanceResponse> byUser = balanceService.calculateGroupBalancesInternal(group.getId()).stream()
                .collect(Collectors.toMap(MemberBalanceResponse::userId, Function.identity()));

        // Sagar: paid 3000 - share 1000 + sent 0 - received 400 = +1600
        assertThat(byUser.get(sagar.getId()).netBalance()).isEqualByComparingTo("1600.00");
        assertThat(byUser.get(sagar.getId()).settlementsReceived()).isEqualByComparingTo("400.00");

        // Rahul: paid 0 - share 1000 + sent 400 - received 0 = -600
        assertThat(byUser.get(rahul.getId()).netBalance()).isEqualByComparingTo("-600.00");
        assertThat(byUser.get(rahul.getId()).settlementsSent()).isEqualByComparingTo("400.00");

        // Shivam: paid 0 - share 1000 = -1000
        assertThat(byUser.get(shivam.getId()).netBalance()).isEqualByComparingTo("-1000.00");
    }
}
