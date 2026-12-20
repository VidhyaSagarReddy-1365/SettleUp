import { apiRequest } from "./api.js";
import {
  closeModal,
  initAppShell,
  openModal,
  refreshUnreadBadge,
  renderEmptyState,
  renderErrorBanner,
  renderLoading,
  renderStatusBadge,
} from "./ui.js";
import {
  applyFormErrors,
  clearFormErrors,
  escapeHtml,
  formatCurrency,
  formatDate,
  getAvatarTone,
  getInitials,
  getPaymentMethodLabel,
  getStoredUser,
  getUserId,
  setButtonLoading,
  showToast,
} from "./utils.js";

initAppShell({ activePage: "settlements", title: "Settlements" });

const root = document.getElementById("settlements-root");
const modal = document.getElementById("settle-up-modal");
const form = document.getElementById("settle-up-form");
const errBox = document.getElementById("settle-modal-error");
const currentUserId = getUserId(getStoredUser());

let groupsCache = [];
const membersByGroup = new Map();

async function loadSettlements() {
  root.innerHTML = renderLoading("Loading settlements…");
  try {
    const [setRes, grpRes] = await Promise.all([
      apiRequest("/settlements", "GET"),
      apiRequest("/groups", "GET"),
    ]);
    groupsCache = Array.isArray(grpRes.data) ? grpRes.data : [];
    renderSettlements(setRes.data || {});
  } catch (err) {
    root.innerHTML = renderErrorBanner(err.message || "Failed to load settlements.", "set-retry-btn");
    document.getElementById("set-retry-btn")?.addEventListener("click", loadSettlements);
  }
}

