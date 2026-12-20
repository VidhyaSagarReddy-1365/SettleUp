/**
 * Application constants and enum metadata aligned with the Spring Boot backend.
 * No mock or dummy data is used anywhere in the application.
 */
export const APP_CONFIG = {
  API_BASE_URL:
    typeof window !== "undefined" &&
    (window.location.port === "8080" || window.location.port === "5173")
      ? "/api/v1"
      : "http://localhost:8080/api/v1",
  APP_NAME: "SettleUp",
  CURRENCY: "INR",
  CURRENCY_SYMBOL: "₹",
  NOTIFICATION_POLL_MS: 20000,
  STORAGE_KEYS: {
    TOKEN: "settleup_token",
    USER: "settleup_user",
  },
  GROUP_CATEGORIES: ["TRIP", "HOME", "FRIENDS", "COUPLE", "WORK", "EVENT", "OTHER"],
  EXPENSE_CATEGORIES: [
    "FOOD",
    "TRAVEL",
    "RENT",
    "ACCOMMODATION",
    "UTILITIES",
    "SHOPPING",
    "ENTERTAINMENT",
    "HEALTH",
    "OTHER",
  ],
  SPLIT_TYPES: ["EQUAL", "EXACT", "PERCENTAGE"],
  PAYMENT_METHODS: ["UPI", "CASH", "BANK_TRANSFER", "CARD", "OTHER"],
};

export const CATEGORY_META = {
  TRIP: { label: "Trip", icon: "✈️", color: "#0284C7", bg: "#E0F2FE" },
  HOME: { label: "Home", icon: "🏠", color: "#15803D", bg: "#DCFCE7" },
  FRIENDS: { label: "Friends", icon: "👥", color: "#7C3AED", bg: "#EDE9FE" },
  COUPLE: { label: "Couple", icon: "💞", color: "#DB2777", bg: "#FCE7F3" },
  WORK: { label: "Work", icon: "💼", color: "#0369A1", bg: "#E0F2FE" },
  EVENT: { label: "Event", icon: "🎉", color: "#B45309", bg: "#FEF3C7" },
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

export const NOTIFICATION_TYPE_META = {
  GROUP_INVITATION: { icon: "✉️", bg: "#FEF3C7", color: "#B45309", label: "Invitation" },
  INVITATION_ACCEPTED: { icon: "🤝", bg: "#DCFCE7", color: "#15803D", label: "Member Joined" },
  INVITATION_REJECTED: { icon: "↩️", bg: "#FEE2E2", color: "#DC2626", label: "Invite Declined" },
  EXPENSE_ADDED: { icon: "🧾", bg: "#E0F2FE", color: "#0284C7", label: "Expense Added" },
  EXPENSE_UPDATED: { icon: "✏️", bg: "#E0F2FE", color: "#0284C7", label: "Expense Updated" },
  EXPENSE_DELETED: { icon: "🗑️", bg: "#FEE2E2", color: "#DC2626", label: "Expense Deleted" },
  SETTLEMENT_REQUESTED: { icon: "💸", bg: "#FEF3C7", color: "#B45309", label: "Payment Pending" },
  SETTLEMENT_CONFIRMED: { icon: "✅", bg: "#DCFCE7", color: "#15803D", label: "Payment Confirmed" },
  SETTLEMENT_REJECTED: { icon: "❌", bg: "#FEE2E2", color: "#DC2626", label: "Payment Rejected" },
  MEMBER_REMOVED: { icon: "👤", bg: "#F1F5F9", color: "#475569", label: "Member Removed" },
  GROUP_ARCHIVED: { icon: "📦", bg: "#F1F5F9", color: "#475569", label: "Group Archived" },
};
