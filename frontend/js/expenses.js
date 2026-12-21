import { apiRequest } from "./api.js";
import { CONFIG } from "./config.js";
import { confirmDialog, initAppShell, renderEmptyState, renderErrorBanner, renderLoading } from "./ui.js";
import {
  applyFormErrors,
  clearFormErrors,
  escapeHtml,
  formatCurrency,
  getAvatarTone,
  getCategoryMeta,
  getInitials,
  getStoredUser,
  getUserId,
  round2,
  setButtonLoading,
  showToast,
  todayIsoDate,
} from "./utils.js";

const mode = document.body.dataset.expenseMode === "edit" ? "edit" : "add";
const currentUser = getStoredUser();
const currentUserId = getUserId(currentUser);
const root = document.getElementById("expense-page-root");

initAppShell({
  activePage: "groups",
  title: mode === "edit" ? "Edit Expense" : "Add Expense",
});

const urlParams = new URLSearchParams(window.location.search);
const rawGroupParam = urlParams.get("groupId");
const rawExpenseParam = urlParams.get("expenseId");
const startedWithoutGroupId = mode === "add" && !rawGroupParam;

let groups = [];
let activeGroupId = rawGroupParam && /^\d+$/.test(rawGroupParam) ? Number(rawGroupParam) : null;
const expenseId = rawExpenseParam && /^\d+$/.test(rawExpenseParam) ? Number(rawExpenseParam) : null;
let members = [];
let existingExpense = null;
let splitType = "EQUAL";

// Participant split state map: userId -> { selected, amount, percentage }
const splitState = new Map();

async function bootstrap() {
  root.innerHTML = renderLoading(mode === "edit" ? "Loading expense…" : "Loading group members…");
  try {
    const groupsRes = await apiRequest("/groups", "GET");
    groups = Array.isArray(groupsRes.data) ? groupsRes.data : [];

    if (mode === "edit") {
      if (!expenseId) {
        const fallbackHref = activeGroupId
          ? `group-details.html?groupId=${encodeURIComponent(activeGroupId)}&tab=expenses`
          : "groups.html";
        root.innerHTML = `<div class="card">${renderEmptyState({
          icon: "🧾",
          title: "No expense selected",
          description: "Choose an expense to edit from inside its group.",
          actionHtml: `<a href="${fallbackHref}" class="btn btn--primary">${
            activeGroupId ? "Back to Group" : "Back to Groups"
          }</a>`,
        })}</div>`;
        return;
      }
      const endpoint = activeGroupId
        ? `/groups/${encodeURIComponent(activeGroupId)}/expenses/${encodeURIComponent(expenseId)}`
        : `/expenses/${encodeURIComponent(expenseId)}`;
      const expRes = await apiRequest(endpoint, "GET");
      existingExpense = expRes.data;
      activeGroupId = Number(existingExpense.groupId);
      splitType = existingExpense.splitType || "EQUAL";
    } else {
      if (!activeGroupId && groups.length > 0) {
        activeGroupId = Number(groups[0].id);
      } else if (activeGroupId && !groups.some((g) => Number(g.id) === activeGroupId)) {
        // Invalid/unknown groupId query param — fall back safely to selector or groups list
        activeGroupId = groups.length > 0 ? Number(groups[0].id) : null;
      }
    }

    if (!activeGroupId) {
      root.innerHTML = `<div class="card">${renderEmptyState({
        icon: "👥",
        title: "Create a group first",
        description: "Expenses belong to a group so SettleUp can split shares and calculate balances.",
        actionHtml: `<a href="groups.html" class="btn btn--primary">Go to Groups</a>`,
      })}</div>`;
      return;
    }

    await loadMembersForGroup(activeGroupId, existingExpense);
    renderForm();
  } catch (err) {
    root.innerHTML = `
      <div style="display:grid;gap:var(--space-4);">
        ${renderErrorBanner(err.message || "Could not load expense form.", "exp-retry-btn")}
        <div><a href="groups.html" class="btn btn--secondary">← Back to Groups</a></div>
      </div>
    `;
    document.getElementById("exp-retry-btn")?.addEventListener("click", bootstrap);
  }
}

