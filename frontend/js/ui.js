import { CONFIG } from "./config.js";
import {
  refreshUnreadBadge,
  renderNavbarAndSidebar,
  startBadgePolling,
  syncShellUser,
  updateUnreadBadges,
} from "./navbar.js";
import {
  clearAuthSession,
  escapeHtml,
  resolvePageUrl,
} from "./utils.js";

export { refreshUnreadBadge, syncShellUser, updateUnreadBadges };

/**
 * Mount the shared sidebar, sticky navbar (with bell + unread badge), and footer
 * around the `<main>` element of any authenticated page.
 */
export function initAppShell({ activePage, title = "SettleUp" } = {}) {
  renderNavbarAndSidebar({ activePage, title });

  const footerMount = document.getElementById("footer-mount");
  if (footerMount) {
    footerMount.innerHTML = `
      <footer class="app-footer">
        <span>© ${new Date().getFullYear()} SettleUp · Smart Expense Splitting</span>
        <span>All amounts in INR (₹) · ${CONFIG.USE_MOCK_API ? "Demo Mock Mode" : "Connected to API"}</span>
      </footer>
    `;
  }

  // Mobile drawer toggle
  const sidebar = document.getElementById("app-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const menuBtn = document.getElementById("mobile-menu-btn");

  const setDrawerOpen = (open) => {
    sidebar?.classList.toggle("is-open", open);
    backdrop?.classList.toggle("is-open", open);
    menuBtn?.setAttribute("aria-expanded", String(open));
  };

  menuBtn?.addEventListener("click", () => {
    setDrawerOpen(!sidebar?.classList.contains("is-open"));
  });
  backdrop?.addEventListener("click", () => setDrawerOpen(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebar?.classList.contains("is-open")) {
      setDrawerOpen(false);
    }
  });

  // Logout
  document.getElementById("sidebar-logout-btn")?.addEventListener("click", async () => {
    const confirmed = await confirmDialog({
      title: "Log out of SettleUp?",
      message: "You will need to sign in again to view your groups and balances.",
      confirmText: "Log Out",
      tone: "danger",
    });
    if (confirmed) {
      clearAuthSession();
      window.location.href = resolvePageUrl("pages/login.html");
    }
  });

  // Fetch initial unread notification badge & poll every 20s while visible
  refreshUnreadBadge();
  startBadgePolling();
}

/**
 * Open a native `<dialog>` modal with backdrop click close support.
 */
export function openModal(dialogEl) {
  if (!dialogEl) return;
  if (!dialogEl.dataset.backdropBound) {
    dialogEl.addEventListener("click", (e) => {
      if (e.target === dialogEl) {
        dialogEl.close();
      }
    });
    dialogEl.dataset.backdropBound = "true";
  }
  if (!dialogEl.open) dialogEl.showModal();
}

export function closeModal(dialogEl) {
  if (dialogEl && dialogEl.open) dialogEl.close();
}

/**
 * Reusable accessible confirmation dialog returning a Promise<boolean>.
 */
export function confirmDialog({
  title = "Are you sure?",
  message = "This action cannot be undone.",
  confirmText = "Confirm",
  cancelText = "Cancel",
  tone = "primary",
} = {}) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "modal";
    dialog.setAttribute("aria-labelledby", "confirm-modal-title");
    dialog.innerHTML = `
      <div class="modal__header">
        <h2 class="modal__title" id="confirm-modal-title">${escapeHtml(title)}</h2>
        <button type="button" class="btn-icon" data-cancel aria-label="Close">&times;</button>
      </div>
      <div class="modal__body">
        <p class="text-secondary">${escapeHtml(message)}</p>
      </div>
      <div class="modal__footer">
        <button type="button" class="btn btn--secondary" data-cancel>${escapeHtml(cancelText)}</button>
        <button type="button" class="btn ${tone === "danger" ? "btn--danger" : "btn--primary"}" data-confirm>${escapeHtml(
          confirmText
        )}</button>
      </div>
    `;

    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(result);
    };

    dialog.querySelectorAll("[data-cancel]").forEach((btn) =>
      btn.addEventListener("click", () => done(false))
    );
    dialog.querySelector("[data-confirm]").addEventListener("click", () => done(true));
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      done(false);
    });
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) done(false);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
  });
}

/**
 * Render helpers for spinners, empty states, and error banners.
 */
export function renderLoading(message = "Loading data…") {
  return `
    <div class="loading-state" role="status" aria-live="polite">
      <div class="spinner" aria-hidden="true"></div>
      <p class="text-sm">${escapeHtml(message)}</p>
    </div>
  `;
}

export function renderEmptyState({ icon = "📭", title = "Nothing here yet", description = "", actionHtml = "" } = {}) {
  return `
    <div class="empty-state">
      <div class="empty-state__icon" aria-hidden="true">${icon}</div>
      <h3 class="empty-state__title">${escapeHtml(title)}</h3>
      ${description ? `<p class="empty-state__desc">${escapeHtml(description)}</p>` : ""}
      ${actionHtml}
    </div>
  `;
}

export function renderErrorBanner(message, retryId = null) {
  return `
    <div class="banner banner--error" role="alert">
      <span aria-hidden="true">⚠️</span>
      <div class="banner__content">${escapeHtml(message)}</div>
      ${
        retryId
          ? `<button type="button" class="btn btn--secondary btn--sm" id="${escapeHtml(retryId)}">Retry</button>`
          : ""
      }
    </div>
  `;
}

export function renderStatusBadge(status) {
  const map = {
    PENDING: { cls: "badge--warning", label: "Pending" },
    ACCEPTED: { cls: "badge--success", label: "Accepted" },
    CONFIRMED: { cls: "badge--success", label: "Confirmed" },
    REJECTED: { cls: "badge--danger", label: "Rejected" },
    ADMIN: { cls: "badge--primary", label: "Admin" },
    MEMBER: { cls: "badge--neutral", label: "Member" },
  };
  const info = map[status] || { cls: "badge--neutral", label: status || "—" };
  return `<span class="badge ${info.cls}">${escapeHtml(info.label)}</span>`;
}
