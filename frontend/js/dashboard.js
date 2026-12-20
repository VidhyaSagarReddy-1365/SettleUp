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
  getCategoryMeta,
  getStoredUser,
  setButtonLoading,
  showToast,
} from "./utils.js";

initAppShell({ activePage: "dashboard", title: "Dashboard" });

const root = document.getElementById("dashboard-root");
let categoryChart = null;

function renderFallbackSvgChart(breakdown) {
  const total = breakdown.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  if (total <= 0) return "";
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const segments = breakdown
    .map((item) => {
      const meta = getCategoryMeta(item.category);
      const frac = Number(item.amount) / total;
      const dash = frac * circumference;
      const svgSeg = `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="${meta.color}" stroke-width="26" stroke-dasharray="${dash} ${circumference}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)"/>`;
      offset += dash;
      return svgSeg;
    })
    .join("");

  return `
    <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Category spending breakdown chart">
      ${segments}
      <text x="90" y="86" text-anchor="middle" font-size="11" fill="#64748B" font-weight="600">YOUR SHARE</text>
      <text x="90" y="106" text-anchor="middle" font-size="16" fill="#0F172A" font-weight="700">${escapeHtml(
        formatCurrency(total)
      )}</text>
    </svg>
  `;
}

function mountCategoryChart(breakdown) {
  const wrap = document.getElementById("category-chart-wrap");
  if (!wrap || !breakdown || breakdown.length === 0) return;

  if (typeof window.Chart === "function") {
    wrap.innerHTML = `<canvas id="category-chart-canvas" aria-label="Category spending breakdown"></canvas>`;
    const canvas = document.getElementById("category-chart-canvas");
    if (categoryChart) categoryChart.destroy();
    categoryChart = new window.Chart(canvas, {
      type: "doughnut",
      data: {
        labels: breakdown.map((c) => getCategoryMeta(c.category).label),
        datasets: [
          {
            data: breakdown.map((c) => c.amount),
            backgroundColor: breakdown.map((c) => getCategoryMeta(c.category).color),
            borderColor: "#FFFFFF",
            borderWidth: 3,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label(ctx) {
                return ` ${ctx.label}: ${formatCurrency(ctx.raw)}`;
              },
            },
          },
        },
      },
    });
  } else {
    // Graceful inline SVG fallback when offline
    wrap.innerHTML = renderFallbackSvgChart(breakdown);
  }
}

async function loadDashboard() {
  root.innerHTML = renderLoading("Loading your financial overview…");
  try {
    const res = await apiRequest("/dashboard", "GET");
    renderDashboard(res.data);
  } catch (err) {
    root.innerHTML = renderErrorBanner(err.message || "Failed to load dashboard.", "dash-retry-btn");
    document.getElementById("dash-retry-btn")?.addEventListener("click", loadDashboard);
  }
}

