import { CONFIG } from "./config.js";
import { apiRequest } from "./api.js";
import {
  escapeHtml,
  getAvatarTone,
  getInitials,
  getStoredUser,
  getUserId,
  resolvePageUrl,
} from "./utils.js";

/**
 * Shared Navbar & Sidebar Active-State / Unread Badge Module
 */
export const NAV_ITEMS = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: "pages/dashboard.html",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`,
  },
  {
    key: "groups",
    label: "Groups",
    href: "pages/groups.html",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  },
  {
    key: "settlements",
    label: "Settlements",
    href: "pages/settlements.html",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3v20"/><path d="m21 7-4-4-4 4"/><path d="M7 21V1"/><path d="m3 17 4 4 4-4"/></svg>`,
  },
  {
    key: "history",
    label: "History",
    href: "pages/history.html",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>`,
  },
  {
    key: "notifications",
    label: "Notifications",
    href: "pages/notifications.html",
    hasBadge: true,
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  },
  {
    key: "profile",
    label: "Profile",
    href: "pages/profile.html",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>`,
  },
];

let unreadPollTimer = null;

/**
 * Derive the active sidebar item from the current filename when not explicitly passed.
 */
export function detectActivePage(fallback = "dashboard") {
  const file = (window.location.pathname.split("/").pop() || "").toLowerCase();
  if (file.startsWith("dashboard")) return "dashboard";
  if (
    file.startsWith("group") ||
    file.startsWith("add-expense") ||
    file.startsWith("edit-expense")
  ) {
    return "groups";
  }
  if (file.startsWith("settlement")) return "settlements";
  if (file.startsWith("history")) return "history";
  if (file.startsWith("notification")) return "notifications";
  if (file.startsWith("profile")) return "profile";
  return fallback;
}

/**
 * Render the top navigation bar (with bell + unread badge) and sidebar HTML.
 */
export function renderNavbarAndSidebar({ activePage, title = "SettleUp" } = {}) {
  const resolvedActive = activePage || detectActivePage("dashboard");
  const user = getStoredUser();
  const userId = getUserId(user);
  const userName = user?.name || "User";
  const userEmail = user?.email || "";
  const initials = getInitials(userName);
  const tone = getAvatarTone(userId || userName);

  const sidebarMount = document.getElementById("sidebar-mount");
  const topbarMount = document.getElementById("topbar-mount");

  if (sidebarMount) {
    sidebarMount.innerHTML = `
      <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
      <aside class="sidebar" id="app-sidebar" aria-label="Primary navigation">
        <a href="${resolvePageUrl("pages/dashboard.html")}" class="sidebar__brand">
          <span class="brand-mark" aria-hidden="true">₹</span>
          <span class="brand-name">Settle<span>Up</span></span>
        </a>
        <nav class="sidebar__nav">
          <span class="sidebar__section-label">Menu</span>
          ${NAV_ITEMS.map((item) => {
            const isActive = item.key === resolvedActive;
            return `
              <a href="${resolvePageUrl(item.href)}" class="nav-link ${isActive ? "is-active" : ""}" data-nav-key="${item.key}" ${
                isActive ? 'aria-current="page"' : ""
              }>
                ${item.icon}
                <span>${escapeHtml(item.label)}</span>
                ${
                  item.hasBadge
                    ? '<span class="nav-link__badge" id="sidebar-unread-badge" hidden aria-hidden="true"></span>'
                    : ""
                }
              </a>
            `;
          }).join("")}
        </nav>
        <div class="sidebar__footer">
          ${
            CONFIG.USE_MOCK_API
              ? '<div class="mock-pill" title="Using local mock API adapter (js/config.js)">Mock API Active</div>'
              : ""
          }
          <div class="sidebar__user">
            <span class="avatar ${tone}" id="sidebar-avatar">${escapeHtml(initials)}</span>
            <div class="sidebar__user-meta">
              <div class="sidebar__user-name" id="sidebar-user-name">${escapeHtml(userName)}</div>
              <div class="sidebar__user-email" id="sidebar-user-email">${escapeHtml(userEmail)}</div>
            </div>
          </div>
          <button type="button" class="btn btn--secondary btn--sm btn--block" id="sidebar-logout-btn">
            Log Out
          </button>
        </div>
      </aside>
    `;
  }

  if (topbarMount) {
    topbarMount.innerHTML = `
      <header class="topbar">
        <div class="topbar__left">
          <button type="button" class="btn-icon topbar__menu-btn" id="mobile-menu-btn" aria-label="Open navigation menu" aria-expanded="false" aria-controls="app-sidebar">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <h1 class="topbar__title">${escapeHtml(title)}</h1>
        </div>
        <div class="topbar__right">
          <a href="${resolvePageUrl("pages/notifications.html")}" class="btn-icon notif-bell" aria-label="Notifications" id="topbar-notif-link">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
            <span class="notif-bell__badge" id="topbar-unread-badge" hidden aria-hidden="true"></span>
          </a>
          <a href="${resolvePageUrl("pages/profile.html")}" class="topbar__profile-link">
            <span class="avatar avatar--sm ${tone}" id="topbar-avatar">${escapeHtml(initials)}</span>
            <span class="topbar__profile-name" id="topbar-user-name">${escapeHtml(userName)}</span>
          </a>
        </div>
      </header>
    `;
  }
}

/**
 * Update displayed name/avatar after profile edit without full reload.
 */
export function syncShellUser(user) {
  if (!user) return;
  const initials = getInitials(user.name);
  ["sidebar-user-name", "topbar-user-name"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = user.name;
  });
  const emailEl = document.getElementById("sidebar-user-email");
  if (emailEl) emailEl.textContent = user.email;
  ["sidebar-avatar", "topbar-avatar"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = initials;
  });
}

/**
 * Update unread notification badge visibility and count.
 * Completely hides the badge when `count <= 0`.
 */
export function updateUnreadBadges(count) {
  const n = Math.max(0, Number(count) || 0);
  const label = n > 99 ? "99+" : String(n);
  ["sidebar-unread-badge", "topbar-unread-badge"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (n === 0) {
      el.textContent = "";
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
    } else {
      el.textContent = label;
      el.hidden = false;
      el.setAttribute("aria-hidden", "false");
    }
  });
  const bellLink = document.getElementById("topbar-notif-link");
  if (bellLink) {
    bellLink.setAttribute(
      "aria-label",
      n > 0 ? `Notifications (${n} unread)` : "Notifications"
    );
  }
}

export async function refreshUnreadBadge() {
  try {
    const res = await apiRequest("/notifications", "GET");
    updateUnreadBadges(res.data?.unreadCount ?? 0);
  } catch {
    // Fail silently for background badge updates
  }
}

export function startBadgePolling() {
  if (unreadPollTimer) clearInterval(unreadPollTimer);
  unreadPollTimer = setInterval(() => {
    if (document.visibilityState === "visible") {
      refreshUnreadBadge();
    }
  }, CONFIG.NOTIFICATION_POLL_MS);
}
