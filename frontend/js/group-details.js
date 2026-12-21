import { apiRequest } from "./api.js";
import { loadAndRenderBalances } from "./balances.js";
import { renderMembersTab, setupInviteModal } from "./invitations.js";
import {
  closeModal,
  confirmDialog,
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
  getCategoryMeta,
  getPaymentMethodLabel,
  getQueryParam,
  getStoredUser,
  getUserId,
  setButtonLoading,
  showToast,
} from "./utils.js";

initAppShell({ activePage: "groups", title: "Group Details" });

const root = document.getElementById("group-details-root");
const urlParams = new URLSearchParams(window.location.search);
const rawGroupId = urlParams.get("groupId");
const groupId = rawGroupId && /^\d+$/.test(rawGroupId) ? Number(rawGroupId) : null;
const initialTab = urlParams.get("tab") || "overview";
const currentUser = getStoredUser();
const currentUserId = getUserId(currentUser);

const TABS = ["overview", "expenses", "members", "balances", "payments"];
let activeTab = TABS.includes(initialTab) ? initialTab : "overview";

let state = {
  group: null,
  expenses: [],
  settlements: [],
};

let inviteModalApi = null;

if (!groupId) {
  root.innerHTML = `<div class="card">${renderEmptyState({
    icon: "👥",
    title: "No group selected",
    description: "Open a group from your Groups list to view expenses, members, balances, and payments.",
    actionHtml: `<a href="groups.html" class="btn btn--primary">Back to Groups</a>`,
  })}</div>`;
} else {
  inviteModalApi = setupInviteModal({
    groupId,
    onSuccess: async () => {
      await loadGroupAll();
      activateTab("members");
    },
  });
  setupSettleModal();
  loadGroupAll();
}

async function loadGroupAll() {
  root.innerHTML = renderLoading("Loading group details…");
  try {
    const [groupRes, expRes, setRes] = await Promise.all([
      apiRequest(`/groups/${groupId}`, "GET"),
      apiRequest(`/groups/${groupId}/expenses`, "GET"),
      apiRequest(`/groups/${groupId}/settlements`, "GET"),
    ]);

    state.group = groupRes.data;
    state.expenses = Array.isArray(expRes.data) ? expRes.data : [];
    state.settlements = Array.isArray(setRes.data) ? setRes.data : [];

    document.title = `${state.group.name} — SettleUp`;
    renderShell();
    activateTab(activeTab, false);
  } catch (err) {
    root.innerHTML = renderErrorBanner(err.message || "Could not load group details.", "gd-retry-btn");
    document.getElementById("gd-retry-btn")?.addEventListener("click", loadGroupAll);
  }
}