async function loadMembersForGroup(groupId, prefillExpense = null) {
  const memRes = await apiRequest(`/groups/${groupId}/members`, "GET");
  members = Array.isArray(memRes.data) ? memRes.data : [];
  splitState.clear();

  const prefillMap = new Map();
  if (prefillExpense?.splits) {
    prefillExpense.splits.forEach((s) => prefillMap.set(Number(s.userId), s));
  }

  members.forEach((m) => {
    const uid = Number(m.userId);
    const prev = prefillMap.get(uid);
    splitState.set(uid, {
      selected: prefillExpense ? Boolean(prev) : true,
      amount: prev ? String(prev.shareAmount ?? prev.amount ?? "") : "",
      percentage: prev && prev.percentage !== null && prev.percentage !== undefined ? String(prev.percentage) : "",
    });
  });
}

function renderForm() {
  const e = existingExpense;
  const backUrl = `group-details.html?groupId=${encodeURIComponent(activeGroupId)}&tab=expenses`;
  const groupName = groups.find((g) => Number(g.id) === Number(activeGroupId))?.name || "Group";

  root.innerHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="groups.html">Groups</a>
      <span aria-hidden="true">/</span>
      <a href="${backUrl}">${escapeHtml(groupName)}</a>
      <span aria-hidden="true">/</span>
      <span>${mode === "edit" ? "Edit Expense" : "Add Expense"}</span>
    </nav>

    <div class="page-header">
      <div>
        <h2 class="page-header__title">${mode === "edit" ? "Edit Expense" : "Add Shared Expense"}</h2>
        <p class="page-header__subtitle">Split equally, by exact rupee amounts, or by percentage.</p>
      </div>
      <a href="${backUrl}" class="btn btn--secondary">Cancel</a>
    </div>

    <div class="card" style="max-width:780px;">
      <form id="expense-form" class="card__body" novalidate>
        <div id="expense-form-error" hidden style="margin-bottom:var(--space-5);"></div>
        ${
          startedWithoutGroupId
            ? `<div class="banner banner--info" style="margin-bottom:var(--space-5);">
                <div class="banner__content">Choose the group for this expense below, or <a href="groups.html" class="font-semibold">browse all groups</a>.</div>
              </div>`
            : ""
        }

        <div class="form-grid form-grid--2" style="margin-bottom:var(--space-4);">
          <div class="form-group">
            <label class="form-label" for="exp-group">Group <span class="required">*</span></label>
            <select id="exp-group" name="groupId" class="form-control" ${mode === "edit" ? "disabled" : ""} required>
              ${groups
                .map(
                  (g) => `<option value="${g.id}" ${Number(g.id) === Number(activeGroupId) ? "selected" : ""}>${escapeHtml(
                    g.name
                  )}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="exp-date">Expense date <span class="required">*</span></label>
            <input type="date" id="exp-date" name="expenseDate" class="form-control" value="${escapeHtml(
              e?.expenseDate || todayIsoDate()
            )}" required />
          </div>
        </div>

        <div class="form-grid form-grid--2" style="margin-bottom:var(--space-4);">
          <div class="form-group">
            <label class="form-label" for="exp-title">Title <span class="required">*</span></label>
            <input type="text" id="exp-title" name="title" class="form-control" placeholder="e.g. Dinner at Toit" maxlength="150" value="${escapeHtml(
              e?.title || ""
            )}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="exp-amount">Total amount (₹) <span class="required">*</span></label>
            <div class="input-prefix-wrap">
              <span class="input-prefix">₹</span>
              <input type="number" id="exp-amount" name="amount" class="form-control money" min="0.01" step="0.01" placeholder="0.00" value="${
                e?.amount ?? ""
              }" required />
            </div>
          </div>
        </div>

        <div class="form-grid form-grid--2" style="margin-bottom:var(--space-4);">
          <div class="form-group">
            <label class="form-label" for="exp-category">Category <span class="required">*</span></label>
            <select id="exp-category" name="category" class="form-control" required>
              ${CONFIG.ENUMS.EXPENSE_CATEGORIES.map((cat) => {
                const meta = getCategoryMeta(cat);
                const selected = (e?.category || "FOOD") === cat ? "selected" : "";
                return `<option value="${cat}" ${selected}>${meta.icon} ${escapeHtml(meta.label)}</option>`;
              }).join("")}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="exp-paid-by">Paid by <span class="required">*</span></label>
            <select id="exp-paid-by" name="paidBy" class="form-control" required>
              ${members
                .map((m) => {
                  const defaultPayer = e ? Number(e.paidBy) : currentUserId;
                  const selected = Number(m.userId) === defaultPayer ? "selected" : "";
                  return `<option value="${m.userId}" ${selected}>${escapeHtml(m.name)}${
                    Number(m.userId) === currentUserId ? " (You)" : ""
                  }</option>`;
                })
                .join("")}
            </select>
          </div>
        </div>

        <div class="form-group" style="margin-bottom:var(--space-6);">
          <label class="form-label" for="exp-description">Description / Notes</label>
          <textarea id="exp-description" name="description" class="form-control" placeholder="Optional details about this bill…" maxlength="500">${escapeHtml(
            e?.description || ""
          )}</textarea>
        </div>

        <hr style="border:none;border-top:1px solid var(--color-border);margin:var(--space-6) 0;" />

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-2);margin-bottom:var(--space-3);">
            <div>
              <h3 style="font-size:var(--text-base);">Split Between Participants</h3>
              <p class="text-xs text-muted">Choose who shares this expense and how to divide it.</p>
            </div>
            <button type="button" class="btn btn--ghost btn--sm" id="auto-fill-split-btn">Auto-distribute</button>
          </div>

          <div class="split-type-tabs" role="radiogroup" aria-label="Split type">
            ${CONFIG.ENUMS.SPLIT_TYPES.map(
              (type) => `
                <button type="button" class="split-type-btn ${splitType === type ? "is-active" : ""}" data-split-type="${type}" aria-pressed="${
                  splitType === type
                }">
                  ${type === "EQUAL" ? "Equal Split" : type === "EXACT" ? "Exact (₹)" : "Percentage (%)"}
                </button>
              `
            ).join("")}
          </div>

          <div class="participant-list" id="participants-container"></div>

          <div class="split-summary-bar" id="split-summary-bar" aria-live="polite"></div>
        </div>

        <div class="form-actions" style="justify-content:${mode === "edit" ? "space-between" : "flex-end"};">
          ${
            mode === "edit"
              ? `<button type="button" class="btn btn--danger-outline" id="expense-delete-btn">Delete Expense</button>`
              : ""
          }
          <div style="display:flex;align-items:center;gap:var(--space-3);">
            <a href="${backUrl}" class="btn btn--secondary">Cancel</a>
            <button type="submit" class="btn btn--primary btn--lg" id="expense-submit-btn">
              ${mode === "edit" ? "Save Changes" : "Add Expense"}
            </button>
          </div>
        </div>
      </form>
    </div>
  `;

  bindFormEvents(backUrl);
  renderParticipants();
}

function getTotalAmount() {
  return round2(document.getElementById("exp-amount")?.value || 0);
}

function renderParticipants() {
  const container = document.getElementById("participants-container");
  if (!container) return;

  const autoBtn = document.getElementById("auto-fill-split-btn");
  if (autoBtn) autoBtn.hidden = splitType === "EQUAL";

  container.innerHTML = members
    .map((m) => {
      const uid = Number(m.userId);
      const st = splitState.get(uid) || { selected: true, amount: "", percentage: "" };
      const isMe = uid === currentUserId;
      let inputHtml = "";

      if (splitType === "EQUAL") {
        inputHtml = `<span class="money font-semibold text-sm" data-equal-preview="${uid}">₹0</span>`;
      } else if (splitType === "EXACT") {
        inputHtml = `
          <div class="input-prefix-wrap participant-row__input">
            <span class="input-prefix">₹</span>
            <input type="number" min="0" step="0.01" class="form-control money" data-exact-input="${uid}" value="${escapeHtml(
              st.amount
            )}" placeholder="0.00" ${st.selected ? "" : "disabled"} aria-label="Exact amount for ${escapeHtml(m.name)}" />
          </div>
        `;
      } else {
        inputHtml = `
          <div style="display:flex;align-items:center;gap:.5rem;">
            <span class="text-xs text-muted money" data-pct-preview="${uid}">₹0</span>
            <div class="input-prefix-wrap participant-row__input" style="width:100px;">
              <input type="number" min="0" max="100" step="0.01" class="form-control money" style="padding-left:.7rem;padding-right:1.8rem;" data-pct-input="${uid}" value="${escapeHtml(
                st.percentage
              )}" placeholder="0" ${st.selected ? "" : "disabled"} aria-label="Percentage for ${escapeHtml(m.name)}" />
              <span class="input-prefix" style="left:auto;right:.7rem;">%</span>
            </div>
          </div>
        `;
      }

      return `
        <div class="participant-row ${st.selected ? "is-selected" : ""}" data-row-uid="${uid}">
          <input type="checkbox" class="participant-row__check" data-check-uid="${uid}" ${
            st.selected ? "checked" : ""
          } aria-label="Include ${escapeHtml(m.name)}" />
          <span class="avatar avatar--sm ${getAvatarTone(uid)}">${escapeHtml(getInitials(m.name))}</span>
          <div class="participant-row__info">
            <div class="font-semibold text-sm">${escapeHtml(m.name)} ${isMe ? '<span class="text-xs text-muted">(You)</span>' : ""}</div>
            <div class="text-xs text-muted">${escapeHtml(m.email)}</div>
          </div>
          ${inputHtml}
        </div>
      `;
    })
    .join("");

  container.querySelectorAll("[data-check-uid]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const uid = Number(cb.dataset.checkUid);
      const st = splitState.get(uid);
      if (st) st.selected = cb.checked;
      renderParticipants();
    });
  });

  container.querySelectorAll("[data-exact-input]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const uid = Number(inp.dataset.exactInput);
      const st = splitState.get(uid);
      if (st) st.amount = inp.value;
      updateSplitSummary();
    });
  });

  container.querySelectorAll("[data-pct-input]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const uid = Number(inp.dataset.pctInput);
      const st = splitState.get(uid);
      if (st) st.percentage = inp.value;
      updateSplitSummary();
    });
  });

  updateSplitSummary();
}

