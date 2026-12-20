import { CATEGORY_META, PAYMENT_METHOD_LABELS } from "./constants.js";

/**
 * Round a numeric value to at most 2 decimal places.
 */
export function round2(value) {
  const num = Number(value) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Format a numeric value as Indian Rupees (INR / ₹) with <= 2 decimal places.
 */
export function formatCurrency(amount, options = {}) {
  const { showSign = false, absolute = false } = options;
  const raw = round2(amount);
  const val = absolute ? Math.abs(raw) : raw;
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Math.abs(val) % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(val));

  if (absolute) return formatted;
  if (raw < 0) return `-${formatted}`;
  if (showSign && raw > 0) return `+${formatted}`;
  return formatted;
}

/**
 * Return today's calendar date as YYYY-MM-DD in local time.
 */
export function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Format a YYYY-MM-DD or ISO timestamp string into a friendly date label.
 */
export function formatDate(input, includeTime = false) {
  if (!input) return "—";
  const str = String(input);
  const date = str.length === 10 ? new Date(`${str}T00:00:00`) : new Date(str);
  if (Number.isNaN(date.getTime())) return str;
  const dateOpts = { day: "numeric", month: "short", year: "numeric" };
  if (includeTime) {
    return date.toLocaleString("en-IN", { ...dateOpts, hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-IN", dateOpts);
}

/**
 * Format an ISO timestamp into a compact relative label (e.g. "5m ago", "2d ago").
 */
export function formatRelativeTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDate(isoString);
}

/**
 * Extract up to 2 uppercase initials from a display name.
 */
export function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getCategoryMeta(category) {
  return CATEGORY_META[category] || CATEGORY_META.OTHER;
}

export function getPaymentMethodLabel(method) {
  return PAYMENT_METHOD_LABELS[method] || method || "Other";
}

export function getAvatarTone(seed = 0) {
  const str = String(seed);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % 6;
  }
  return `avatar--tone-${Math.abs(hash) % 6}`;
}
