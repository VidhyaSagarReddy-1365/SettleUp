/**
 * SettleUp Frontend Configuration
 * --------------------------------
 * Toggle `USE_MOCK_API` to `false` to talk directly to the Spring Boot backend
 * running at `API_BASE_URL`. Keep it `true` for standalone frontend testing
 * with the stateful mock adapter under `frontend/mock/`.
 */
export const CONFIG = {
  API_BASE_URL: "http://localhost:8080/api/v1",
  USE_MOCK_API: true,
  APP_NAME: "SettleUp",
  CURRENCY: "INR",
  CURRENCY_SYMBOL: "₹",
  NOTIFICATION_POLL_MS: 20000,
  STORAGE_KEYS: {
    TOKEN: "settleup_token",
    USER: "settleup_user",
    MOCK_DB: "settleup_mock_db_v1",
  },
  ENUMS: {
    GROUP_CATEGORIES: ["TRIP", "HOME", "FRIENDS", "OTHER"],
    EXPENSE_CATEGORIES: ["FOOD", "TRAVEL", "RENT", "OTHER"],
    SPLIT_TYPES: ["EQUAL", "EXACT", "PERCENTAGE"],
    PAYMENT_METHODS: ["UPI", "CASH", "BANK_TRANSFER", "OTHER"],
    INVITATION_STATUSES: ["PENDING", "ACCEPTED", "REJECTED"],
    SETTLEMENT_STATUSES: ["PENDING", "CONFIRMED", "REJECTED"],
    GROUP_ROLES: ["ADMIN", "MEMBER"],
    NOTIFICATION_TYPES: [
      "GROUP_INVITATION",
      "INVITATION_ACCEPTED",
      "INVITATION_REJECTED",
      "EXPENSE_ADDED",
      "EXPENSE_UPDATED",
      "EXPENSE_DELETED",
      "SETTLEMENT_REQUESTED",
      "SETTLEMENT_CONFIRMED",
      "SETTLEMENT_REJECTED",
      "MEMBER_REMOVED",
      "GROUP_ARCHIVED",
    ],
  },
};

export const CATEGORY_META = {
  // Group categories
  TRIP: { label: "Trip", icon: "✈️", color: "#0284C7", bg: "#E0F2FE" },
  HOME: { label: "Home", icon: "🏠", color: "#15803D", bg: "#DCFCE7" },
  FRIENDS: { label: "Friends", icon: "👥", color: "#7C3AED", bg: "#EDE9FE" },
  // Expense categories
  FOOD: { label: "Food", icon: "🍽️", color: "#EA580C", bg: "#FFEDD5" },
  TRAVEL: { label: "Travel", icon: "🚕", color: "#0284C7", bg: "#E0F2FE" },
  RENT: { label: "Rent", icon: "🏡", color: "#15803D", bg: "#DCFCE7" },
  OTHER: { label: "Other", icon: "🧾", color: "#475569", bg: "#F1F5F9" },
};

export const PAYMENT_METHOD_LABELS = {
  UPI: "UPI",
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  OTHER: "Other",
};
