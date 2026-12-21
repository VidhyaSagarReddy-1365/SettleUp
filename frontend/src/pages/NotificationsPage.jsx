import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { EmptyState, ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { NotificationIcon } from "../components/Icons.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { APP_CONFIG, NOTIFICATION_TYPE_META } from "../utils/constants.js";
import { formatRelativeTime } from "../utils/formatters.js";

export function NotificationsPage() {
  const { setUnreadCount } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const [invStatusById, setInvStatusById] = useState(new Map());
  const [settleStatusById, setSettleStatusById] = useState(new Map());
  const [filter, setFilter] = useState("all");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const [notifRes, invRes, setRes] = await Promise.all([
          apiRequest("/notifications", "GET"),
          apiRequest("/invitations/received", "GET").catch(() => ({ data: [] })),
          apiRequest("/settlements", "GET").catch(() => ({ data: { all: [] } })),
        ]);
        const list = Array.isArray(notifRes.data) ? notifRes.data : [];
        setItems(list);
        setUnreadCount(list.filter((n) => !n.read).length);

        const invMap = new Map();
        (invRes.data || []).forEach((i) => invMap.set(Number(i.invitationId), i));
        setInvStatusById(invMap);

        const setMap = new Map();
        ((setRes.data && setRes.data.all) || []).forEach((s) => setMap.set(Number(s.settlementId), s));
        setSettleStatusById(setMap);

        setLastSyncedAt(new Date());
      } catch (err) {
        if (!silent) setError(err.message || "Could not load notifications.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [setUnreadCount]
  );

  useEffect(() => {
    fetchNotifications(false);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchNotifications(true);
      }
    }, APP_CONFIG.NOTIFICATION_POLL_MS);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  const handleMarkRead = async (notificationId) => {
    try {
      await apiRequest(`/notifications/${notificationId}/read`, "PATCH");
      await fetchNotifications(true);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await apiRequest("/notifications/read-all", "PATCH");
      showToast("All notifications marked as read", "success");
      await fetchNotifications(true);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleInviteRespond = async (invitationId, notifId, action) => {
    setBusyId(notifId);
    try {
      const res = await apiRequest(`/invitations/${invitationId}/respond`, "PATCH", { action });
      await apiRequest(`/notifications/${notifId}/read`, "PATCH");
      showToast(
        res.message || (action === "ACCEPT" ? "Invitation accepted!" : "Invitation declined"),
        action === "ACCEPT" ? "success" : "info"
      );
      await fetchNotifications(true);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleSettlementRespond = async (settlementId, notifId, action) => {
    setBusyId(notifId);
    try {
      const res = await apiRequest(`/settlements/${settlementId}/respond`, "PATCH", { action });
      await apiRequest(`/notifications/${notifId}/read`, "PATCH");
      showToast(
        res.message || (action === "CONFIRM" ? "Payment confirmed!" : "Payment rejected"),
        action === "CONFIRM" ? "success" : "info"
      );
      await fetchNotifications(true);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const unread = items.filter((n) => !n.read).length;
  const shown = filter === "unread" ? items.filter((n) => !n.read) : items;
  const syncLabel = lastSyncedAt
    ? `Auto-refreshes every 20s · Last synced ${lastSyncedAt.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })}`
    : "Auto-refreshes every 20s";

  return (
    <AppShell title="Notifications" activeKey="notifications">
      {loading ? (
        <LoadingState message="Loading notifications…" />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => fetchNotifications(false)} />
      ) : (
        <>
          <div className="page-header">
            <div>
              <h2 className="page-header__title">Notifications</h2>
              <p className="page-header__subtitle">{syncLabel}</p>
            </div>
            <div className="page-header__actions">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => fetchNotifications(false)}
              >
                Refresh
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={unread === 0 || markingAll}
                onClick={handleMarkAllRead}
              >
                {markingAll ? "Updating…" : "Mark all read"}
              </button>
            </div>
          </div>

          <div className="tabs" style={{ marginBottom: "var(--space-5)" }}>
            <button
              type="button"
              className="tab-btn"
              aria-selected={filter === "all"}
              onClick={() => setFilter("all")}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              className="tab-btn"
              aria-selected={filter === "unread"}
              onClick={() => setFilter("unread")}
            >
              Unread ({unread})
            </button>
          </div>

          <div className="card">
            {shown.length === 0 ? (
              <EmptyState
                icon={<Bell size={24} strokeWidth={1.8} />}
                title={filter === "unread" ? "You're all caught up!" : "No notifications yet"}
                description={
                  filter === "unread"
                    ? "All notifications have been read."
                    : "Invitations, expenses, and payment updates will appear here."
                }
              />
            ) : (
              <div className="item-list">
                {shown.map((n) => {
                  const meta = NOTIFICATION_TYPE_META[n.type] || {
                    bg: "#F1F5F9",
                    color: "#475569",
                    label: n.type,
                  };
                  const inv = n.type === "GROUP_INVITATION" && n.referenceId ? invStatusById.get(Number(n.referenceId)) : null;
                  const settlement =
                    n.type === "SETTLEMENT_REQUESTED" && n.referenceId
                      ? settleStatusById.get(Number(n.referenceId))
                      : null;

                  return (
                    <article key={n.notificationId} className={`notif-row ${n.read ? "" : "is-unread"}`}>
                      <div className="item-row__icon" style={{ background: meta.bg, color: meta.color }}>
                        <NotificationIcon type={n.type} size={18} />
                      </div>
                      <div className="item-row__main">
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                          <span className="font-semibold">{n.title}</span>
                          <span className="badge badge--neutral">{meta.label}</span>
                        </div>
                        <p className="text-sm text-secondary" style={{ marginTop: "2px" }}>
                          {n.message}
                        </p>
                        <p className="text-xs text-muted" style={{ marginTop: "4px" }}>
                          {formatRelativeTime(n.createdAt)}
                        </p>

                        <div className="notif-row__actions">
                          {n.type === "GROUP_INVITATION" && inv ? (
                            inv.status === "PENDING" ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--primary btn--sm"
                                  disabled={busyId === n.notificationId}
                                  onClick={() => handleInviteRespond(inv.invitationId, n.notificationId, "ACCEPT")}
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--danger-outline btn--sm"
                                  disabled={busyId === n.notificationId}
                                  onClick={() => handleInviteRespond(inv.invitationId, n.notificationId, "REJECT")}
                                >
                                  Decline
                                </button>
                              </>
                            ) : (
                              <StatusBadge status={inv.status} />
                            )
                          ) : null}

                          {n.type === "SETTLEMENT_REQUESTED" && settlement ? (
                            settlement.status === "PENDING" ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--primary btn--sm"
                                  disabled={busyId === n.notificationId}
                                  onClick={() =>
                                    handleSettlementRespond(settlement.settlementId, n.notificationId, "CONFIRM")
                                  }
                                >
                                  Confirm Receipt
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--danger-outline btn--sm"
                                  disabled={busyId === n.notificationId}
                                  onClick={() =>
                                    handleSettlementRespond(settlement.settlementId, n.notificationId, "REJECT")
                                  }
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <StatusBadge status={settlement.status} />
                            )
                          ) : null}

                          {n.type === "SETTLEMENT_CONFIRMED" || n.type === "SETTLEMENT_REJECTED" ? (
                            <Link to="/settlements" className="btn btn--secondary btn--sm">
                              View Settlements
                            </Link>
                          ) : null}

                          {(n.type === "INVITATION_ACCEPTED" || n.type === "INVITATION_REJECTED") && n.referenceId ? (
                            <Link to={`/groups/${n.referenceId}?tab=members`} className="btn btn--secondary btn--sm">
                              View Members
                            </Link>
                          ) : null}

                          {!n.read ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => handleMarkRead(n.notificationId)}
                            >
                              Mark as read
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {!n.read ? <span className="notif-row__dot" title="Unread" aria-label="Unread" /> : null}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}
