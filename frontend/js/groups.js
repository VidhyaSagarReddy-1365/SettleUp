import { apiRequest } from "./api.js";
import {
  closeModal,
  initAppShell,
  openModal,
  renderEmptyState,
  renderErrorBanner,
  renderLoading,
} from "./ui.js";
import {
  applyFormErrors,
  clearFormErrors,
  escapeHtml,
  formatCurrency,
  getCategoryMeta,
  setButtonLoading,
  showToast,
} from "./utils.js";

initAppShell({ activePage: "groups", title: "Groups" });

const listRoot = document.getElementById("groups-list-root");
const searchInput = document.getElementById("group-search");
const catSelect = document.getElementById("group-cat-filter");
const modal = document.getElementById("create-group-modal");
const form = document.getElementById("create-group-form");

let allGroups = [];

async function loadGroups() {
  listRoot.innerHTML = renderLoading("Loading your groups…");
  try {
    const res = await apiRequest("/groups", "GET");
    allGroups = Array.isArray(res.data) ? res.data : [];
    renderFilteredGroups();
  } catch (err) {
    listRoot.innerHTML = renderErrorBanner(err.message || "Could not load groups.", "groups-retry-btn");
    document.getElementById("groups-retry-btn")?.addEventListener("click", loadGroups);
  }
}

function renderFilteredGroups() {
  const q = searchInput.value.trim().toLowerCase();
  const cat = catSelect.value;

  const filtered = allGroups.filter((g) => {
    const matchCat = cat === "ALL" || g.category === cat;
    const matchQ =
      !q ||
      g.name.toLowerCase().includes(q) ||
      (g.description || "").toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  if (filtered.length === 0) {
    listRoot.innerHTML = `<div class="card">${renderEmptyState({
      icon: "👥",
      title: allGroups.length === 0 ? "No groups yet" : "No matching groups",
      description:
        allGroups.length === 0
          ? "Create your first group to start splitting expenses with friends."
          : "Try clearing your search or category filter.",
      actionHtml:
        allGroups.length === 0
          ? `<button type="button" class="btn btn--primary" id="empty-new-group">+ Create Group</button>`
          : "",
    })}</div>`;
    document.getElementById("empty-new-group")?.addEventListener("click", () => openModal(modal));
    return;
  }

  listRoot.innerHTML = `
    <div class="groups-grid">
      ${filtered
        .map((g) => {
          const meta = getCategoryMeta(g.category);
          const balCls = g.myBalance > 0 ? "text-positive" : g.myBalance < 0 ? "text-danger" : "text-muted";
          const balText = g.myBalance > 0 ? "Owed to you" : g.myBalance < 0 ? "You owe" : "Settled up";
          return `
            <a href="group-details.html?groupId=${encodeURIComponent(g.id)}" class="card group-card">
              <div class="group-card__top">
                <div class="group-card__icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                  <span class="badge badge--neutral">${escapeHtml(meta.label)}</span>
                  ${g.myRole === "ADMIN" ? '<span class="badge badge--primary">Admin</span>' : ""}
                </div>
              </div>
              <h3 class="group-card__title">${escapeHtml(g.name)}</h3>
              <p class="group-card__desc">${escapeHtml(g.description || "Shared expense group")}</p>
              <div style="display:flex;gap:var(--space-4);margin-top:var(--space-3);font-size:var(--text-xs);color:var(--color-text-muted);">
                <span>👥 ${g.memberCount} member${g.memberCount === 1 ? "" : "s"}</span>
                <span>🧾 ${g.expenseCount} expense${g.expenseCount === 1 ? "" : "s"}</span>
                ${g.pendingInvitationCount > 0 ? `<span class="text-warning">⏳ ${g.pendingInvitationCount} pending</span>` : ""}
              </div>
              <div class="group-card__footer">
                <div>
                  <div class="group-card__balance-label">${balText}</div>
                  <div class="group-card__balance-val ${balCls}">${formatCurrency(g.myBalance, { absolute: true })}</div>
                </div>
                <div style="text-align:right;">
                  <div class="group-card__balance-label">Total spend</div>
                  <div class="money font-semibold text-sm">${formatCurrency(g.totalExpense)}</div>
                </div>
              </div>
            </a>
          `;
        })
        .join("")}
    </div>
  `;
}

searchInput.addEventListener("input", renderFilteredGroups);
catSelect.addEventListener("change", renderFilteredGroups);

document.getElementById("open-create-group-btn").addEventListener("click", () => {
  clearFormErrors(form);
  document.getElementById("create-group-error").hidden = true;
  openModal(modal);
});

modal.querySelectorAll("[data-close-modal]").forEach((btn) =>
  btn.addEventListener("click", () => closeModal(modal))
);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFormErrors(form);
  const errBox = document.getElementById("create-group-error");
  errBox.hidden = true;

  const payload = {
    name: form.name.value.trim(),
    category: form.category.value,
    description: form.description.value.trim(),
  };

  if (!payload.name) {
    applyFormErrors(form, { name: "Group name is required" });
    return;
  }

  const submitBtn = document.getElementById("create-group-submit");
  setButtonLoading(submitBtn, true, "Creating…");
  try {
    const res = await apiRequest("/groups", "POST", payload);
    showToast(`Group "${res.data.name}" created!`, "success");
    form.reset();
    closeModal(modal);
    window.location.href = `group-details.html?groupId=${encodeURIComponent(res.data.id)}`;
  } catch (err) {
    if (err.details) applyFormErrors(form, err.details);
    errBox.hidden = false;
    errBox.innerHTML = `<div class="banner banner--error">${escapeHtml(err.message)}</div>`;
  } finally {
    setButtonLoading(submitBtn, false);
  }
});

loadGroups();
