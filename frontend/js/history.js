import { apiRequest } from "./api.js";
import {
  initAppShell,
  renderEmptyState,
  renderErrorBanner,
  renderLoading,
  renderStatusBadge,
} from "./ui.js";
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  getCategoryMeta,
  getPaymentMethodLabel,
} from "./utils.js";

initAppShell({ activePage: "history", title: "History" });

const form = document.getElementById("history-filters");
const root = document.getElementById("history-list-root");
const groupSelect = document.getElementById("hf-group");

async function loadGroupOptions() {
  try {
    const res = await apiRequest("/groups", "GET");
    const groups = Array.isArray(res.data) ? res.data : [];
    groupSelect.innerHTML =
      `<option value="">All groups</option>` +
      groups.map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`).join("");
  } catch {
    // Keep default "All groups" option
  }
}

async function loadHistory() {
  root.innerHTML = renderLoading("Filtering activity timeline…");
  const params = new URLSearchParams();
  if (form.groupId.value) params.set("groupId", form.groupId.value);
  if (form.type.value) params.set("type", form.type.value);
  if (form.category.value && form.category.value !== "ALL") {
    params.set("category", form.category.value);
  }
  if (form.fromDate.value) params.set("fromDate", form.fromDate.value);
  if (form.toDate.value) params.set("toDate", form.toDate.value);

  const qs = params.toString();
  const endpoint = qs ? `/history?${qs}` : "/history";

  try {
    const res = await apiRequest(endpoint, "GET");
    const items = Array.isArray(res.data?.items) ? res.data.items : [];
    renderHistory(items);
  } catch (err) {
    root.innerHTML = renderErrorBanner(err.message || "Failed to load history.", "hist-retry-btn");
    document.getElementById("hist-retry-btn")?.addEventListener("click", loadHistory);
  }
}

function renderHistory(items) {
  if (items.length === 0) {
    root.innerHTML = `<div class="card">${renderEmptyState({
      icon: "🕒",
      title: "No matching records",
      description: "Adjust your group, type, category, or date filters to view more activity.",
    })}</div>`;
    return;
  }

  // Group chronologically by date
  const grouped = new Map();
  items.forEach((item) => {
    const key = item.date || "Other";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  });

  root.innerHTML = `
    <div style="margin-bottom:var(--space-3);font-size:var(--text-xs);color:var(--color-text-muted);font-weight:600;">
      Showing ${items.length} record${items.length === 1 ? "" : "s"}
    </div>
    <div style="display:grid;gap:var(--space-5);">
      ${Array.from(grouped.entries())
        .map(
          ([dateKey, rows]) => `
          <section class="card">
            <div class="card__header" style="padding:var(--space-3) var(--space-5);background:var(--color-bg);">
              <h3 class="text-xs font-semibold text-muted" style="text-transform:uppercase;letter-spacing:.06em;">
                ${escapeHtml(formatDate(dateKey))}
              </h3>
              <span class="text-xs text-muted">${rows.length} item${rows.length === 1 ? "" : "s"}</span>
            </div>
            <div class="item-list">
              ${rows
                .map((it) => {
                  const isExpense = it.type === "EXPENSE";
                  const meta = isExpense
                    ? getCategoryMeta(it.category)
                    : { icon: "⇄", bg: "#DCFCE7", color: "#15803D", label: "Settlement" };
                  const href = isExpense
                    ? `group-details.html?groupId=${encodeURIComponent(it.groupId)}&tab=expenses`
                    : `group-details.html?groupId=${encodeURIComponent(it.groupId)}&tab=payments`;
                  return `
                    <a href="${href}" class="item-row" style="color:inherit;">
                      <div class="item-row__icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
                      <div class="item-row__main">
                        <div class="item-row__title">${escapeHtml(it.title)}</div>
                        <div class="item-row__meta">
                          <span>${escapeHtml(it.groupName)}</span>
                          <span>•</span>
                          ${
                            isExpense
                              ? `<span>Paid by ${escapeHtml(it.paidByName)}</span><span>•</span><span>${escapeHtml(
                                  it.splitType || ""
                                )}</span>`
                              : `<span>${escapeHtml(getPaymentMethodLabel(it.paymentMethod))}</span>`
                          }
                          ${it.description ? `<span>• ${escapeHtml(it.description)}</span>` : ""}
                        </div>
                      </div>
                      <div class="item-row__right" style="flex-direction:column;align-items:flex-end;gap:4px;">
                        <span class="money font-bold">${formatCurrency(it.amount)}</span>
                        ${
                          isExpense
                            ? `<span class="badge badge--neutral">${meta.label}${
                                it.myShare > 0 ? ` · Share ${formatCurrency(it.myShare)}` : ""
                              }</span>`
                            : renderStatusBadge(it.status)
                        }
                      </div>
                    </a>
                  `;
                })
                .join("")}
            </div>
          </section>
        `
        )
        .join("")}
    </div>
  `;
}

form.addEventListener("change", () => loadHistory());
document.getElementById("history-reset-btn").addEventListener("click", () => {
  form.reset();
  loadHistory();
});

loadGroupOptions().then(loadHistory);
