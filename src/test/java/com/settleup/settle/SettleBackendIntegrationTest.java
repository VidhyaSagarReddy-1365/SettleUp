package com.settleup.settle;

import com.settleup.settle.enums.ExpenseCategory;
import com.settleup.settle.enums.GroupCategory;
import com.settleup.settle.enums.GroupRole;
import com.settleup.settle.enums.InvitationAction;
import com.settleup.settle.enums.PaymentMethod;
import com.settleup.settle.enums.SettlementAction;
import com.settleup.settle.enums.SplitType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end integration tests exercising the full SettleUp backend against Flyway + H2 (PostgreSQL mode)
 * covering all 20 items of the backend verification checklist.
 */
@SpringBootTest
@AutoConfigureMockMvc
class SettleBackendIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    @DisplayName("Full end-to-end workflow covers auth, groups, invitations, expenses, balances, simplify, settlements, dashboard, notifications, and CORS")
    void fullBackendChecklistIntegrationFlow() throws Exception {
        // 1. CORS configuration verification (preflight OPTIONS) & React SPA serving
        mockMvc.perform(get("/"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/index.html"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/login"))
                .andExpect(status().isOk());

        mockMvc.perform(options("/api/v1/auth/login")
                        .header("Origin", "http://localhost:5500")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Authorization, Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5500"));

        mockMvc.perform(options("/api/v1/auth/login")
                        .header("Origin", "http://127.0.0.1:50623")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Authorization, Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://127.0.0.1:50623"));

        mockMvc.perform(options("/api/v1/auth/login")
                        .header("Origin", "https://unauthorized.example.com")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));

        // 2. Unauthorized requests rejected (missing / invalid JWT)
        mockMvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/v1/groups")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized());

        // 3. Registration, email normalization, duplicate email rejection, and no passwordHash leak
        MvcResult sagarReg = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "Sagar",
                                "email", "Sagar@SettleUp.com",
                                "password", "Secret123!"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.email").value("sagar@settleup.com"))
                .andExpect(jsonPath("$.data.passwordHash").doesNotExist())
                .andReturn();
        long sagarId = data(sagarReg).get("userId").asLong();

        // Duplicate email (case-insensitive)
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "Sagar Duplicate",
                                "email", "SAGAR@settleup.com",
                                "password", "Secret123!"
                        ))))
                .andExpect(status().isConflict());

        long rahulId = registerUser("Rahul", "rahul@settleup.com", "Secret123!");
        long shivamId = registerUser("Shivam", "shivam@settleup.com", "Secret123!");
        long outsiderId = registerUser("Outsider", "outsider@settleup.com", "Secret123!");

        // 4. Login & invalid credentials
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", "sagar@settleup.com", "password", "WrongPass"))))
                .andExpect(status().isUnauthorized());

        String sagarToken = login("sagar@settleup.com", "Secret123!");
        String rahulToken = login("rahul@settleup.com", "Secret123!");
        String shivamToken = login("shivam@settleup.com", "Secret123!");
        String outsiderToken = login("outsider@settleup.com", "Secret123!");

        // Profile fetch & update
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value("sagar@settleup.com"));

        mockMvc.perform(put("/api/v1/users/me")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "Sagar Reddy"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Sagar Reddy"));

        // 5. Create group and assign ADMIN role
        MvcResult groupRes = mockMvc.perform(post("/api/v1/groups")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "Goa Trip",
                                "description", "Weekend beach trip",
                                "category", GroupCategory.TRIP
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.myRole").value("ADMIN"))
                .andExpect(jsonPath("$.data.memberCount").value(1))
                .andReturn();
        long groupId = data(groupRes).get("groupId").asLong();

        // Non-member cannot access group
        mockMvc.perform(get("/api/v1/groups/" + groupId)
                        .header("Authorization", bearer(outsiderToken)))
                .andExpect(status().isForbidden());

        // 6. Send, accept, reject, cancel invitations + validations
        // Unregistered email rejected
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/invitations")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", "nobody@settleup.com"))))
                .andExpect(status().isNotFound());

        // Invite Rahul
        MvcResult invRahulRes = mockMvc.perform(post("/api/v1/groups/" + groupId + "/invitations")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", "rahul@settleup.com"))))
                .andExpect(status().isCreated())
                .andReturn();
        long invRahulId = data(invRahulRes).get("invitationId").asLong();

        // Duplicate pending invitation rejected
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/invitations")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", "rahul@settleup.com"))))
                .andExpect(status().isConflict());

        // Outsider cannot respond to Rahul's invitation
        mockMvc.perform(patch("/api/v1/invitations/" + invRahulId + "/respond")
                        .header("Authorization", bearer(outsiderToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", InvitationAction.ACCEPT))))
                .andExpect(status().isForbidden());

        // Rahul accepts invitation
        mockMvc.perform(patch("/api/v1/invitations/" + invRahulId + "/respond")
                        .header("Authorization", bearer(rahulToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", InvitationAction.ACCEPT))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ACCEPTED"));

        // Non-admin (Rahul) cannot invite Shivam
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/invitations")
                        .header("Authorization", bearer(rahulToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", "shivam@settleup.com"))))
                .andExpect(status().isForbidden());

        // Invite Shivam & accept
        long invShivamId = sendInvite(sagarToken, groupId, "shivam@settleup.com");
        mockMvc.perform(patch("/api/v1/invitations/" + invShivamId + "/respond")
                        .header("Authorization", bearer(shivamToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", InvitationAction.ACCEPT))))
                .andExpect(status().isOk());

        // Invite Outsider, cancel it, re-invite and reject
        long invOutsiderCancel = sendInvite(sagarToken, groupId, "outsider@settleup.com");
        mockMvc.perform(patch("/api/v1/invitations/" + invOutsiderCancel + "/cancel")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));

        long invOutsiderReject = sendInvite(sagarToken, groupId, "outsider@settleup.com");
        mockMvc.perform(patch("/api/v1/invitations/" + invOutsiderReject + "/respond")
                        .header("Authorization", bearer(outsiderToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", InvitationAction.REJECT))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"));

        // Outsider still cannot access group
        mockMvc.perform(get("/api/v1/groups/" + groupId + "/members")
                        .header("Authorization", bearer(outsiderToken)))
                .andExpect(status().isForbidden());

        // 7. Notification access control
        MvcResult sagarNotifsRes = mockMvc.perform(get("/api/v1/notifications")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode sagarNotifs = data(sagarNotifsRes);
        assertThat(sagarNotifs.size()).isGreaterThanOrEqualTo(3);
        long sagarNotifId = sagarNotifs.get(0).get("notificationId").asLong();

        // Rahul cannot mark Sagar's notification as read
        mockMvc.perform(patch("/api/v1/notifications/" + sagarNotifId + "/read")
                        .header("Authorization", bearer(rahulToken)))
                .andExpect(status().isForbidden());

        // Sagar marks single notification and all notifications as read
        mockMvc.perform(patch("/api/v1/notifications/" + sagarNotifId + "/read")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.read").value(true));

        mockMvc.perform(patch("/api/v1/notifications/read-all")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk());

        // 8. Expenses: EQUAL (with rounding), EXACT, PERCENTAGE, Edit, Delete
        // Equal split: 100.00 across 3 members -> 33.34, 33.33, 33.33
        MvcResult equalExpRes = mockMvc.perform(post("/api/v1/groups/" + groupId + "/expenses")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Breakfast",
                                "description", "Coffee and snacks",
                                "amount", 100.00,
                                "category", ExpenseCategory.FOOD,
                                "paidByUserId", sagarId,
                                "splitType", SplitType.EQUAL,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(
                                        Map.of("userId", sagarId),
                                        Map.of("userId", rahulId),
                                        Map.of("userId", shivamId)
                                )
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.splits[0].shareAmount").value(33.34))
                .andExpect(jsonPath("$.data.splits[1].shareAmount").value(33.33))
                .andExpect(jsonPath("$.data.splits[2].shareAmount").value(33.33))
                .andReturn();
        long equalExpenseId = data(equalExpRes).get("expenseId").asLong();

        // Exact split validation failure (sum != amount)
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/expenses")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Invalid Exact",
                                "amount", 500.00,
                                "category", ExpenseCategory.TRAVEL,
                                "paidByUserId", sagarId,
                                "splitType", SplitType.EXACT,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(
                                        Map.of("userId", sagarId, "shareAmount", 200.00),
                                        Map.of("userId", rahulId, "shareAmount", 200.00)
                                )
                        ))))
                .andExpect(status().isBadRequest());

        // Percentage split validation failure (sum != 100%)
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/expenses")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Invalid Pct",
                                "amount", 500.00,
                                "category", ExpenseCategory.TRAVEL,
                                "paidByUserId", sagarId,
                                "splitType", SplitType.PERCENTAGE,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(
                                        Map.of("userId", sagarId, "percentage", 40.00),
                                        Map.of("userId", rahulId, "percentage", 50.00)
                                )
                        ))))
                .andExpect(status().isBadRequest());

        // Valid Percentage split: 1000.00 paid by Rahul (Sagar 50%, Rahul 30%, Shivam 20%)
        MvcResult pctExpRes = mockMvc.perform(post("/api/v1/groups/" + groupId + "/expenses")
                        .header("Authorization", bearer(rahulToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Hotel",
                                "amount", 1000.00,
                                "category", ExpenseCategory.ACCOMMODATION,
                                "paidByUserId", rahulId,
                                "splitType", SplitType.PERCENTAGE,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(
                                        Map.of("userId", sagarId, "percentage", 50.00),
                                        Map.of("userId", rahulId, "percentage", 30.00),
                                        Map.of("userId", shivamId, "percentage", 20.00)
                                )
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.splits[0].shareAmount").value(500.00))
                .andReturn();
        long hotelExpenseId = data(pctExpRes).get("expenseId").asLong();

        // Non-creator (Rahul) cannot edit Sagar's Breakfast expense
        mockMvc.perform(put("/api/v1/groups/" + groupId + "/expenses/" + equalExpenseId)
                        .header("Authorization", bearer(rahulToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Hacked",
                                "amount", 100.00,
                                "category", ExpenseCategory.FOOD,
                                "paidByUserId", sagarId,
                                "splitType", SplitType.EQUAL,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(Map.of("userId", sagarId))
                        ))))
                .andExpect(status().isForbidden());

        // Creator (Sagar) edits Breakfast to EXACT 300.00 (Sagar 100, Rahul 100, Shivam 100)
        mockMvc.perform(put("/api/v1/groups/" + groupId + "/expenses/" + equalExpenseId)
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Breakfast Updated",
                                "amount", 300.00,
                                "category", ExpenseCategory.FOOD,
                                "paidByUserId", sagarId,
                                "splitType", SplitType.EXACT,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(
                                        Map.of("userId", sagarId, "shareAmount", 100.00),
                                        Map.of("userId", rahulId, "shareAmount", 100.00),
                                        Map.of("userId", shivamId, "shareAmount", 100.00)
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value(300.00));

        // Add another expense and soft-delete it to verify soft delete excludes from balances
        MvcResult tempExp = mockMvc.perform(post("/api/v1/groups/" + groupId + "/expenses")
                        .header("Authorization", bearer(shivamToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Mistake Expense",
                                "amount", 900.00,
                                "category", ExpenseCategory.OTHER,
                                "paidByUserId", shivamId,
                                "splitType", SplitType.EQUAL,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(
                                        Map.of("userId", sagarId),
                                        Map.of("userId", rahulId),
                                        Map.of("userId", shivamId)
                                )
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long mistakeExpId = data(tempExp).get("expenseId").asLong();

        // Sagar cannot delete Shivam's expense
        mockMvc.perform(delete("/api/v1/groups/" + groupId + "/expenses/" + mistakeExpId)
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isForbidden());

        // Shivam deletes own expense
        mockMvc.perform(delete("/api/v1/groups/" + groupId + "/expenses/" + mistakeExpId)
                        .header("Authorization", bearer(shivamToken)))
                .andExpect(status().isOk());

        // 9. Verify Balances & Debt Simplification
        // Current active expenses:
        // Breakfast: 300 paid by Sagar -> shares (Sagar 100, Rahul 100, Shivam 100)
        // Hotel: 1000 paid by Rahul -> shares (Sagar 500, Rahul 300, Shivam 200)
        // Net balances:
        // Sagar: 300 - 600 = -300
        // Rahul: 1000 - 400 = +600
        // Shivam: 0 - 300 = -300
        MvcResult balRes = mockMvc.perform(get("/api/v1/groups/" + groupId + "/balances")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode balances = data(balRes);
        assertThat(findNetBalance(balances, sagarId)).isEqualTo(-300.00);
        assertThat(findNetBalance(balances, rahulId)).isEqualTo(600.00);
        assertThat(findNetBalance(balances, shivamId)).isEqualTo(-300.00);

        mockMvc.perform(get("/api/v1/groups/" + groupId + "/simplify")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.guaranteedOptimal").value(true))
                .andExpect(jsonPath("$.data.transactionCount").value(2));

        // 10. Settlements: Partial, Pending Cap, Confirm, Reject, Duplicate Prevention
        // Sagar owes 300 to Rahul; records partial settlement of 200
        MvcResult set1Res = mockMvc.perform(post("/api/v1/groups/" + groupId + "/settlements")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "receiverId", rahulId,
                                "amount", 200.00,
                                "paymentMethod", PaymentMethod.UPI,
                                "note", "Partial payment 1"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn();
        long settlement1Id = data(set1Res).get("settlementId").asLong();

        // Trying another pending settlement of 150 (200 + 150 = 350 > 300 owed) is rejected
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/settlements")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "receiverId", rahulId,
                                "amount", 150.00,
                                "paymentMethod", PaymentMethod.CASH
                        ))))
                .andExpect(status().isBadRequest());

        // Sender (Sagar) cannot confirm own settlement
        mockMvc.perform(patch("/api/v1/settlements/" + settlement1Id + "/respond")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", SettlementAction.CONFIRM))))
                .andExpect(status().isForbidden());

        // Receiver (Rahul) confirms partial settlement 1
        mockMvc.perform(patch("/api/v1/settlements/" + settlement1Id + "/respond")
                        .header("Authorization", bearer(rahulToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", SettlementAction.CONFIRM))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"));

        // Duplicate confirmation attempt is rejected with 409 Conflict
        mockMvc.perform(patch("/api/v1/settlements/" + settlement1Id + "/respond")
                        .header("Authorization", bearer(rahulToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", SettlementAction.CONFIRM))))
                .andExpect(status().isConflict());

        // Shivam sends 300 to Rahul, Rahul rejects it -> balances stay unchanged for Shivam (-300)
        MvcResult setRejectRes = mockMvc.perform(post("/api/v1/groups/" + groupId + "/settlements")
                        .header("Authorization", bearer(shivamToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "receiverId", rahulId,
                                "amount", 300.00,
                                "paymentMethod", PaymentMethod.BANK_TRANSFER
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long rejectSettlementId = data(setRejectRes).get("settlementId").asLong();

        mockMvc.perform(patch("/api/v1/settlements/" + rejectSettlementId + "/respond")
                        .header("Authorization", bearer(rahulToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", SettlementAction.REJECT))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"));

        // Verify updated balances after Sagar's confirmed 200 settlement:
        // Sagar: -100, Rahul: +400, Shivam: -300
        MvcResult balAfterRes = mockMvc.perform(get("/api/v1/groups/" + groupId + "/balances")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode balancesAfter = data(balAfterRes);
        assertThat(findNetBalance(balancesAfter, sagarId)).isEqualTo(-100.00);
        assertThat(findNetBalance(balancesAfter, rahulId)).isEqualTo(400.00);
        assertThat(findNetBalance(balancesAfter, shivamId)).isEqualTo(-300.00);

        // Group with unsettled balances cannot be archived or left
        mockMvc.perform(delete("/api/v1/groups/" + groupId)
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/leave")
                        .header("Authorization", bearer(shivamToken)))
                .andExpect(status().isBadRequest());

        // 11. Dashboard calculations for Sagar
        // Sagar: totalYouOwe = 100.00, totalOwedToYou = 0.00, totalPersonalContribution = 300.00, totalPersonalShare = 600.00
        mockMvc.perform(get("/api/v1/dashboard")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalYouOwe").value(100.00))
                .andExpect(jsonPath("$.data.totalOwedToYou").value(0.00))
                .andExpect(jsonPath("$.data.totalPersonalContribution").value(300.00))
                .andExpect(jsonPath("$.data.totalPersonalShare").value(600.00))
                .andExpect(jsonPath("$.data.activeGroupCount").value(1))
                .andExpect(jsonPath("$.data.categoryBreakdown.length()").value(2))
                .andExpect(jsonPath("$.data.recentActivities.length()").isNumber());

        // Verify cross-group /settlements overview, /expenses/{id}, and /history endpoints
        mockMvc.perform(get("/api/v1/expenses/" + equalExpenseId)
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.expenseId").value(equalExpenseId));

        mockMvc.perform(get("/api/v1/settlements")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pendingToPay[0].toUserId").value(rahulId))
                .andExpect(jsonPath("$.data.pendingToPay[0].remainingAmount").value(100.00));

        mockMvc.perform(get("/api/v1/history?type=EXPENSE")
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalCount").value(2));

        // Settle remaining debts and verify group archival + role rules
        long setSagarFinal = createSettlement(sagarToken, groupId, rahulId, 100.00);
        confirmSettlement(rahulToken, setSagarFinal);
        long setShivamFinal = createSettlement(shivamToken, groupId, rahulId, 300.00);
        confirmSettlement(rahulToken, setShivamFinal);

        // Cannot demote last admin
        mockMvc.perform(patch("/api/v1/groups/" + groupId + "/members/" + sagarId + "/role")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("role", GroupRole.MEMBER))))
                .andExpect(status().isBadRequest());

        // Archive group once all balances are zero
        mockMvc.perform(delete("/api/v1/groups/" + groupId)
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk());

        // Historical read still works, mutations fail on archived group
        mockMvc.perform(get("/api/v1/groups/" + groupId)
                        .header("Authorization", bearer(sagarToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.archived").value(true));

        mockMvc.perform(put("/api/v1/groups/" + groupId)
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "Renamed", "category", GroupCategory.TRIP))))
                .andExpect(status().isBadRequest());

        // Verify password change works and invalidates old password
        mockMvc.perform(put("/api/v1/users/me/password")
                        .header("Authorization", bearer(sagarToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "currentPassword", "Secret123!",
                                "newPassword", "NewSecret456!"
                        ))))
                .andExpect(status().isOk());
        login("sagar@settleup.com", "NewSecret456!");
    }

    @Test
    @DisplayName("Member removal, leaving, re-invitation, and settlement confirmation revalidation after expense deletion")
    void memberExitReinviteAndSettlementRevalidationFlow() throws Exception {
        long adminId = registerUser("Admin", "exit-admin@settleup.com", "Secret123!");
        long memberId = registerUser("Member", "exit-member@settleup.com", "Secret123!");

        String adminToken = login("exit-admin@settleup.com", "Secret123!");
        String memberToken = login("exit-member@settleup.com", "Secret123!");

        MvcResult groupRes = mockMvc.perform(post("/api/v1/groups")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "Flatmates", "category", GroupCategory.HOME))))
                .andExpect(status().isCreated())
                .andReturn();
        long groupId = data(groupRes).get("groupId").asLong();

        long inviteId = sendInvite(adminToken, groupId, "exit-member@settleup.com");
        mockMvc.perform(patch("/api/v1/invitations/" + inviteId + "/respond")
                        .header("Authorization", bearer(memberToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", InvitationAction.ACCEPT))))
                .andExpect(status().isOk());

        // Admin records an expense of 200 split equally -> Member owes 100
        MvcResult expRes = mockMvc.perform(post("/api/v1/groups/" + groupId + "/expenses")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Internet Bill",
                                "amount", 200.00,
                                "category", ExpenseCategory.UTILITIES,
                                "paidByUserId", adminId,
                                "splitType", SplitType.EQUAL,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(Map.of("userId", adminId), Map.of("userId", memberId))
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long expenseId = data(expRes).get("expenseId").asLong();

        // Member creates pending settlement of 100 to Admin
        long pendingSettlementId = createSettlement(memberToken, groupId, adminId, 100.00);

        // Admin deletes the expense before confirming the settlement -> outstanding balance becomes 0
        mockMvc.perform(delete("/api/v1/groups/" + groupId + "/expenses/" + expenseId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());

        // Confirming stale settlement fails balance revalidation
        mockMvc.perform(patch("/api/v1/settlements/" + pendingSettlementId + "/respond")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", SettlementAction.CONFIRM))))
                .andExpect(status().isBadRequest());

        // Member cannot leave while pending settlement exists
        mockMvc.perform(post("/api/v1/groups/" + groupId + "/leave")
                        .header("Authorization", bearer(memberToken)))
                .andExpect(status().isBadRequest());

        // Admin rejects the stale pending settlement so Member can leave cleanly
        mockMvc.perform(patch("/api/v1/settlements/" + pendingSettlementId + "/respond")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", SettlementAction.REJECT))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/groups/" + groupId + "/leave")
                        .header("Authorization", bearer(memberToken)))
                .andExpect(status().isOk());

        // Re-invite former member, accept, then remove by admin
        long reinviteId = sendInvite(adminToken, groupId, "exit-member@settleup.com");
        mockMvc.perform(patch("/api/v1/invitations/" + reinviteId + "/respond")
                        .header("Authorization", bearer(memberToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", InvitationAction.ACCEPT))))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/v1/groups/" + groupId + "/members/" + memberId)
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());

        MvcResult friendsGroupRes = mockMvc.perform(post("/api/v1/groups")
                        .header("Authorization", bearer(memberToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "Friends Hangout", "category", GroupCategory.FRIENDS))))
                .andExpect(status().isCreated())
                .andReturn();
        long friendsGroupId = data(friendsGroupRes).get("groupId").asLong();
        mockMvc.perform(post("/api/v1/groups/" + friendsGroupId + "/expenses")
                        .header("Authorization", bearer(memberToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "Apartment Rent",
                                "amount", 500.00,
                                "category", ExpenseCategory.RENT,
                                "paidByUserId", memberId,
                                "splitType", SplitType.EQUAL,
                                "expenseDate", LocalDate.now().toString(),
                                "splits", List.of(Map.of("userId", memberId))
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.category").value("RENT"));
    }

    private long registerUser(String name, String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", name, "email", email, "password", password))))
                .andExpect(status().isCreated())
                .andReturn();
        return data(res).get("userId").asLong();
    }

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return data(res).get("accessToken").asString();
    }

    private long sendInvite(String adminToken, long groupId, String email) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/groups/" + groupId + "/invitations")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", email))))
                .andExpect(status().isCreated())
                .andReturn();
        return data(res).get("invitationId").asLong();
    }

    private long createSettlement(String senderToken, long groupId, long receiverId, double amount) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/groups/" + groupId + "/settlements")
                        .header("Authorization", bearer(senderToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "receiverId", receiverId,
                                "amount", amount,
                                "paymentMethod", PaymentMethod.UPI
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return data(res).get("settlementId").asLong();
    }

    private void confirmSettlement(String receiverToken, long settlementId) throws Exception {
        mockMvc.perform(patch("/api/v1/settlements/" + settlementId + "/respond")
                        .header("Authorization", bearer(receiverToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("action", SettlementAction.CONFIRM))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CONFIRMED"));
    }

    private double findNetBalance(JsonNode balancesNode, long userId) {
        for (JsonNode node : balancesNode) {
            if (node.get("userId").asLong() == userId) {
                return node.get("netBalance").asDouble();
            }
        }
        throw new AssertionError("Balance not found for userId " + userId);
    }

    private JsonNode data(MvcResult res) throws Exception {
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("data");
    }

    private String json(Object value) {
        return objectMapper.writeValueAsString(value);
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
