import { apiRequest } from "./api.js";
import { renderEmptyState, renderErrorBanner, renderLoading } from "./ui.js";
import { escapeHtml, formatCurrency, getAvatarTone, getInitials } from "./utils.js";

/**
 * Balances & Simplified Settlements Renderer
 * ------------------------------------------
 * IMPORTANT: Strictly renders `GET /groups/{id}/balances` and
 * `GET /groups/{id}/simplify` as returned by the backend API.
 * NO debt-simplification algorithm is implemented here.
 */
export async function loadAndRenderBalances({ groupId, currentUserId, onSettleClick }) {
  const container = document.getElementById("tab-panel-balances");
  if (!container) return;

  container.innerHTML = renderLoading("Loading balances and suggested transfers…");

  try {
    const [balRes, simpRes] = await Promise.all([
      apiRequest(`/groups/${groupId}/balances`, "GET"),
      apiRequest(`/groups/${groupId}/simplify`, "GET"),
    ]);

    const balanceData = balRes.data || {};
    const balances = Array.isArray(balanceData.balances) ? balanceData.balances : [];
    const transactions = Array.isArray(simpRes.data?.transactions) ? simpRes.data.transactions : [];

    container.innerHTML = `
      <div class="dashboard-grid" style="grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);margin-bottom:0;">
        <section class="card">
          <div class="card__header">
            <div>
              <h3 class="card__title">Member Balances</h3>
              <p class="card__subtitle">Calculated by server from expenses and confirmed settlements</p>
            </div>
            <span class="money font-bold text-sm">Total: ${formatCurrency(balanceData.totalExpense || 0)}</span>
          </div>
          ${
            balances.length === 0
              ? renderEmptyState({ icon: "⚖️", title: "No balances yet", description: "Add expenses to see each member's position." })
              : `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Member</th>
                        <th class="col-right">Paid</th>
                        <th class="col-right">Share</th>
                        <th class="col-right">Settled</th>
                        <th class="col-right">Net Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${balances
                        .map((b) => {
                          const isMe = Number(b.userId) === Number(currentUserId);
                          const netCls =
                            b.netBalance > 0.01
                              ? "text-positive"
                              : b.netBalance < -0.01
                              ? "text-danger"
                              : "text-muted";
                          const settledNet = Number(b.settledPaid || 0) - Number(b.settledReceived || 0);
                          return `
                            <tr>
                              <td>
                                <div style="display:flex;align-items:center;gap:.6rem;">
                                  <span class="avatar avatar--sm ${getAvatarTone(b.userId)}">${escapeHtml(
                                    getInitials(b.name)
                                  )}</span>
                                  <div>
                                    <div class="font-semibold">${escapeHtml(b.name)} ${
                                      isMe ? '<span class="text-xs text-muted">(You)</span>' : ""
                                    }</div>
                                    <div class="text-xs text-muted">${escapeHtml(b.email)}</div>
                                  </div>
                                </div>
                              </td>
                              <td class="col-right money">${formatCurrency(b.totalPaid)}</td>
                              <td class="col-right money">${formatCurrency(b.totalShare)}</td>
                              <td class="col-right money text-muted">${formatCurrency(settledNet, { showSign: settledNet !== 0 })}</td>
                              <td class="col-right money font-bold ${netCls}">${formatCurrency(b.netBalance, {
                                showSign: Math.abs(b.netBalance) > 0.01,
                              })}</td>
                            </tr>
                          `;
                        })
                        .join("")}
                    </tbody>
                  </table>
                </div>`
          }
        </section>

        <section class="card">
          <div class="card__header">
            <div>
              <h3 class="card__title">Simplified Settlement Plan</h3>
              <p class="card__subtitle">Minimum transfers suggested by the backend</p>
            </div>
            <span class="badge badge--primary">${transactions.length} transfer${transactions.length === 1 ? "" : "s"}</span>
          </div>
          ${
            transactions.length === 0
              ? renderEmptyState({
                  icon: "✅",
                  title: "Everyone is settled up!",
                  description: "No pending transfers are needed in this group.",
                })
              : `<div>
                  ${transactions
                    .map((tx) => {
                      const iAmSender = Number(tx.fromUserId) === Number(currentUserId);
                      const iAmReceiver = Number(tx.toUserId) === Number(currentUserId);
                      return `
                        <div class="simplify-tx">
                          <div class="simplify-tx__flow">
                            <span class="avatar avatar--sm ${getAvatarTone(tx.fromUserId)}">${escapeHtml(
                              getInitials(tx.fromUserName)
                            )}</span>
                            <strong>${iAmSender ? "You" : escapeHtml(tx.fromUserName)}</strong>
                            <span class="simplify-tx__arrow" aria-label="pays">→ pays →</span>
                            <span class="avatar avatar--sm ${getAvatarTone(tx.toUserId)}">${escapeHtml(
                              getInitials(tx.toUserName)
                            )}</span>
                            <strong>${iAmReceiver ? "You" : escapeHtml(tx.toUserName)}</strong>
                          </div>
                          <div style="display:flex;align-items:center;gap:.65rem;">
                            <span class="money font-bold ${iAmSender ? "text-danger" : iAmReceiver ? "text-positive" : ""}">${formatCurrency(
                              tx.amount
                            )}</span>
                            ${
                              iAmSender
                                ? `<button type="button" class="btn btn--primary btn--sm" data-settle-to="${tx.toUserId}" data-settle-amount="${tx.amount}">Settle Up</button>`
                                : ""
                            }
                          </div>
                        </div>
                      `;
                    })
                    .join("")}
                </div>`
          }
        </section>
      </div>
    `;

    container.querySelectorAll("[data-settle-to]").forEach((btn) => {
      btn.addEventListener("click", () => {
        onSettleClick({
          receiverId: Number(btn.dataset.settleTo),
          amount: Number(btn.dataset.settleAmount),
        });
      });
    });
  } catch (err) {
    container.innerHTML = renderErrorBanner(err.message || "Failed to load balances.", "bal-retry-btn");
    document.getElementById("bal-retry-btn")?.addEventListener("click", () =>
      loadAndRenderBalances({ groupId, currentUserId, onSettleClick })
    );
  }
}