function renderDashboard(data) {
  const user = getStoredUser();
  const firstName = (user?.name || "there").split(" ")[0];
  const {
    totalOwedToYou = 0,
    totalYouOwe = 0,
    netBalance = 0,
    totalGroups = 0,
    totalExpenses = 0,
    categoryBreakdown = [],
    groups = [],
    recentActivity = [],
    pendingInvitations = [],
  } = data || {};

  const netTone = netBalance > 0 ? "text-positive" : netBalance < 0 ? "text-danger" : "";
  const firstGroupId = groups[0]?.id;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-header__title">Hello, ${escapeHtml(firstName)}</h2>
        <p class="page-header__subtitle">Here is your shared expense summary across ${totalGroups} active group${
          totalGroups === 1 ? "" : "s"
        }.</p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn--secondary" id="dash-create-group-btn">+ New Group</button>
        <a href="${firstGroupId ? `add-expense.html?groupId=${encodeURIComponent(firstGroupId)}` : "groups.html"}" class="btn btn--primary">+ Add Expense</a>
      </div>
    </div>

    <div class="kpi-grid">
      <article class="card kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">Net Balance</span>
          <span class="kpi-card__icon" style="background:var(--color-primary-soft);color:var(--color-primary);" aria-hidden="true">₹</span>
        </div>
        <div class="kpi-card__value ${netTone}">${formatCurrency(netBalance, { showSign: true })}</div>
        <div class="kpi-card__hint">${
          netBalance > 0 ? "Overall you are owed money" : netBalance < 0 ? "Overall you owe others" : "You are all settled up"
        }</div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">Owed to You</span>
          <span class="kpi-card__icon" style="background:var(--color-success-soft);color:var(--color-primary-dark);" aria-hidden="true">↙</span>
        </div>
        <div class="kpi-card__value text-positive">${formatCurrency(totalOwedToYou)}</div>
        <div class="kpi-card__hint">Across all active groups</div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">You Owe</span>
          <span class="kpi-card__icon" style="background:var(--color-danger-soft);color:var(--color-danger);" aria-hidden="true">↗</span>
        </div>
        <div class="kpi-card__value text-danger">${formatCurrency(totalYouOwe)}</div>
        <div class="kpi-card__hint">Pending balances to settle</div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-card__top">
          <span class="kpi-card__label">Active Groups</span>
          <span class="kpi-card__icon" style="background:var(--color-info-soft);color:var(--color-info);" aria-hidden="true">👥</span>
        </div>
        <div class="kpi-card__value">${totalGroups}</div>
        <div class="kpi-card__hint">${totalExpenses} expense${totalExpenses === 1 ? "" : "s"} tracked</div>
      </article>
    </div>

    <div class="quick-actions" role="group" aria-label="Quick actions">
      <a href="${firstGroupId ? `add-expense.html?groupId=${encodeURIComponent(firstGroupId)}` : "groups.html"}" class="btn btn--soft btn--sm">🧾 Add Expense</a>
      <a href="settlements.html" class="btn btn--secondary btn--sm">💸 Settle Up</a>
      <a href="groups.html" class="btn btn--secondary btn--sm">👥 View All Groups</a>
      <a href="history.html" class="btn btn--secondary btn--sm">🕒 Full History</a>
    </div>

    ${
      pendingInvitations.length > 0
        ? `
      <section class="card" style="margin-bottom:var(--space-6);border-color:#FDE68A;">
        <div class="card__header" style="background:var(--color-warning-soft);">
          <div>
            <h3 class="card__title" style="color:#92400E;">Pending Group Invitations (${pendingInvitations.length})</h3>
            <p class="card__subtitle" style="color:#A16207;">Respond to join new expense groups.</p>
          </div>
        </div>
        <div class="item-list">
          ${pendingInvitations
            .map((inv) => {
              const meta = getCategoryMeta(inv.groupCategory);
              return `
                <div class="item-row">
                  <div class="item-row__icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
                  <div class="item-row__main">
                    <div class="item-row__title">${escapeHtml(inv.groupName)}</div>
                    <div class="item-row__meta">Invited by ${escapeHtml(inv.invitedByName)} · ${formatDate(inv.createdAt)}</div>
                  </div>
                  <div class="item-row__right">
                    <button type="button" class="btn btn--primary btn--sm" data-inv-accept="${inv.id}">Accept</button>
                    <button type="button" class="btn btn--danger-outline btn--sm" data-inv-decline="${inv.id}">Decline</button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </section>
    `
        : ""
    }

    <div class="dashboard-grid">
      <section class="card">
        <div class="card__header">
          <div>
            <h3 class="card__title">Recent Activity</h3>
            <p class="card__subtitle">Latest expenses and settlements across your groups</p>
          </div>
          <a href="history.html" class="btn btn--ghost btn--sm">View all</a>
        </div>
        ${
          recentActivity.length === 0
            ? renderEmptyState({
                icon: "🧾",
                title: "No activity yet",
                description: "Add your first shared expense to see it here.",
              })
            : `<div class="item-list">
                ${recentActivity
                  .map((act) => {
                    const isExpense = act.type === "EXPENSE";
                    const meta = isExpense ? getCategoryMeta(act.category) : { icon: "⇄", bg: "#DCFCE7", color: "#15803D", label: "Settlement" };
                    const href = isExpense
                      ? `group-details.html?groupId=${encodeURIComponent(act.groupId)}&tab=expenses`
                      : `group-details.html?groupId=${encodeURIComponent(act.groupId)}&tab=payments`;
                    return `
                      <a href="${href}" class="item-row" style="color:inherit;">
                        <div class="item-row__icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
                        <div class="item-row__main">
                          <div class="item-row__title">${escapeHtml(act.title)}</div>
                          <div class="item-row__meta">
                            <span>${escapeHtml(act.groupName)}</span>
                            <span>•</span>
                            <span>${isExpense ? `Paid by ${escapeHtml(act.actorName)}` : escapeHtml(act.paymentMethod || "Payment")}</span>
                            <span>•</span>
                            <span>${formatDate(act.date)}</span>
                          </div>
                        </div>
                        <div class="item-row__right" style="flex-direction:column;align-items:flex-end;gap:4px;">
                          <span class="money font-bold">${formatCurrency(act.amount)}</span>
                          ${isExpense ? `<span class="badge badge--neutral">${meta.label}</span>` : renderStatusBadge(act.status)}
                        </div>
                      </a>
                    `;
                  })
                  .join("")}
              </div>`
        }
      </section>

      <section class="card">
        <div class="card__header">
          <div>
            <h3 class="card__title">Spending by Category</h3>
            <p class="card__subtitle">Your share across shared expenses</p>
          </div>
        </div>
        <div class="card__body">
          ${
            categoryBreakdown.length === 0
              ? renderEmptyState({
                  icon: "📊",
                  title: "No expense data yet",
                  description: "Category breakdown appears once expenses are added.",
                })
              : `
                <div class="chart-container" id="category-chart-wrap"></div>
                <div class="chart-legend">
                  ${categoryBreakdown
                    .map((item) => {
                      const meta = getCategoryMeta(item.category);
                      return `
                        <div class="chart-legend__row">
                          <span><span class="chart-legend__dot" style="background:${meta.color};"></span>${escapeHtml(meta.label)}</span>
                          <span class="money font-semibold">${formatCurrency(item.amount)} <span class="text-muted text-xs">(${item.percentage}%)</span></span>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `
          }
        </div>
      </section>
    </div>

    <section>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--space-4);">
        <h3 style="font-size:var(--text-lg);">Your Groups</h3>
        <a href="groups.html" class="btn btn--ghost btn--sm">Manage groups →</a>
      </div>
      ${
        groups.length === 0
          ? `<div class="card">${renderEmptyState({
              icon: "👥",
              title: "Create your first group",
              description: "Organize a trip, apartment, or hangout to start splitting expenses.",
              actionHtml: `<button type="button" class="btn btn--primary" id="empty-create-group-btn">+ Create Group</button>`,
            })}</div>`
          : `<div class="groups-grid">
              ${groups
                .map((g) => {
                  const meta = getCategoryMeta(g.category);
                  const balCls = g.myBalance > 0 ? "text-positive" : g.myBalance < 0 ? "text-danger" : "text-muted";
                  const balLabel = g.myBalance > 0 ? "Owed to you" : g.myBalance < 0 ? "You owe" : "Settled up";
                  return `
                    <a href="group-details.html?groupId=${encodeURIComponent(g.id)}" class="card group-card">
                      <div class="group-card__top">
                        <div class="group-card__icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
                        <span class="badge badge--neutral">${escapeHtml(meta.label)}</span>
                      </div>
                      <h4 class="group-card__title">${escapeHtml(g.name)}</h4>
                      <p class="group-card__desc">${escapeHtml(g.description || "Shared expense group")}</p>
                      <div class="group-card__footer">
                        <div>
                          <div class="group-card__balance-label">${balLabel}</div>
                          <div class="group-card__balance-val ${balCls}">${formatCurrency(g.myBalance, { absolute: true })}</div>
                        </div>
                        <div class="text-xs text-muted" style="text-align:right;">
                          <div>${g.memberCount} member${g.memberCount === 1 ? "" : "s"}</div>
                          <div>${g.expenseCount} expense${g.expenseCount === 1 ? "" : "s"}</div>
                        </div>
                      </div>
                    </a>
                  `;
                })
                .join("")}
            </div>`
      }
    </section>
  `;

  mountCategoryChart(categoryBreakdown);

  document.getElementById("dash-create-group-btn")?.addEventListener("click", () => {
    openModal(document.getElementById("quick-group-modal"));
  });
  document.getElementById("empty-create-group-btn")?.addEventListener("click", () => {
    openModal(document.getElementById("quick-group-modal"));
  });

  // Invitation responses
  root.querySelectorAll("[data-inv-accept]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.invAccept;
      setButtonLoading(btn, true, "Joining…");
      try {
        const res = await apiRequest(`/invitations/${id}/accept`, "POST");
        showToast(res.message || "Joined group!", "success");
        await refreshUnreadBadge();
        await loadDashboard();
      } catch (err) {
        showToast(err.message, "error");
        setButtonLoading(btn, false);
      }
    });
  });

  root.querySelectorAll("[data-inv-decline]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.invDecline;
      setButtonLoading(btn, true, "Declining…");
      try {
        const res = await apiRequest(`/invitations/${id}/decline`, "POST");
        showToast(res.message || "Invitation declined", "info");
        await refreshUnreadBadge();
        await loadDashboard();
      } catch (err) {
        showToast(err.message, "error");
        setButtonLoading(btn, false);
      }
    });
  });
}

// Quick Create Group modal bindings
const qgModal = document.getElementById("quick-group-modal");
const qgForm = document.getElementById("quick-group-form");
qgModal?.querySelectorAll("[data-close-modal]").forEach((btn) =>
  btn.addEventListener("click", () => closeModal(qgModal))
);

qgForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFormErrors(qgForm);
  const errBox = document.getElementById("quick-group-error");
  errBox.hidden = true;

  const payload = {
    name: qgForm.name.value.trim(),
    category: qgForm.category.value,
    description: qgForm.description.value.trim(),
  };
  if (!payload.name) {
    applyFormErrors(qgForm, { name: "Group name is required" });
    return;
  }

  const submitBtn = document.getElementById("quick-group-submit");
  setButtonLoading(submitBtn, true, "Creating…");
  try {
    const res = await apiRequest("/groups", "POST", payload);
    showToast(`Group "${res.data.name}" created!`, "success");
    qgForm.reset();
    closeModal(qgModal);
    await loadDashboard();
  } catch (err) {
    if (err.details) applyFormErrors(qgForm, err.details);
    errBox.hidden = false;
    errBox.innerHTML = `<div class="banner banner--error">${escapeHtml(err.message)}</div>`;
  } finally {
    setButtonLoading(submitBtn, false);
  }
});

loadDashboard();
