# SettleUp API Contract (Frontend Integration Reference)

> **Base URL:** `http://localhost:8080/api/v1`  
> **Frontend Dev Origin:** `http://localhost:5500` (also `http://127.0.0.1:5500`)  
> **Auth:** JWT Bearer token (`Authorization: Bearer <accessToken>`)  
> **Format:** JSON (`camelCase`), currency INR (`₹`), amounts rounded to `<= 2` decimals, dates `YYYY-MM-DD`, timestamps ISO-8601.

---

## 1. Standard Response Envelope

### Success
```json
{
  "success": true,
  "message": "Human-readable summary",
  "data": { ... }
}
```

### Error
```json
{
  "success": false,
  "message": "Validation or business error summary",
  "data": null,
  "errors": {
    "fieldName": "Field-specific error message"
  }
}
```

> **Note (Integration Check):** The current Spring Boot `GlobalExceptionHandler` on commit `e950b1d` returns bean-validation field maps inside `data` (`{ "success": false, "message": "...", "data": { "field": "msg" } }`). `frontend/js/api.js` safely reads `result.errors || (object map in result.data)` so both shapes surface properly in `error.details`.

---

## 2. Enums

| Enum | Contract Values |
|---|---|
| `GroupCategory` | `TRIP`, `HOME`, `FRIENDS`, `OTHER` |
| `ExpenseCategory` | `FOOD`, `TRAVEL`, `RENT`, `OTHER` |
| `SplitType` | `EQUAL`, `EXACT`, `PERCENTAGE` |
| `GroupRole` | `ADMIN`, `MEMBER` |
| `InvitationStatus` | `PENDING`, `ACCEPTED`, `REJECTED` |
| `SettlementStatus` | `PENDING`, `CONFIRMED`, `REJECTED` |
| `PaymentMethod` | `UPI`, `CASH`, `BANK_TRANSFER`, `OTHER` |
| `NotificationType` | `GROUP_INVITATION`, `INVITATION_ACCEPTED`, `INVITATION_REJECTED`, `EXPENSE_ADDED`, `EXPENSE_UPDATED`, `EXPENSE_DELETED`, `SETTLEMENT_REQUESTED`, `SETTLEMENT_CONFIRMED`, `SETTLEMENT_REJECTED`, `MEMBER_REMOVED`, `GROUP_ARCHIVED` |

> **Backend Enum Alignment Note:** On commit `e950b1d`, `src/main/java/com/settleup/settle/enums/` defines `GroupCategory` as `TRIP, HOME, COUPLE, WORK, EVENT, OTHER` and `ExpenseCategory` as `FOOD, TRAVEL, ACCOMMODATION, UTILITIES, SHOPPING, ENTERTAINMENT, HEALTH, OTHER` (and includes `CANCELLED` on `InvitationStatus` and `CARD` on `PaymentMethod`). The frontend displays and submits the contract values above (`TRIP`, `HOME`, `FRIENDS`, `OTHER` and `FOOD`, `TRAVEL`, `RENT`, `OTHER`); align backend enums before switching `USE_MOCK_API` to `false`.

---

## 3. Endpoints

### Authentication (Public)
| Method | Endpoint | Request Body | Response `data` |
|---|---|---|---|
| `POST` | `/auth/register` | `{ name, email, password }` (omit `confirmPassword`) | `{ userId, name, email }` |
| `POST` | `/auth/login` | `{ email, password }` | `{ accessToken, tokenType, expiresInMs, user: { userId, name, email } }` |

### Users (Protected)
| Method | Endpoint | Request Body | Response `data` |
|---|---|---|---|
| `GET` | `/users/me` | — | `{ userId, name, email }` |
| `PUT` | `/users/me` | `{ name }` | `{ userId, name, email }` |
| `PUT` | `/users/me/password` | `{ currentPassword, newPassword }` | `null` |

### Dashboard (Protected)
| Method | Endpoint | Response `data` |
|---|---|---|
| `GET` | `/dashboard` | `{ totalOwedToYou, totalYouOwe, netBalance, totalGroups, totalExpenses, pendingInvitationsCount, categoryBreakdown: [{ category, amount, percentage }], groups: [...], recentActivity: [...], pendingInvitations: [...] }` |

