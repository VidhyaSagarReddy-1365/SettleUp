import { apiRequest } from "./api.js";
import { CONFIG } from "./config.js";
import { closeModal, openModal, renderEmptyState, renderStatusBadge } from "./ui.js";
import {
  applyFormErrors,
  clearFormErrors,
  escapeHtml,
  formatDate,
  getAvatarTone,
  getInitials,
  setButtonLoading,
  showToast,
} from "./utils.js";

/**
 * Render the Members & Invitations tab distinguishing accepted members
 * vs. pending / rejected invitations.
 */
export function renderMembersTab({ group, members = [], invitations = [], currentUserId, onRemoveMember, onOpenInvite }) {
  const isAdmin = group.myRole === "ADMIN";
  const pendingInvites = invitations.filter((inv) => inv.status === "PENDING");
  const resolvedInvites = invitations.filter((inv) => inv.status !== "PENDING");

  const container = document.getElementById("tab-panel-members");
  if (!container) return;

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-3);margin-bottom:var(--space-5);">
      <div>
        <h3 style="font-size:var(--text-lg);">Group Members &amp; Invitations</h3>
        <p class="text-xs text-muted">${members.length} accepted · ${pendingInvites.length} pending invitation${pendingInvites.length === 1 ? "" : "s"}</p>
      </div>
      <button type="button" class="btn btn--primary btn--sm" id="members-invite-btn">+ Invite Member</button>
    </div>

    <div class="card" style="margin-bottom:var(--space-5);">
      <div class="card__header">
        <h4 class="card__title">Accepted Members (${members.length})</h4>
      </div>
      <div class="item-list">
        ${members
          .map((m) => {
            const isMe = Number(m.userId) === Number(currentUserId);
            const canRemove = isAdmin && !isMe && m.role !== "ADMIN";
            return `
              <div class="item-row">
                <span class="avatar ${getAvatarTone(m.userId)}">${escapeHtml(getInitials(m.name))}</span>
                <div class="item-row__main">
                  <div class="item-row__title">${escapeHtml(m.name)} ${isMe ? '<span class="text-xs text-muted font-medium">(You)</span>' : ""}</div>
                  <div class="item-row__meta">${escapeHtml(m.email)} · Joined ${formatDate(m.joinedAt)}</div>
                </div>
                <div class="item-row__right">
                  ${renderStatusBadge("ACCEPTED")}
                  ${renderStatusBadge(m.role)}
                  ${
                    canRemove
                      ? `<button type="button" class="btn btn--danger-outline btn--sm" data-remove-member="${m.userId}" data-member-name="${escapeHtml(m.name)}">Remove</button>`
                      : ""
                  }
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>

    <div class="card">
      <div class="card__header">
        <h4 class="card__title">Pending Invitations (${pendingInvites.length})</h4>
      </div>
      ${
        pendingInvites.length === 0
          ? renderEmptyState({
              icon: "✉️",
              title: "No pending invitations",
              description: "Invite friends by email to start splitting expenses together.",
            })
          : `<div class="item-list">
              ${pendingInvites
                .map(
                  (inv) => `
                  <div class="item-row">
                    <span class="avatar ${getAvatarTone(inv.invitedEmail)}" style="opacity:.78;">${escapeHtml(
                      getInitials(inv.invitedUserName || inv.invitedEmail)
                    )}</span>
                    <div class="item-row__main">
                      <div class="item-row__title">${escapeHtml(inv.invitedUserName || inv.invitedEmail)}</div>
                      <div class="item-row__meta">${escapeHtml(inv.invitedEmail)} · Invited by ${escapeHtml(
                        inv.invitedByName
                      )} on ${formatDate(inv.createdAt)}</div>
                    </div>
                    <div class="item-row__right">
                      ${renderStatusBadge(inv.status)}
                    </div>
                  </div>
                `
                )
                .join("")}
            </div>`
      }
    </div>

    ${
      resolvedInvites.length > 0
        ? `
      <details class="card" style="margin-top:var(--space-5);padding:0;">
        <summary style="padding:var(--space-4) var(--space-5);cursor:pointer;font-weight:600;color:var(--color-text-secondary);">
          Past invitations (${resolvedInvites.length})
        </summary>
        <div class="item-list" style="border-top:1px solid var(--color-border);">
          ${resolvedInvites
            .map(
              (inv) => `
              <div class="item-row">
                <div class="item-row__main">
                  <div class="item-row__title">${escapeHtml(inv.invitedUserName || inv.invitedEmail)}</div>
                  <div class="item-row__meta">${escapeHtml(inv.invitedEmail)} · Responded ${formatDate(
                    inv.respondedAt || inv.createdAt
                  )}</div>
                </div>
                <div class="item-row__right">${renderStatusBadge(inv.status)}</div>
              </div>
            `
            )
            .join("")}
        </div>
      </details>
    `
        : ""
    }
  `;

  document.getElementById("members-invite-btn")?.addEventListener("click", onOpenInvite);
  container.querySelectorAll("[data-remove-member]").forEach((btn) => {
    btn.addEventListener("click", () =>
      onRemoveMember(Number(btn.dataset.removeMember), btn.dataset.memberName)
    );
  });
}

/**
 * Bind the Invite Member modal (`POST /groups/{id}/invitations`).
 */
export function setupInviteModal({ groupId, onSuccess }) {
  const modal = document.getElementById("invite-member-modal");
  const form = document.getElementById("invite-member-form");
  const errBox = document.getElementById("invite-modal-error");
  const hint = document.getElementById("invite-demo-hint");
  if (!modal || !form) return { open: () => {} };

  if (CONFIG.USE_MOCK_API && hint) {
    hint.textContent = "Mock tip: try inviting meera@settleup.in or any newly registered email.";
  }

  modal.querySelectorAll("[data-close-modal]").forEach((btn) =>
    btn.addEventListener("click", () => closeModal(modal))
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors(form);
    errBox.hidden = true;

    const email = form.email.value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      applyFormErrors(form, { email: "Enter a valid email address" });
      return;
    }

    const btn = document.getElementById("invite-submit-btn");
    setButtonLoading(btn, true, "Sending…");
    try {
      const res = await apiRequest(`/groups/${groupId}/invitations`, "POST", { email });
      showToast(res.message || "Invitation sent!", "success");
      form.reset();
      closeModal(modal);
      if (onSuccess) await onSuccess();
    } catch (err) {
      if (err.details) applyFormErrors(form, err.details);
      errBox.hidden = false;
      errBox.innerHTML = `<div class="banner banner--error">${escapeHtml(err.message)}</div>`;
    } finally {
      setButtonLoading(btn, false);
    }
  });

  return {
    open() {
      clearFormErrors(form);
      errBox.hidden = true;
      form.reset();
      openModal(modal);
    },
  };
}
