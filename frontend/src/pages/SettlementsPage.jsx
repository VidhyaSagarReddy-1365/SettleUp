import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { EmptyState, ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { SettlePaymentModal } from "../components/SettlePaymentModal.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  formatCurrency,
  formatDate,
  getAvatarTone,
  getInitials,
  getPaymentMethodLabel,
} from "../utils/formatters.js";

export function SettlementsPage() {
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();
  const currentUserId = Number(user?.userId);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState({ pendingToPay: [], awaitingConfirmation: [], history: [] });
  const [groups, setGroups] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [prefill, setPrefill] = useState({});
  const [actingId, setActingId] = useState(null);

  const loadSettlements = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [setRes, grpRes] = await Promise.all([
        apiRequest("/settlements", "GET"),
        apiRequest("/groups", "GET"),
      ]);
      setOverview(setRes.data || { pendingToPay: [], awaitingConfirmation: [], history: [] });
      setGroups(Array.isArray(grpRes.data) ? grpRes.data : []);
    } catch (err) {
      setError(err.message || "Failed to load settlements.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettlements();
  }, [loadSettlements]);

  const handleRespond = async (settlementId, action) => {
    setActingId(settlementId);
    try {
      const res = await apiRequest(`/settlements/${settlementId}/respond`, "PATCH", { action });
      showToast(
        res.message || (action === "CONFIRM" ? "Settlement confirmed!" : "Settlement rejected"),
        action === "CONFIRM" ? "success" : "info"
      );
      await refreshUnreadCount();
      await loadSettlements();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setActingId(null);
    }
  };

  const openModalWith = (nextPrefill = {}) => {
    if (groups.length === 0) {
      showToast("Join or create a group first to record settlements.", "warning");
      return;
    }
    setPrefill(nextPrefill);
    setModalOpen(true);
  };

  const { pendingToPay = [], awaitingConfirmation = [], history = [] } = overview;
  const incomingConfirm = awaitingConfirmation.filter((s) => Number(s.receiverId) === currentUserId);
  const outgoingPending = awaitingConfirmation.filter((s) => Number(s.senderId) === currentUserId);
  const totalPendingToPay = pendingToPay.reduce((sum, p) => sum + Number(p.remainingAmount ?? p.amountDue), 0);

  return (
    <AppShell title="Settlements" activeKey="settlements">
      {loading ? (
        <LoadingState message="Loading settlements…" />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadSettlements} />
      ) : (
        <>
          <div className="page-header">
            <div>
              <h2 className="page-header__title">Settlements</h2>
              <p className="page-header__subtitle">
                Record outgoing payments and confirm money received from group members.
              </p>
            </div>
            <div className="page-header__actions">
              <button type="button" className="btn btn--primary" onClick={() => openModalWith({})}>
                + Record Payment
              </button>
            </div>
          </div>

          <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            <div className="card kpi-card">
              <span className="kpi-card__label">Suggested Payments You Owe</span>
              <div className="kpi-card__value text-danger">{formatCurrency(totalPendingToPay)}</div>
              <span className="kpi-card__hint">
                {pendingToPay.length} open transfer{pendingToPay.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="card kpi-card">
              <span className="kpi-card__label">To Confirm (You Received)</span>
              <div className="kpi-card__value text-warning">{incomingConfirm.length}</div>
              <span className="kpi-card__hint">Waiting for your confirmation</span>
            </div>
            <div className="card kpi-card">
              <span className="kpi-card__label">Sent &amp; Awaiting Receiver</span>
              <div className="kpi-card__value">{outgoingPending.length}</div>
              <span className="kpi-card__hint">
                {history.length} completed record{history.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          <section className="card" style={{ marginBottom: "var(--space-6)" }}>
            <div className="card__header">
              <div>
                <h3 className="card__title">Pending Payments (You Owe)</h3>
                <p className="card__subtitle">Calculated by the backend simplify endpoint. Partial payments are supported.</p>
              </div>
            </div>
            {pendingToPay.length === 0 ? (
              <EmptyState
                icon="🎉"
                title="No pending payments!"
                description="You don't owe any simplified transfers right now."
              />
            ) : (
              <div className="item-list">
                {pendingToPay.map((p) => {
                  const rem = Number(p.remainingAmount ?? p.amountDue);
                  return (
                    <div key={`${p.groupId}-${p.toUserId}`} className="item-row">
                      <span className={`avatar ${getAvatarTone(p.toUserId)}`}>{getInitials(p.toUserName)}</span>
                      <div className="item-row__main">
                        <div className="item-row__title">Pay {p.toUserName}</div>
                        <div className="item-row__meta">
                          <span>{p.groupName}</span>
                          {Number(p.pendingRecordedAmount) > 0 ? (
                            <span className="badge badge--warning">
                              {formatCurrency(p.pendingRecordedAmount)} already awaiting confirmation
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="item-row__right">
                        <div style={{ textAlign: "right" }}>
                          <div className="money font-bold text-danger">{formatCurrency(rem)}</div>
                          {Number(p.pendingRecordedAmount) > 0 ? (
                            <div className="text-xs text-muted">of {formatCurrency(p.amountDue)} total</div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() =>
                            openModalWith({
                              groupId: p.groupId,
                              receiverId: p.toUserId,
                              amount: rem > 0 ? rem : p.amountDue,
                            })
                          }
                        >
                          Settle Up
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card" style={{ marginBottom: "var(--space-6)" }}>
            <div className="card__header">
              <div>
                <h3 className="card__title">Awaiting Confirmation ({awaitingConfirmation.length})</h3>
                <p className="card__subtitle">Receivers confirm or reject payments before balances update.</p>
              </div>
            </div>
            {awaitingConfirmation.length === 0 ? (
              <EmptyState
                icon="⏳"
                title="Nothing awaiting confirmation"
                description="Recorded payments waiting for approval will appear here."
              />
            ) : (
              <div className="item-list">
                {awaitingConfirmation.map((s) => {
                  const isReceiver = Number(s.receiverId) === currentUserId;
                  return (
                    <div key={s.settlementId} className="item-row">
                      <div
                        className="item-row__icon"
                        style={{ background: "var(--color-warning-soft)", color: "var(--color-warning-dark)" }}
                      >
                        ⏳
                      </div>
                      <div className="item-row__main">
                        <div className="item-row__title">
                          {s.senderName} → {s.receiverName}
                        </div>
                        <div className="item-row__meta">
                          <span>{s.groupName}</span>
                          <span>•</span>
                          <span>{getPaymentMethodLabel(s.paymentMethod)}</span>
                          <span>•</span>
                          <span>{formatDate(s.createdAt, true)}</span>
                          {s.note ? <span>• {s.note}</span> : null}
                        </div>
                      </div>
                      <div className="item-row__right">
                        <span className="money font-bold">{formatCurrency(s.amount)}</span>
                        {isReceiver ? (
                          <>
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              disabled={actingId === s.settlementId}
                              onClick={() => handleRespond(s.settlementId, "CONFIRM")}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="btn btn--danger-outline btn--sm"
                              disabled={actingId === s.settlementId}
                              onClick={() => handleRespond(s.settlementId, "REJECT")}
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="badge badge--warning">Waiting on {s.receiverName}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card__header">
              <div>
                <h3 className="card__title">Settlement History</h3>
                <p className="card__subtitle">Confirmed and rejected past payments</p>
              </div>
            </div>
            {history.length === 0 ? (
              <EmptyState
                icon="📜"
                title="No past settlements yet"
                description="Confirmed and rejected transfers will be logged here."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Transfer</th>
                      <th>Group</th>
                      <th>Method</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th className="col-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((s) => (
                      <tr key={s.settlementId}>
                        <td>
                          <div className="font-semibold">
                            {s.senderName} → {s.receiverName}
                          </div>
                          {s.note ? <div className="text-xs text-muted">{s.note}</div> : null}
                        </td>
                        <td>
                          <Link to={`/groups/${s.groupId}?tab=payments`}>{s.groupName}</Link>
                        </td>
                        <td>{getPaymentMethodLabel(s.paymentMethod)}</td>
                        <td className="text-muted">{formatDate(s.confirmedAt || s.createdAt)}</td>
                        <td>
                          <StatusBadge status={s.status} />
                        </td>
                        <td className="col-right money font-bold">{formatCurrency(s.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <SettlePaymentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        groups={groups}
        prefill={prefill}
        onRecorded={loadSettlements}
      />
    </AppShell>
  );
}