function updateSplitSummary() {
  const bar = document.getElementById("split-summary-bar");
  if (!bar) return;

  const total = getTotalAmount();
  const selectedIds = members
    .map((m) => Number(m.userId))
    .filter((uid) => splitState.get(uid)?.selected);

  bar.classList.remove("is-valid", "is-invalid");

  if (selectedIds.length === 0) {
    bar.classList.add("is-invalid");
    bar.innerHTML = `<span>Select at least one participant.</span>`;
    return { valid: false, message: "Select at least one participant." };
  }

  if (splitType === "EQUAL") {
    const count = selectedIds.length;
    const base = total > 0 ? Math.floor((total / count) * 100) / 100 : 0;
    let rem = total > 0 ? round2(total - base * count) : 0;

    members.forEach((m) => {
      const uid = Number(m.userId);
      const el = document.querySelector(`[data-equal-preview="${uid}"]`);
      if (!el) return;
      if (!splitState.get(uid)?.selected) {
        el.textContent = "—";
        el.classList.add("text-muted");
      } else {
        const extra = rem > 0 ? 0.01 : 0;
        if (rem > 0) rem = round2(rem - 0.01);
        el.textContent = formatCurrency(round2(base + extra));
        el.classList.remove("text-muted");
      }
    });

    if (total > 0) bar.classList.add("is-valid");
    bar.innerHTML = `
      <span>Equal split across ${count} participant${count === 1 ? "" : "s"}</span>
      <span class="money">${total > 0 ? `≈ ${formatCurrency(round2(total / count))} each` : "Enter total amount"}</span>
    `;
    return { valid: total > 0, message: "Enter a total amount greater than ₹0." };
  }

  if (splitType === "EXACT") {
    const sum = selectedIds.reduce(
      (acc, uid) => round2(acc + round2(splitState.get(uid)?.amount || 0)),
      0
    );
    const diff = round2(total - sum);
    const isValid = total > 0 && Math.abs(diff) <= 0.01;
    bar.classList.add(isValid ? "is-valid" : "is-invalid");
    bar.innerHTML = `
      <span>Assigned: <span class="money">${formatCurrency(sum)}</span> / <span class="money">${formatCurrency(total)}</span></span>
      <span class="money">${
        isValid
          ? "✓ Exact match"
          : diff > 0
          ? `${formatCurrency(diff)} remaining`
          : `${formatCurrency(Math.abs(diff))} over total`
      }</span>
    `;
    return {
      valid: isValid,
      message: `Exact split amounts (${formatCurrency(sum)}) must equal total (${formatCurrency(total)}).`,
    };
  }

  // PERCENTAGE
  const pctSum = selectedIds.reduce(
    (acc, uid) => round2(acc + round2(splitState.get(uid)?.percentage || 0)),
    0
  );
  const diffPct = round2(100 - pctSum);
  const isValid = total > 0 && Math.abs(diffPct) <= 0.01;

  members.forEach((m) => {
    const uid = Number(m.userId);
    const el = document.querySelector(`[data-pct-preview="${uid}"]`);
    if (!el) return;
    if (!splitState.get(uid)?.selected) {
      el.textContent = "—";
    } else {
      const pct = round2(splitState.get(uid)?.percentage || 0);
      el.textContent = formatCurrency(round2((total * pct) / 100));
    }
  });

  bar.classList.add(isValid ? "is-valid" : "is-invalid");
  bar.innerHTML = `
    <span>Total allocated: <span class="money">${pctSum}%</span> / 100%</span>
    <span class="money">${
      isValid
        ? "✓ Sums to 100%"
        : diffPct > 0
        ? `${diffPct}% remaining`
        : `${Math.abs(diffPct)}% over 100%`
    }</span>
  `;
  return {
    valid: isValid,
    message: `Percentages (${pctSum}%) must add up to exactly 100%.`,
  };
}