function renderSettlements(data) {
  const { pendingToPay = [], awaitingConfirmation = [], history = [] } = data;
  const incomingConfirm = awaitingConfirmation.filter((s) => Number(s.receiverId) === currentUserId);
  const outgoingPending = awaitingConfirmation.filter((s) => Number(s.senderId) === currentUserId);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-header__title">Settlements</h2>
        <p class="page-header__subtitle">Record outgoing payments and confirm money received from group members.</p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn--primary" id="open-settle-modal-btn">+ Record Payment</button>
      </div>
    </div>

    <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
      <div class="card kpi-card">
        <span class="kpi-card__label">Suggested Payments You Owe</span>
        <div class="kpi-card__value text-danger">${formatCurrency(
          pendingToPay.reduce((sum, p) => sum + Number(p.remainingAmount ?? p.amountDue), 0)
        )}</div>
        <span class="kpi-card__hint">${pendingToPay.length} open transfer${pendingToPay.length === 1 ? "" : "s"}</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-card__label">To Confirm (You Received)</span>
        <div class="kpi-card__value text-warning">${incomingConfirm.length}</div>
        <span class="kpi-card__hint">Waiting for your confirmation</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-card__label">Sent &amp; Awaiting Receiver</span>
        <div class="kpi-card__value">${outgoingPending.length}</div>
        <span class="kpi-card__hint">${history.length} completed record${history.length === 1 ? "" : "s"}</span>
      </div>
    </div>

    <!-- 1. Pending Payments (Sender-only Record Controls) -->
    <section class="card" style="margin-bottom:var(--space-6);">
      <div class="card__header">
        <div>
          <h3 class="card__title">Pending Payments (You Owe)</h3>
          <p class="card__subtitle">Calculated by the backend simplify endpoint. Partial payments are supported.</p>
        </div>
      </div>
      ${
        pendingToPay.length === 0
          ? renderEmptyState({
              icon: "🎉",
              title: "No pending payments!",
              description: "You don't owe any simplified transfers right now.",
            })
          : `<div class="item-list">
              ${pendingToPay
                .map(
                  (p) => `
                  <div class="item-row">
                    <span class="avatar ${getAvatarTone(p.toUserId)}">${escapeHtml(getInitials(p.toUserName))}</span>
                    <div class="item-row__main">
                      <div class="item-row__title">Pay ${escapeHtml(p.toUserName)}</div>
                      <div class="item-row__meta">
                        <span>${escapeHtml(p.groupName)}</span>
                        ${
                          p.pendingRecordedAmount > 0
                            ? `<span class="badge badge--warning">${formatCurrency(p.pendingRecordedAmount)} already awaiting confirmation</span>`
                            : ""
                        }
                      </div>
                    </div>
                    <div class="item-row__right">
                      <div style="text-align:right;">
                        <div class="money font-bold text-danger">${formatCurrency(p.remainingAmount ?? p.amountDue)}</div>
                        ${
                          p.pendingRecordedAmount > 0
                            ? `<div class="text-xs text-muted">of ${formatCurrency(p.amountDue)} total</div>`
                            : ""
                        }
                      </div>
                      <button
                        type="button"
                        class="btn btn--primary btn--sm"
                        data-record-group="${p.groupId}"
                        data-record-to="${p.toUserId}"
                        data-record-amount="${p.remainingAmount > 0 ? p.remainingAmount : p.amountDue}"
                      >Settle Up</button>
                    </div>
                  </div>
                `
                )
                .join("")}
            </div>`
      }
    </section>

    <!-- 2. Awaiting Confirmation (Receiver-only Confirm/Reject Controls) -->
    <section class="card" style="margin-bottom:var(--space-6);">
      <div class="card__header">
        <div>
          <h3 class="card__title">Awaiting Confirmation (${awaitingConfirmation.length})</h3>
          <p class="card__subtitle">Receivers confirm or reject payments before balances update.</p>
        </div>
      </div>
      ${
        awaitingConfirmation.length === 0
          ? renderEmptyState({
              icon: "⏳",
              title: "Nothing awaiting confirmation",
              description: "Recorded payments waiting for approval will appear here.",
            })
          : `<div class="item-list">
              ${awaitingConfirmation
                .map((s) => {
                  const isReceiver = Number(s.receiverId) === currentUserId;
                  return `
                    <div class="item-row">
                      <div class="item-row__icon" style="background:var(--color-warning-soft);color:var(--color-warning-dark);">⏳</div>
                      <div class="item-row__main">
                        <div class="item-row__title">${escapeHtml(s.senderName)} → ${escapeHtml(s.receiverName)}</div>
                        <div class="item-row__meta">
                          <span>${escapeHtml(s.groupName)}</span>
                          <span>•</span>
                          <span>${escapeHtml(getPaymentMethodLabel(s.paymentMethod))}</span>
                          <span>•</span>
                          <span>${formatDate(s.createdAt, true)}</span>
                          ${s.note ? `<span>• ${escapeHtml(s.note)}</span>` : ""}
                        </div>
                      </div>
                      <div class="item-row__right">
                        <span class="money font-bold">${formatCurrency(s.amount)}</span>
                        ${
                          isReceiver
                            ? `
                              <button type="button" class="btn btn--primary btn--sm" data-confirm-id="${s.id}">Confirm</button>
                              <button type="button" class="btn btn--danger-outline btn--sm" data-reject-id="${s.id}">Reject</button>
                            `
                            : `<span class="badge badge--warning">Waiting on ${escapeHtml(s.receiverName)}</span>`
                        }
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`
      }
    </section>

    <!-- 3. Settlement History -->
    <section class="card">
      <div class="card__header">
        <div>
          <h3 class="card__title">Settlement History</h3>
          <p class="card__subtitle">Confirmed and rejected past payments</p>
        </div>
      </div>
      ${
        history.length === 0
          ? renderEmptyState({
              icon: "📜",
              title: "No past settlements yet",
              description: "Confirmed and rejected transfers will be logged here.",
            })
          : `<div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Transfer</th>
                    <th>Group</th>
                    <th>Method</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th class="col-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  ${history
                    .map(
                      (s) => `
                      <tr>
                        <td>
                          <div class="font-semibold">${escapeHtml(s.senderName)} → ${escapeHtml(s.receiverName)}</div>
                          ${s.note ? `<div class="text-xs text-muted">${escapeHtml(s.note)}</div>` : ""}
                        </td>
                        <td><a href="group-details.html?groupId=${encodeURIComponent(s.groupId)}&tab=payments">${escapeHtml(s.groupName)}</a></td>
                        <td>${escapeHtml(getPaymentMethodLabel(s.paymentMethod))}</td>
                        <td class="text-muted">${formatDate(s.confirmedAt || s.createdAt)}</td>
                        <td>${renderStatusBadge(s.status)}</td>
                        <td class="col-right money font-bold">${formatCurrency(s.amount)}</td>
                      </tr>
                    `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
      }
    </section>
  `;

  document.getElementById("open-settle-modal-btn")?.addEventListener("click", () => {
    openSettleModal();
  });

  root.querySelectorAll("[data-record-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openSettleModal({
        groupId: Number(btn.dataset.recordGroup),
        receiverId: Number(btn.dataset.recordTo),
        amount: Number(btn.dataset.recordAmount),
      });
    });
  });

  root.querySelectorAll("[data-confirm-id]").forEach((btn) => {
    btn.addEventListener("click", () => actOnSettlement(btn, btn.dataset.confirmId, "confirm"));
  });

  root.querySelectorAll("[data-reject-id]").forEach((btn) => {
    btn.addEventListener("click", () => actOnSettlement(btn, btn.dataset.rejectId, "reject"));
  });
}

async function actOnSettlement(btn, id, action) {
  setButtonLoading(btn, true, action === "confirm" ? "Confirming…" : "Rejecting…");
  try {
    const res = await apiRequest(`/settlements/${id}/${action}`, "POST");
    showToast(res.message || `Settlement ${action}ed`, action === "confirm" ? "success" : "info");
    await refreshUnreadBadge();
    await loadSettlements();
  } catch (err) {
    showToast(err.message, "error");
    setButtonLoading(btn, false);
  }
}

async function populateReceivers(groupId, preselectId = null) {
  const recSelect = document.getElementById("su-receiver");
  recSelect.innerHTML = `<option value="">Loading members…</option>`;
  try {
    let members = membersByGroup.get(Number(groupId));
    if (!members) {
      const res = await apiRequest(`/groups/${groupId}/members`, "GET");
      members = Array.isArray(res.data) ? res.data : [];
      membersByGroup.set(Number(groupId), members);
    }
    const others = members.filter((m) => Number(m.userId) !== currentUserId);
    if (others.length === 0) {
      recSelect.innerHTML = `<option value="">No other members in group</option>`;
      return;
    }
    recSelect.innerHTML = others
      .map((m) => `<option value="${m.userId}">${escapeHtml(m.name)} (${escapeHtml(m.email)})</option>`)
      .join("");
    if (preselectId) recSelect.value = String(preselectId);
  } catch {
    recSelect.innerHTML = `<option value="">Unable to load members</option>`;
  }
}

async function openSettleModal(prefill = {}) {
  clearFormErrors(form);
  errBox.hidden = true;
  if (groupsCache.length === 0) {
    showToast("Join or create a group first to record settlements.", "warning");
    return;
  }

  const grpSelect = document.getElementById("su-group");
  grpSelect.innerHTML = groupsCache
    .map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`)
    .join("");

  const targetGroupId = prefill.groupId || groupsCache[0].id;
  grpSelect.value = String(targetGroupId);
  form.amount.value = prefill.amount ? String(prefill.amount) : "";
  form.note.value = "";
  const hint = document.getElementById("su-amount-hint");
  hint.textContent = prefill.amount
    ? `Suggested amount: ${formatCurrency(prefill.amount)}. You may record a partial payment.`
    : "Partial payments are supported.";

  openModal(modal);
  await populateReceivers(targetGroupId, prefill.receiverId || null);
}

