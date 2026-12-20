import { apiRequest } from "./api.js";
import { CONFIG } from "./config.js";
import {
  initAppShell,
  renderEmptyState,
  renderErrorBanner,
  renderLoading,
  renderStatusBadge,
  updateUnreadBadges,
} from "./ui.js";
import { escapeHtml, formatRelativeTime, setButtonLoading, showToast } from "./utils.js";

initAppShell({ activePage: "notifications", title: "Notifications" });

const root = document.getElementById("notifications-root");
let pollTimer = null;
let lastLoadedAt = null;
let activeFilter = "all";
let cachedItems = [];
let cachedUnread = 0;

const TYPE_META = {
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

function renderTypeActions(n) {
  const buttons = [];

  if (n.type === "GROUP_INVITATION") {
    if (n.resolvedStatus === "PENDING") {
      buttons.push(`<button type="button" class="btn btn--primary btn--sm" data-inv-accept="${n.referenceId}" data-notif-id="${n.id}">Accept</button>`);
      buttons.push(`<button type="button" class="btn btn--danger-outline btn--sm" data-inv-decline="${n.referenceId}" data-notif-id="${n.id}">Decline</button>`);
    } else if (n.resolvedStatus) {
      buttons.push(renderStatusBadge(n.resolvedStatus));
    }
  } else if (n.type === "SETTLEMENT_REQUESTED") {
    if (n.resolvedStatus === "PENDING") {
      buttons.push(`<button type="button" class="btn btn--primary btn--sm" data-set-confirm="${n.referenceId}" data-notif-id="${n.id}">Confirm Receipt</button>`);
      buttons.push(`<button type="button" class="btn btn--danger-outline btn--sm" data-set-reject="${n.referenceId}" data-notif-id="${n.id}">Reject</button>`);
    } else if (n.resolvedStatus) {
      buttons.push(renderStatusBadge(n.resolvedStatus));
    }
  } else if (
    (n.type === "EXPENSE_ADDED" || n.type === "EXPENSE_UPDATED") &&
    n.groupId
  ) {
    buttons.push(`<a href="group-details.html?groupId=${encodeURIComponent(n.groupId)}&tab=expenses" class="btn btn--secondary btn--sm">View Expenses</a>`);
  } else if (
    (n.type === "SETTLEMENT_CONFIRMED" || n.type === "SETTLEMENT_REJECTED")
  ) {
    buttons.push(`<a href="settlements.html" class="btn btn--secondary btn--sm">View Settlements</a>`);
  } else if (
    (n.type === "INVITATION_ACCEPTED" || n.type === "INVITATION_REJECTED") &&
    n.groupId
  ) {
    buttons.push(`<a href="group-details.html?groupId=${encodeURIComponent(n.groupId)}&tab=members" class="btn btn--secondary btn--sm">View Members</a>`);
  }

  if (!n.read) {
    buttons.push(`<button type="button" class="btn btn--ghost btn--sm" data-mark-read="${n.id}">Mark as read</button>`);
  }

  return buttons.length > 0 ? `<div class="notif-row__actions">${buttons.join("")}</div>` : "";
}

async function fetchNotifications({ silent = false } = {}) {
  if (!silent) {
    root.innerHTML = renderLoading("Loading notifications…");
  }
  try {
    const res = await apiRequest("/notifications", "GET");
    cachedItems = Array.isArray(res.data?.items) ? res.data.items : [];
    cachedUnread = Number(res.data?.unreadCount ?? cachedItems.filter((i) => !i.read).length);
    lastLoadedAt = new Date();
    updateUnreadBadges(cachedUnread);
    renderNotifications();
  } catch (err) {
    if (!silent) {
      root.innerHTML = renderErrorBanner(err.message || "Could not load notifications.", "notif-retry-btn");
      document.getElementById("notif-retry-btn")?.addEventListener("click", () => fetchNotifications());
    }
  }
}

function renderNotifications() {
  const shown = activeFilter === "unread" ? cachedItems.filter((n) => !n.read) : cachedItems;
  const syncLabel = lastLoadedAt
    ? `Auto-refreshes every 20s · Last synced ${lastLoadedAt.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })}`
    : "Auto-refreshes every 20s";

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-header__title">Notifications</h2>
        <p class="page-header__subtitle">${escapeHtml(syncLabel)}</p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn--secondary btn--sm" id="notif-refresh-btn">Refresh</button>
        <button type="button" class="btn btn--primary btn--sm" id="notif-read-all-btn" ${
          cachedUnread === 0 ? "disabled" : ""
        }>Mark all read</button>
      </div>
    </div>

    <div class="tabs" style="margin-bottom:var(--space-5);">
      <button type="button" class="tab-btn" data-filter="all" aria-selected="${activeFilter === "all"}">All (${cachedItems.length})</button>
      <button type="button" class="tab-btn" data-filter="unread" aria-selected="${activeFilter === "unread"}">Unread (${cachedUnread})</button>
    </div>

    <div class="card">
      ${
        shown.length === 0
          ? renderEmptyState({
              icon: "🔔",
              title: activeFilter === "unread" ? "You're all caught up!" : "No notifications yet",
              description:
                activeFilter === "unread"
                  ? "All notifications have been read."
                  : "Invitations, expenses, and payment updates will appear here.",
            })
          : `<div class="item-list">
              ${shown
                .map((n) => {
                  const meta = TYPE_META[n.type] || {
                    icon: "🔔",
                    bg: "#F1F5F9",
                    color: "#475569",
                    label: n.type,
                  };
                  return `
                    <article class="notif-row ${n.read ? "" : "is-unread"}">
                      <div class="item-row__icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
                      <div class="item-row__main">
                        <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                          <span class="font-semibold">${escapeHtml(n.title)}</span>
                          <span class="badge badge--neutral">${escapeHtml(meta.label)}</span>
                        </div>
                        <p class="text-sm text-secondary" style="margin-top:2px;">${escapeHtml(n.message)}</p>
                        <p class="text-xs text-muted" style="margin-top:4px;">${formatRelativeTime(n.createdAt)}</p>
                        ${renderTypeActions(n)}
                      </div>
                      ${n.read ? "" : '<span class="notif-row__dot" title="Unread" aria-label="Unread"></span>'}
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  document.getElementById("notif-refresh-btn")?.addEventListener("click", () => fetchNotifications({ silent: false }));

  document.getElementById("notif-read-all-btn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    setButtonLoading(btn, true, "Updating…");
    try {
      await apiRequest("/notifications/read-all", "POST");
      showToast("All notifications marked as read", "success");
      await fetchNotifications({ silent: true });
    } catch (err) {
      showToast(err.message, "error");
      setButtonLoading(btn, false);
    }
  });

  root.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter;
      renderNotifications();
    });
  });

  root.querySelectorAll("[data-mark-read]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await apiRequest(`/notifications/${btn.dataset.markRead}/read`, "POST");
        await fetchNotifications({ silent: true });
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  root.querySelectorAll("[data-inv-accept]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setButtonLoading(btn, true, "Accepting…");
      try {
        const res = await apiRequest(`/invitations/${btn.dataset.invAccept}/accept`, "POST");
        await apiRequest(`/notifications/${btn.dataset.notifId}/read`, "POST");
        showToast(res.message || "Invitation accepted!", "success");
        await fetchNotifications({ silent: true });
      } catch (err) {
        showToast(err.message, "error");
        setButtonLoading(btn, false);
      }
    });
  });

  root.querySelectorAll("[data-inv-decline]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setButtonLoading(btn, true, "Declining…");
      try {
        await apiRequest(`/invitations/${btn.dataset.invDecline}/decline`, "POST");
        await apiRequest(`/notifications/${btn.dataset.notifId}/read`, "POST");
        showToast("Invitation declined", "info");
        await fetchNotifications({ silent: true });
      } catch (err) {
        showToast(err.message, "error");
        setButtonLoading(btn, false);
      }
    });
  });

  root.querySelectorAll("[data-set-confirm]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setButtonLoading(btn, true, "Confirming…");
      try {
        const res = await apiRequest(`/settlements/${btn.dataset.setConfirm}/confirm`, "POST");
        await apiRequest(`/notifications/${btn.dataset.notifId}/read`, "POST");
        showToast(res.message || "Payment confirmed!", "success");
        await fetchNotifications({ silent: true });
      } catch (err) {
        showToast(err.message, "error");
        setButtonLoading(btn, false);
      }
    });
  });

  root.querySelectorAll("[data-set-reject]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setButtonLoading(btn, true, "Rejecting…");
      try {
        await apiRequest(`/settlements/${btn.dataset.setReject}/reject`, "POST");
        await apiRequest(`/notifications/${btn.dataset.notifId}/read`, "POST");
        showToast("Payment rejected", "info");
        await fetchNotifications({ silent: true });
      } catch (err) {
        showToast(err.message, "error");
        setButtonLoading(btn, false);
      }
    });
  });
}

// Poll every 20s while page is active
function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (document.visibilityState === "visible") {
      fetchNotifications({ silent: true });
    }
  }, CONFIG.NOTIFICATION_POLL_MS);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    fetchNotifications({ silent: true });
  }
});

fetchNotifications();
startPolling();