function bindFormEvents(backUrl) {
  const form = document.getElementById("expense-form");
  const errBox = document.getElementById("expense-form-error");

  document.getElementById("exp-group")?.addEventListener("change", async (e) => {
    activeGroupId = Number(e.target.value);
    const updatedUrl = new URL(window.location.href);
    updatedUrl.searchParams.set("groupId", String(activeGroupId));
    window.history.replaceState({}, "", updatedUrl.toString());
    await loadMembersForGroup(activeGroupId, null);
    renderForm();
  });

  document.getElementById("expense-delete-btn")?.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: `Delete "${existingExpense?.title || "this expense"}"?`,
      message: "This removes the expense and recalculates everyone's balances.",
      confirmText: "Delete Expense",
      tone: "danger",
    });
    if (!ok) return;
    const delBtn = document.getElementById("expense-delete-btn");
    setButtonLoading(delBtn, true, "Deleting…");
    try {
      await apiRequest(
        `/groups/${encodeURIComponent(activeGroupId)}/expenses/${encodeURIComponent(expenseId)}`,
        "DELETE"
      );
      showToast("Expense deleted", "success");
      window.location.href = backUrl;
    } catch (err) {
      showToast(err.message || "Failed to delete expense", "error");
      setButtonLoading(delBtn, false);
    }
  });

  document.getElementById("exp-amount")?.addEventListener("input", () => {
    updateSplitSummary();
  });

  document.querySelectorAll("[data-split-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      splitType = btn.dataset.splitType;
      document.querySelectorAll("[data-split-type]").forEach((b) => {
        const active = b.dataset.splitType === splitType;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      renderParticipants();
    });
  });

  document.getElementById("auto-fill-split-btn")?.addEventListener("click", () => {
    const selectedIds = members
      .map((m) => Number(m.userId))
      .filter((uid) => splitState.get(uid)?.selected);
    if (selectedIds.length === 0) return;

    if (splitType === "EXACT") {
      const total = getTotalAmount();
      const base = Math.floor((total / selectedIds.length) * 100) / 100;
      let rem = round2(total - base * selectedIds.length);
      selectedIds.forEach((uid) => {
        const extra = rem > 0 ? 0.01 : 0;
        if (rem > 0) rem = round2(rem - 0.01);
        splitState.get(uid).amount = String(round2(base + extra));
      });
    } else if (splitType === "PERCENTAGE") {
      const base = Math.floor((100 / selectedIds.length) * 100) / 100;
      let rem = round2(100 - base * selectedIds.length);
      selectedIds.forEach((uid) => {
        const extra = rem > 0 ? 0.01 : 0;
        if (rem > 0) rem = round2(rem - 0.01);
        splitState.get(uid).percentage = String(round2(base + extra));
      });
    }
    renderParticipants();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors(form);
    errBox.hidden = true;

    const title = form.title.value.trim();
    const amount = getTotalAmount();
    const category = form.category.value;
    const paidBy = Number(form.paidBy.value);
    const expenseDate = form.expenseDate.value;
    const description = form.description.value.trim();

    const localErrors = {};
    if (!title) localErrors.title = "Expense title is required";
    if (!amount || amount <= 0) localErrors.amount = "Enter an amount greater than ₹0";
    if (!expenseDate) localErrors.expenseDate = "Expense date is required";
    if (Object.keys(localErrors).length > 0) {
      applyFormErrors(form, localErrors);
      return;
    }

    const summary = updateSplitSummary();
    if (!summary.valid) {
      errBox.hidden = false;
      errBox.innerHTML = `<div class="banner banner--error" role="alert">${escapeHtml(summary.message)}</div>`;
      return;
    }

    const splits = members
      .map((m) => Number(m.userId))
      .filter((uid) => splitState.get(uid)?.selected)
      .map((uid) => {
        const st = splitState.get(uid);
        if (splitType === "EXACT") return { userId: uid, amount: round2(st.amount) };
        if (splitType === "PERCENTAGE") return { userId: uid, percentage: round2(st.percentage) };
        return { userId: uid };
      });

    const payload = {
      title,
      description,
      amount,
      category,
      paidBy,
      splitType,
      expenseDate,
      splits,
    };

    const submitBtn = document.getElementById("expense-submit-btn");
    setButtonLoading(submitBtn, true, mode === "edit" ? "Saving…" : "Adding…");

    try {
      if (mode === "edit") {
        await apiRequest(
          `/groups/${encodeURIComponent(activeGroupId)}/expenses/${encodeURIComponent(expenseId)}`,
          "PUT",
          payload
        );
        showToast("Expense updated successfully!", "success");
      } else {
        await apiRequest(
          `/groups/${encodeURIComponent(activeGroupId)}/expenses`,
          "POST",
          payload
        );
        showToast("Expense added successfully!", "success");
      }
      window.location.href = `group-details.html?groupId=${encodeURIComponent(activeGroupId)}&tab=expenses`;
    } catch (err) {
      if (err.details) applyFormErrors(form, err.details);
      errBox.hidden = false;
      errBox.innerHTML = `<div class="banner banner--error" role="alert">${escapeHtml(err.message)}</div>`;
      setButtonLoading(submitBtn, false);
    }
  });
}

bootstrap();