document.getElementById("su-group").addEventListener("change", (e) => {
  populateReceivers(Number(e.target.value));
});

modal.querySelectorAll("[data-close-modal]").forEach((btn) =>
  btn.addEventListener("click", () => closeModal(modal))
);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFormErrors(form);
  errBox.hidden = true;

  const groupId = Number(form.groupId.value);
  const payload = {
    receiverId: Number(form.receiverId.value),
    amount: Number(form.amount.value),
    paymentMethod: form.paymentMethod.value,
    note: form.note.value.trim(),
  };

  const errs = {};
  if (!payload.receiverId) errs.receiverId = "Select a recipient";
  if (!payload.amount || payload.amount <= 0) errs.amount = "Enter a valid amount greater than ₹0";
  if (Object.keys(errs).length > 0) {
    applyFormErrors(form, errs);
    return;
  }

  const btn = document.getElementById("settle-submit-btn");
  setButtonLoading(btn, true, "Recording…");
  try {
    const res = await apiRequest(`/groups/${groupId}/settlements`, "POST", payload);
    showToast(res.message || "Payment recorded!", "success");
    closeModal(modal);
    await refreshUnreadBadge();
    await loadSettlements();
  } catch (err) {
    if (err.details) applyFormErrors(form, err.details);
    errBox.hidden = false;
    errBox.innerHTML = `<div class="banner banner--error">${escapeHtml(err.message)}</div>`;
  } finally {
    setButtonLoading(btn, false);
  }
});

loadSettlements();
