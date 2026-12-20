/**
 * SettleUp Frontend Configuration
 * --------------------------------
 * `USE_MOCK_API` is set to `false` on the integrated-application branch so all
 * requests route to the Spring Boot backend at `API_BASE_URL`. Toggle to `true`
 * for standalone frontend testing against `frontend/mock/`.
 */
const SAME_ORIGIN_API =
  typeof window !== "undefined" &&
  window.location &&
  window.location.port === "8080" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

export const CONFIG = {
  API_BASE_URL: SAME_ORIGIN_API ? "/api/v1" : "http://localhost:8080/api/v1",
  USE_MOCK_API: false,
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
    INVITATION_STATUSES: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED"],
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
  COUPLE: { label: "Couple", icon: "💞", color: "#DB2777", bg: "#FCE7F3" },
  WORK: { label: "Work", icon: "💼", color: "#0369A1", bg: "#E0F2FE" },
  EVENT: { label: "Event", icon: "🎉", color: "#B45309", bg: "#FEF3C7" },
  // Expense categories
  FOOD: { label: "Food", icon: "🍽️", color: "#EA580C", bg: "#FFEDD5" },
  TRAVEL: { label: "Travel", icon: "🚕", color: "#0284C7", bg: "#E0F2FE" },
  RENT: { label: "Rent", icon: "🏡", color: "#15803D", bg: "#DCFCE7" },
  ACCOMMODATION: { label: "Stay", icon: "🏨", color: "#0F766E", bg: "#CCFBF1" },
  UTILITIES: { label: "Utilities", icon: "⚡", color: "#CA8A04", bg: "#FEF9C3" },
  SHOPPING: { label: "Shopping", icon: "🛍️", color: "#9333EA", bg: "#F3E8FF" },
  ENTERTAINMENT: { label: "Entertainment", icon: "🎬", color: "#E11D48", bg: "#FFE4E6" },
  HEALTH: { label: "Health", icon: "🩺", color: "#059669", bg: "#D1FAE5" },
  OTHER: { label: "Other", icon: "🧾", color: "#475569", bg: "#F1F5F9" },
};

export const PAYMENT_METHOD_LABELS = {
  UPI: "UPI",
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  CARD: "Card",
  OTHER: "Other",
};