### Groups & Members (Protected)
| Method | Endpoint | Request Body | Response `data` |
|---|---|---|---|
| `GET` | `/groups` | — | `[GroupSummary]` |
| `POST` | `/groups` | `{ name, description, category }` | `GroupDetail` |
| `GET` | `/groups/{groupId}` | — | `GroupDetail` (includes `members`, `invitations`, `summary`, `myBalance`) |
| `PUT` | `/groups/{groupId}` | `{ name, description, category }` | `GroupDetail` |
| `DELETE` | `/groups/{groupId}` | — | `null` (archives/deletes group; ADMIN only) |
| `GET` | `/groups/{groupId}/members` | — | `[{ userId, name, email, role, joinedAt, active }]` |
| `DELETE` | `/groups/{groupId}/members/{userId}` | — | `null` (ADMIN only) |

### Invitations (Protected)
| Method | Endpoint | Request Body | Response `data` |
|---|---|---|---|
| `GET` | `/invitations` | — | `[Invitation]` (invitations received by current user) |
| `GET` | `/groups/{groupId}/invitations` | — | `[Invitation]` (sent invitations for the group) |
| `POST` | `/groups/{groupId}/invitations` | `{ email }` | `Invitation` |
| `POST` | `/invitations/{invitationId}/accept` | — | `Invitation` |
| `POST` | `/invitations/{invitationId}/decline` | — | `Invitation` |

### Expenses (Protected)
| Method | Endpoint | Request Body | Response `data` |
|---|---|---|---|
| `GET` | `/groups/{groupId}/expenses` | — | `[Expense]` |
| `GET` | `/groups/{groupId}/expenses/{expenseId}` (alias: `/expenses/{expenseId}`) | — | `Expense` |
| `POST` | `/groups/{groupId}/expenses` | `{ title, description, amount, category, paidBy, splitType, expenseDate, splits: [{ userId, amount?, percentage? }] }` | `Expense` |
| `PUT` | `/groups/{groupId}/expenses/{expenseId}` (alias: `/expenses/{expenseId}`) | Same as create | `Expense` |
| `DELETE` | `/groups/{groupId}/expenses/{expenseId}` (alias: `/expenses/{expenseId}`) | — | `null` |

### Balances & Simplify (Protected)
| Method | Endpoint | Response `data` |
|---|---|---|
| `GET` | `/groups/{groupId}/balances` | `{ groupId, groupName, currency: "INR", totalExpense, myBalance, balances: [{ userId, name, email, totalPaid, totalShare, settledPaid, settledReceived, netBalance }] }` |
| `GET` | `/groups/{groupId}/simplify` | `{ groupId, transactions: [{ fromUserId, fromUserName, toUserId, toUserName, amount }] }` |

> The frontend NEVER computes debt simplification in JavaScript; it renders `/groups/{groupId}/balances` and `/groups/{groupId}/simplify` directly as returned by the API.

### Settlements (Protected)
| Method | Endpoint | Request Body | Response `data` |
|---|---|---|---|
| `GET` | `/settlements` | Optional `?groupId=&status=` | `{ pendingToPay: [...], awaitingConfirmation: [...], history: [...], all: [...] }` |
| `GET` | `/groups/{groupId}/settlements` | — | `[Settlement]` |
| `POST` | `/groups/{groupId}/settlements` | `{ receiverId, amount, paymentMethod, note }` | `Settlement` (`status: "PENDING"`) |
| `POST` | `/settlements/{settlementId}/confirm` | — | `Settlement` (`status: "CONFIRMED"`, receiver only) |
| `POST` | `/settlements/{settlementId}/reject` | — | `Settlement` (`status: "REJECTED"`, receiver only) |

### Notifications (Protected)
| Method | Endpoint | Response `data` |
|---|---|---|
| `GET` | `/notifications` | `{ unreadCount, items: [{ id, type, title, message, referenceId, groupId, read, createdAt, actionRequired }] }` |
| `POST` | `/notifications/{notificationId}/read` | `Notification` |
| `POST` | `/notifications/read-all` | `{ unreadCount: 0 }` |

### History (Protected)
| Method | Endpoint | Query Params | Response `data` |
|---|---|---|---|
| `GET` | `/history` | `groupId`, `type` (`EXPENSE` \| `SETTLEMENT`), `category`, `fromDate`, `toDate` | `{ items: [HistoryItem], totalCount }` |