function renderShell() {
  const g = state.group;
  const meta = getCategoryMeta(g.category);
  const myBal = Number(g.myBalance || 0);
  const balCls = myBal > 0.01 ? "text-positive" : myBal < -0.01 ? "text-danger" : "text-muted";
  const balLabel = myBal > 0.01 ? "Owed to you" : myBal < -0.01 ? "You owe" : "Settled up";

  root.innerHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="groups.html">Groups</a>
      <span aria-hidden="true">/</span>
      <span>${escapeHtml(g.name)}</span>
    </nav>

    <div class="page-header">
      <div style="display:flex;align-items:flex-start;gap:var(--space-4);">
        <div class="group-card__icon" style="width:52px;height:52px;font-size:1.5rem;background:${meta.bg};color:${meta.color};">${meta.icon}</div>
        <div>
          <div style="display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap;">
            <h2 class="page-header__title">${escapeHtml(g.name)}</h2>
            <span class="badge badge--neutral">${escapeHtml(meta.label)}</span>
            ${g.myRole === "ADMIN" ? '<span class="badge badge--primary">Admin</span>' : ""}
          </div>
          <p class="page-header__subtitle">${escapeHtml(g.description || "Shared expense group")}</p>
        </div>
      </div>

      <div class="page-header__actions">
        <button type="button" class="btn btn--secondary" id="gd-invite-btn">+ Invite</button>
        <button type="button" class="btn btn--secondary" id="gd-settle-btn">Settle Up</button>
        <a href="add-expense.html?groupId=${encodeURIComponent(groupId)}" class="btn btn--primary">+ Add Expense</a>
      </div>
    </div>

    <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
      <div class="card kpi-card">
        <span class="kpi-card__label">Total Group Spend</span>
        <div class="kpi-card__value">${formatCurrency(g.totalExpense)}</div>
        <span class="kpi-card__hint">${state.expenses.length} expense${state.expenses.length === 1 ? "" : "s"} recorded</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-card__label">Your Position (${balLabel})</span>
        <div class="kpi-card__value ${balCls}">${formatCurrency(myBal, { showSign: Math.abs(myBal) > 0.01 })}</div>
        <span class="kpi-card__hint">Updated on confirmed settlements</span>
      </div>
      <div class="card kpi-card">
        <span class="kpi-card__label">Members</span>
        <div class="kpi-card__value">${g.members?.length || 0}</div>
        <span class="kpi-card__hint">${g.pendingInvitationCount || 0} pending invite${g.pendingInvitationCount === 1 ? "" : "s"}</span>
      </div>
    </div>

    <div class="tabs" role="tablist" aria-label="Group sections">
      <button type="button" class="tab-btn" role="tab" id="tab-btn-overview" aria-controls="tab-panel-overview" data-tab="overview">Overview</button>
      <button type="button" class="tab-btn" role="tab" id="tab-btn-expenses" aria-controls="tab-panel-expenses" data-tab="expenses">Expenses (${state.expenses.length})</button>
      <button type="button" class="tab-btn" role="tab" id="tab-btn-members" aria-controls="tab-panel-members" data-tab="members">Members (${g.members?.length || 0})</button>
      <button type="button" class="tab-btn" role="tab" id="tab-btn-balances" aria-controls="tab-panel-balances" data-tab="balances">Balances</button>
      <button type="button" class="tab-btn" role="tab" id="tab-btn-payments" aria-controls="tab-panel-payments" data-tab="payments">Payments (${state.settlements.length})</button>
    </div>

    <section id="tab-panel-overview" class="tab-panel" role="tabpanel" aria-labelledby="tab-btn-overview"></section>
    <section id="tab-panel-expenses" class="tab-panel" role="tabpanel" aria-labelledby="tab-btn-expenses" hidden></section>
    <section id="tab-panel-members" class="tab-panel" role="tabpanel" aria-labelledby="tab-btn-members" hidden></section>
    <section id="tab-panel-balances" class="tab-panel" role="tabpanel" aria-labelledby="tab-btn-balances" hidden></section>
    <section id="tab-panel-payments" class="tab-panel" role="tabpanel" aria-labelledby="tab-btn-payments" hidden></section>
  `;

  document.getElementById("gd-invite-btn")?.addEventListener("click", () => inviteModalApi?.open());
  document.getElementById("gd-settle-btn")?.addEventListener("click", () => openSettleModal());

  const tabBtns = Array.from(root.querySelectorAll(".tab-btn"));
  tabBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = tabBtns[(idx + 1) % tabBtns.length];
        next.focus();
        activateTab(next.dataset.tab);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = tabBtns[(idx - 1 + tabBtns.length) % tabBtns.length];
        prev.focus();
        activateTab(prev.dataset.tab);
      }
    });
  });

  renderOverviewTab();
  renderExpensesTab();
  renderMembersTab({
    group: state.group,
    members: state.group.members || [],
    invitations: state.group.invitations || [],
    currentUserId,
    onOpenInvite: () => inviteModalApi?.open(),
    onRemoveMember: async (userId, name) => {
      const ok = await confirmDialog({
        title: `Remove ${name}?`,
        message: "Only members with a ₹0 settled balance can be removed from a group.",
        confirmText: "Remove Member",
        tone: "danger",
      });
      if (!ok) return;
      try {
        await apiRequest(`/groups/${groupId}/members/${userId}`, "DELETE");
        showToast(`${name} removed from group`, "info");
        await loadGroupAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    },
  });
  renderPaymentsTab();
}

function activateTab(tab, updateUrl = true) {
  activeTab = TABS.includes(tab) ? tab : "overview";
  root.querySelectorAll(".tab-btn").forEach((btn) => {
    const selected = btn.dataset.tab === activeTab;
    btn.setAttribute("aria-selected", String(selected));
    btn.tabIndex = selected ? 0 : -1;
  });
  TABS.forEach((t) => {
    const panel = document.getElementById(`tab-panel-${t}`);
    if (panel) panel.hidden = t !== activeTab;
  });

  if (updateUrl) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", activeTab);
    window.history.replaceState({}, "", url.toString());
  }

  if (activeTab === "balances") {
    loadAndRenderBalances({
      groupId,
      currentUserId,
      onSettleClick: (prefill) => openSettleModal(prefill),
    });
  }
}

function renderOverviewTab() {
  const panel = document.getElementById("tab-panel-overview");
  const g = state.group;
  const recentExpenses = state.expenses.slice(0, 4);
  const pendingSettlements = state.settlements.filter((s) => s.status === "PENDING");

  panel.innerHTML = `
    <div class="dashboard-grid" style="margin-bottom:0;">
      <section class="card">
        <div class="card__header">
          <div>
            <h3 class="card__title">Recent Expenses</h3>
            <p class="card__subtitle">Latest shared bills in ${escapeHtml(g.name)}</p>
          </div>
          <button type="button" class="btn btn--ghost btn--sm" id="ov-all-exp">View all</button>
        </div>
        ${
          recentExpenses.length === 0
            ? renderEmptyState({
                icon: "🧾",
                title: "No expenses yet",
                description: "Add the first bill to start tracking splits.",
                actionHtml: `<a href="add-expense.html?groupId=${encodeURIComponent(groupId)}" class="btn btn--primary btn--sm">+ Add Expense</a>`,
              })
            : `<div class="item-list">
                ${recentExpenses
                  .map((e) => {
                    const meta = getCategoryMeta(e.category);
                    return `
                      <div class="item-row">
                        <div class="item-row__icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
                        <div class="item-row__main">
                          <div class="item-row__title">${escapeHtml(e.title)}</div>
                          <div class="item-row__meta">Paid by ${escapeHtml(e.paidByName)} · ${formatDate(e.expenseDate)} · ${e.splitType}</div>
                        </div>
                        <div class="item-row__right">
                          <span class="money font-bold">${formatCurrency(e.amount)}</span>
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>`
        }
      </section>

      <div style="display:grid;gap:var(--space-5);align-content:start;">
        <section class="card">
          <div class="card__header">
            <h3 class="card__title">Group Snapshot</h3>
          </div>
          <div class="card__body" style="display:grid;gap:.75rem;">
            <div style="display:flex;justify-content:space-between;"><span class="text-muted">Category</span><span class="font-semibold">${escapeHtml(getCategoryMeta(g.category).label)}</span></div>
            <div style="display:flex;justify-content:space-between;"><span class="text-muted">Created</span><span class="font-semibold">${formatDate(g.createdAt)}</span></div>
            <div style="display:flex;justify-content:space-between;"><span class="text-muted">Pending payments</span><span class="font-semibold">${pendingSettlements.length}</span></div>
            <div style="display:flex;justify-content:space-between;"><span class="text-muted">Your role</span>${renderStatusBadge(g.myRole)}</div>
          </div>
        </section>

        ${
          g.myRole === "ADMIN"
            ? `
          <section class="card" style="border-color:#FECACA;">
            <div class="card__body card__body--compact" style="display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);flex-wrap:wrap;">
              <div>
                <h4 class="font-semibold text-sm">Archive Group</h4>
                <p class="text-xs text-muted">Hide this group once all balances are settled.</p>
              </div>
              <button type="button" class="btn btn--danger-outline btn--sm" id="archive-group-btn">Archive</button>
            </div>
          </section>
        `
            : ""
        }
      </div>
    </div>
  `;

  document.getElementById("ov-all-exp")?.addEventListener("click", () => activateTab("expenses"));
  document.getElementById("archive-group-btn")?.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: `Archive "${g.name}"?`,
      message: "Members will be notified and this group will be removed from active lists.",
      confirmText: "Archive Group",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await apiRequest(`/groups/${groupId}`, "DELETE");
      showToast("Group archived", "info");
      window.location.href = "groups.html";
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

function renderExpensesTab() {
  const panel = document.getElementById("tab-panel-expenses");
  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-3);margin-bottom:var(--space-4);">
      <h3 style="font-size:var(--text-lg);">All Expenses</h3>
      <a href="add-expense.html?groupId=${encodeURIComponent(groupId)}" class="btn btn--primary btn--sm">+ Add Expense</a>
    </div>
    <div class="card">
      ${
        state.expenses.length === 0
          ? renderEmptyState({
              icon: "🧾",
              title: "No expenses recorded",
              description: "Track food, travel, rent, or other shared bills for this group.",
              actionHtml: `<a href="add-expense.html?groupId=${encodeURIComponent(groupId)}" class="btn btn--primary btn--sm">+ Add First Expense</a>`,
            })
          : `<div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Expense</th>
                    <th>Category</th>
                    <th>Paid By</th>
                    <th>Split</th>
                    <th>Date</th>
                    <th class="col-right">Amount</th>
                    <th class="col-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.expenses
                    .map((e) => {
                      const meta = getCategoryMeta(e.category);
                      const mySplit = (e.splits || []).find((s) => Number(s.userId) === currentUserId);
                      return `
                        <tr>
                          <td>
                            <div class="font-semibold">${escapeHtml(e.title)}</div>
                            ${e.description ? `<div class="text-xs text-muted">${escapeHtml(e.description)}</div>` : ""}
                            ${mySplit ? `<div class="text-xs text-positive font-medium">Your share: ${formatCurrency(mySplit.shareAmount)}</div>` : ""}
                          </td>
                          <td><span class="badge badge--neutral">${meta.icon} ${escapeHtml(meta.label)}</span></td>
                          <td>${escapeHtml(e.paidByName)}</td>
                          <td><span class="badge badge--info">${escapeHtml(e.splitType)}</span></td>
                          <td class="text-muted">${formatDate(e.expenseDate)}</td>
                          <td class="col-right money font-bold">${formatCurrency(e.amount)}</td>
                          <td class="col-right" style="white-space:nowrap;">
                            <a href="edit-expense.html?groupId=${encodeURIComponent(groupId)}&expenseId=${encodeURIComponent(e.id)}" class="btn btn--ghost btn--sm">Edit</a>
                            <button type="button" class="btn btn--ghost btn--sm text-danger" data-del-expense="${e.id}" data-del-title="${escapeHtml(e.title)}">Delete</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  panel.querySelectorAll("[data-del-expense]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.delExpense;
      const title = btn.dataset.delTitle;
      const ok = await confirmDialog({
        title: `Delete "${title}"?`,
        message: "This will recalculate everyone's balances in the group.",
        confirmText: "Delete Expense",
        tone: "danger",
      });
      if (!ok) return;
      try {
        await apiRequest(
          `/groups/${encodeURIComponent(groupId)}/expenses/${encodeURIComponent(id)}`,
          "DELETE"
        );
        showToast("Expense deleted", "success");
        await loadGroupAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

function renderPaymentsTab() {
  const panel = document.getElementById("tab-panel-payments");
  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-3);margin-bottom:var(--space-4);">
      <div>
        <h3 style="font-size:var(--text-lg);">Group Settlement Payments</h3>
        <p class="text-xs text-muted">Only the receiver can confirm or reject a pending payment.</p>
      </div>
      <button type="button" class="btn btn--primary btn--sm" id="pay-tab-settle-btn">Record Payment</button>
    </div>
    <div class="card">
      ${
        state.settlements.length === 0
          ? renderEmptyState({
              icon: "💸",
              title: "No payments recorded yet",
              description: "Use Settle Up to record a UPI, Cash, or Bank Transfer payment.",
            })
          : `<div class="item-list">
              ${state.settlements
                .map((s) => {
                  const canConfirm = s.status === "PENDING" && Number(s.receiverId) === currentUserId;
                  return `
                    <div class="item-row">
                      <div class="item-row__icon" style="background:var(--color-primary-tint);color:var(--color-primary);">⇄</div>
                      <div class="item-row__main">
                        <div class="item-row__title">${escapeHtml(s.senderName)} → ${escapeHtml(s.receiverName)}</div>
                        <div class="item-row__meta">
                          <span>${escapeHtml(getPaymentMethodLabel(s.paymentMethod))}</span>
                          <span>•</span>
                          <span>${formatDate(s.createdAt, true)}</span>
                          ${s.note ? `<span>• ${escapeHtml(s.note)}</span>` : ""}
                        </div>
                      </div>
                      <div class="item-row__right">
                        <span class="money font-bold">${formatCurrency(s.amount)}</span>
                        ${renderStatusBadge(s.status)}
                        ${
                          canConfirm
                            ? `
                              <button type="button" class="btn btn--primary btn--sm" data-confirm-set="${s.id}">Confirm</button>
                              <button type="button" class="btn btn--danger-outline btn--sm" data-reject-set="${s.id}">Reject</button>
                            `
                            : ""
                        }
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  document.getElementById("pay-tab-settle-btn")?.addEventListener("click", () => openSettleModal());
  panel.querySelectorAll("[data-confirm-set]").forEach((btn) =>
    btn.addEventListener("click", () => handleSettlementAction(btn, btn.dataset.confirmSet, "confirm"))
  );
  panel.querySelectorAll("[data-reject-set]").forEach((btn) =>
    btn.addEventListener("click", () => handleSettlementAction(btn, btn.dataset.rejectSet, "reject"))
  );
}

async function handleSettlementAction(btn, id, action) {
  setButtonLoading(btn, true, action === "confirm" ? "Confirming…" : "Rejecting…");
  try {
    const res = await apiRequest(`/settlements/${id}/${action}`, "POST");
    showToast(res.message || `Payment ${action}ed`, action === "confirm" ? "success" : "info");
    await refreshUnreadBadge();
    await loadGroupAll();
  } catch (err) {
    showToast(err.message, "error");
    setButtonLoading(btn, false);
  }
}

function setupSettleModal() {
  const modal = document.getElementById("group-settle-modal");
  const form = document.getElementById("group-settle-form");
  const errBox = document.getElementById("group-settle-error");

  modal.querySelectorAll("[data-close-modal]").forEach((btn) =>
    btn.addEventListener("click", () => closeModal(modal))
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors(form);
    errBox.hidden = true;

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

    const btn = document.getElementById("group-settle-submit");
    setButtonLoading(btn, true, "Recording…");
    try {
      const res = await apiRequest(`/groups/${groupId}/settlements`, "POST", payload);
      showToast(res.message || "Payment recorded!", "success");
      form.reset();
      closeModal(modal);
      await refreshUnreadBadge();
      await loadGroupAll();
      activateTab("payments");
    } catch (err) {
      if (err.details) applyFormErrors(form, err.details);
      errBox.hidden = false;
      errBox.innerHTML = `<div class="banner banner--error">${escapeHtml(err.message)}</div>`;
    } finally {
      setButtonLoading(btn, false);
    }
  });
}

function openSettleModal(prefill = {}) {
  const modal = document.getElementById("group-settle-modal");
  const form = document.getElementById("group-settle-form");
  const errBox = document.getElementById("group-settle-error");
  const select = document.getElementById("gs-receiver");
  clearFormErrors(form);
  errBox.hidden = true;

  const otherMembers = (state.group?.members || []).filter(
    (m) => Number(m.userId) !== currentUserId
  );
  if (otherMembers.length === 0) {
    showToast("Invite at least one more member before recording a settlement.", "warning");
    return;
  }

  select.innerHTML = otherMembers
    .map(
      (m) => `<option value="${m.userId}">${escapeHtml(m.name)} (${escapeHtml(m.email)})</option>`
    )
    .join("");

  if (prefill.receiverId) select.value = String(prefill.receiverId);
  form.amount.value = prefill.amount ? String(prefill.amount) : "";
  form.note.value = "";
  openModal(modal);
}
