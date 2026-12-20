import { CATEGORY_META, CONFIG, PAYMENT_METHOD_LABELS } from "./config.js";

/**
 * Round a numeric value to at most 2 decimal places.
 */
export function round2(value) {
  const num = Number(value) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Format an amount in Indian Rupees (INR / ₹) with <= 2 decimal places.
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
 * Escape HTML special characters to prevent XSS in template rendering.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Return today's date as YYYY-MM-DD in local time.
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
  const date = input.length === 10 ? new Date(`${input}T00:00:00`) : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  const dateOpts = { day: "numeric", month: "short", year: "numeric" };
  if (includeTime) {
    return date.toLocaleString("en-IN", { ...dateOpts, hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-IN", dateOpts);
}

/**
 * Format a timestamp into a compact relative string (e.g. "5m ago", "2d ago").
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
 * Extract initials (up to 2 letters) from a full name.
 */
export function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Get category metadata with safe fallback.
 */
export function getCategoryMeta(category) {
  return CATEGORY_META[category] || CATEGORY_META.OTHER;
}

/**
 * Get human-readable label for a payment method enum.
 */
export function getPaymentMethodLabel(method) {
  return PAYMENT_METHOD_LABELS[method] || method || "Other";
}

/**
 * Read a URL query parameter from the current window location.
 */
export function getQueryParam(key) {
  return new URLSearchParams(window.location.search).get(key);
}

/**
 * Normalize a page URL relative to the current directory (works whether loaded
 * from `/index.html` or `/pages/*.html`).
 */
export function resolvePageUrl(pagePath) {
  const inPagesDir = window.location.pathname.includes("/pages/");
  const clean = pagePath.replace(/^\//, "");
  if (inPagesDir) {
    if (clean === "index.html") return "../index.html";
    if (clean.startsWith("pages/")) return clean.replace(/^pages\//, "");
    return `../${clean}`;
  }
  return clean;
}

/**
 * Display a transient toast notification.
 */
export function showToast(message, type = "info", durationMs = 3600) {
  let region = document.getElementById("toast-region");
  if (!region) {
    region = document.createElement("div");
    region.id = "toast-region";
    region.className = "toast-region";
    region.setAttribute("aria-live", "polite");
    region.setAttribute("aria-atomic", "true");
    document.body.appendChild(region);
  }

  const icons = {
    success: "✓",
    error: "!",
    warning: "!",
    info: "i",
  };

  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.innerHTML = `
    <span class="toast__icon" aria-hidden="true">${icons[type] || "i"}</span>
    <span class="toast__message">${escapeHtml(message)}</span>
    <button type="button" class="toast__close" aria-label="Dismiss notification">&times;</button>
  `;

  const remove = () => {
    toast.classList.add("toast--leaving");
    setTimeout(() => toast.remove(), 220);
  };

  toast.querySelector(".toast__close").addEventListener("click", remove);
  region.appendChild(toast);
  if (durationMs > 0) {
    setTimeout(remove, durationMs);
  }
}

/**
 * Display field-level API error details inside a form and return whether any were mapped.
 */
export function applyFormErrors(form, details) {
  clearFormErrors(form);
  if (!details || typeof details !== "object") return false;
  let matched = false;
  Object.entries(details).forEach(([field, msg]) => {
    const input = form.querySelector(`[name="${CSS.escape(field)}"]`);
    if (input) {
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      let hint = form.querySelector(`[data-error-for="${CSS.escape(field)}"]`);
      if (!hint) {
        hint = document.createElement("p");
        hint.className = "field-error";
        hint.dataset.errorFor = field;
        hint.setAttribute("role", "alert");
        input.closest(".form-group")?.appendChild(hint);
      }
      hint.textContent = String(msg);
      matched = true;
    }
  });
  return matched;
}

/**
 * Clear inline validation errors from a form.
 */
export function clearFormErrors(form) {
  if (!form) return;
  form.querySelectorAll(".is-invalid").forEach((el) => {
    el.classList.remove("is-invalid");
    el.removeAttribute("aria-invalid");
  });
  form.querySelectorAll("[data-error-for]").forEach((el) => {
    el.textContent = "";
  });
}

/**
 * Set a submit button into loading state.
 */
export function setButtonLoading(btn, isLoading, loadingText = "Please wait…") {
  if (!btn) return;
  if (isLoading) {
    btn.dataset.originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> ${escapeHtml(loadingText)}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.originalText) {
      btn.innerHTML = btn.dataset.originalText;
    }
  }
}

/**
 * Deterministic avatar color class based on a user ID or name.
 */
export function getAvatarTone(seed = 0) {
  const str = String(seed);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % 6;
  }
  return `avatar--tone-${Math.abs(hash) % 6}`;
}

export function getAuthToken() {
  return sessionStorage.getItem(CONFIG.STORAGE_KEYS.TOKEN);
}

export function getStoredUser() {
  try {
    const raw = sessionStorage.getItem(CONFIG.STORAGE_KEYS.USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token, user) {
  if (token) sessionStorage.setItem(CONFIG.STORAGE_KEYS.TOKEN, token);
  if (user) sessionStorage.setItem(CONFIG.STORAGE_KEYS.USER, JSON.stringify(user));
}

export function clearAuthSession() {
  sessionStorage.removeItem(CONFIG.STORAGE_KEYS.TOKEN);
  sessionStorage.removeItem(CONFIG.STORAGE_KEYS.USER);
}

/**
 * Return a safe numeric ID from a user object regardless of `userId` vs `id`.
 */
export function getUserId(user) {
  if (!user) return null;
  return Number(user.userId ?? user.id);
}
