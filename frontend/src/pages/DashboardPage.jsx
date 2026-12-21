import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  History,
  IndianRupee,
  Mail,
  PieChart,
  Receipt,
  Users,
} from "lucide-react";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { CategoryChart } from "../components/CategoryChart.jsx";
import { CreateGroupModal } from "../components/CreateGroupModal.jsx";
import { EmptyState, ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { CategoryIcon } from "../components/Icons.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { formatCurrency, formatDate, getCategoryMeta } from "../utils/formatters.js";

export function DashboardPage() {
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [pendingInvitations, setPendingInvitations] = useState([]);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [actingInviteId, setActingInviteId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashRes, invRes] = await Promise.all([
        apiRequest("/dashboard", "GET"),
        apiRequest("/invitations/received", "GET"),
      ]);
      setDashboard(dashRes.data);
      const pending = (Array.isArray(invRes.data) ? invRes.data : []).filter(
        (inv) => inv.status === "PENDING"
      );
      setPendingInvitations(pending);
    } catch (err) {
      setError(err.message || "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleInvitationAction = async (invitationId, action) => {
    setActingInviteId(invitationId);
    try {
      const res = await apiRequest(`/invitations/${invitationId}/respond`, "PATCH", { action });
      showToast(
        res.message || (action === "ACCEPT" ? "Joined group!" : "Invitation declined"),
        action === "ACCEPT" ? "success" : "info"
      );
      await refreshUnreadCount();
      await loadDashboard();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setActingInviteId(null);
    }
  };

  const firstName = (user?.name || "there").split(" ")[0];
  const groups = dashboard?.groupSummaries || [];
  const firstGroupId = groups[0]?.groupId;
  const totalOwedToYou = Number(dashboard?.totalOwedToYou || 0);
  const totalYouOwe = Number(dashboard?.totalYouOwe || 0);
  const netBalance = totalOwedToYou - totalYouOwe;
  const netTone = netBalance > 0 ? "text-positive" : netBalance < 0 ? "text-danger" : "";
  const activeGroupCount = dashboard?.activeGroupCount ?? groups.length;
  const totalTrackedExpenses = groups.reduce((sum, g) => sum + Number(g.expenseCount || 0), 0);
  const recentActivities = dashboard?.recentActivities || [];
  const categoryBreakdown = dashboard?.categoryBreakdown || [];

  return (
    <AppShell title="Dashboard" activeKey="dashboard">
      {loading ? (
        <LoadingState message="Loading your financial overview…" />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadDashboard} />
      ) : (
        <>
          <div className="page-header">
            <div>
              <h2 className="page-header__title">Hello, {firstName}</h2>
              <p className="page-header__subtitle">
                Here is your shared expense summary across {activeGroupCount} active group
                {activeGroupCount === 1 ? "" : "s"}.
              </p>
            </div>
            <div className="page-header__actions">
              <button type="button" className="btn btn--secondary" onClick={() => setCreateGroupOpen(true)}>
                + New Group
              </button>
              <Link
                to={firstGroupId ? `/expenses/add?groupId=${firstGroupId}` : "/groups"}
                className="btn btn--primary"
              >
                + Add Expense
              </Link>
            </div>
          </div>

          <div className="kpi-grid">
            <article className="card kpi-card">
              <div className="kpi-card__top">
                <span className="kpi-card__label">Overall Balance</span>
                <span
                  className="kpi-card__icon"
                  style={{ background: "var(--color-primary-soft)", color: "var(--color-primary)" }}
                  aria-hidden="true"
                >
                  <IndianRupee size={17} strokeWidth={2.2} />
                </span>
              </div>
              <div className={`kpi-card__value ${netTone}`}>{formatCurrency(netBalance, { showSign: true })}</div>
              <div className="kpi-card__hint">
                {netBalance > 0
                  ? "Balance to receive"
                  : netBalance < 0
                  ? "Balance to pay"
                  : "All settled"}
              </div>
            </article>

            <article className="card kpi-card">
              <div className="kpi-card__top">
                <span className="kpi-card__label">To Receive</span>
                <span
                  className="kpi-card__icon"
                  style={{ background: "var(--color-success-soft)", color: "var(--color-primary-dark)" }}
                  aria-hidden="true"
                >
                  <ArrowDownLeft size={18} strokeWidth={2.2} />
                </span>
              </div>
              <div className="kpi-card__value text-positive">{formatCurrency(totalOwedToYou)}</div>
              <div className="kpi-card__hint">Money others need to pay you</div>
            </article>

            <article className="card kpi-card">
              <div className="kpi-card__top">
                <span className="kpi-card__label">To Pay</span>
                <span
                  className="kpi-card__icon"
                  style={{ background: "var(--color-danger-soft)", color: "var(--color-danger)" }}
                  aria-hidden="true"
                >
                  <ArrowUpRight size={18} strokeWidth={2.2} />
                </span>
              </div>
              <div className="kpi-card__value text-danger">{formatCurrency(totalYouOwe)}</div>
              <div className="kpi-card__hint">Money you need to pay others</div>
            </article>

            <article className="card kpi-card">
              <div className="kpi-card__top">
                <span className="kpi-card__label">Active Groups</span>
                <span
                  className="kpi-card__icon"
                  style={{ background: "var(--color-info-soft)", color: "var(--color-info)" }}
                  aria-hidden="true"
                >
                  <Users size={17} strokeWidth={2.1} />
                </span>
              </div>
              <div className="kpi-card__value">{activeGroupCount}</div>
              <div className="kpi-card__hint">
                {totalTrackedExpenses} expense{totalTrackedExpenses === 1 ? "" : "s"} tracked
              </div>
            </article>
          </div>

          <div className="quick-actions" role="group" aria-label="Quick actions">
            <Link to={firstGroupId ? `/expenses/add?groupId=${firstGroupId}` : "/groups"} className="btn btn--soft btn--sm">
              <Receipt size={15} strokeWidth={2} aria-hidden="true" />
              Add Expense
            </Link>
            <Link to="/settlements" className="btn btn--secondary btn--sm">
              <ArrowLeftRight size={15} strokeWidth={2} aria-hidden="true" />
              Settle Up
            </Link>
            <Link to="/groups" className="btn btn--secondary btn--sm">
              <Users size={15} strokeWidth={2} aria-hidden="true" />
              View All Groups
            </Link>
            <Link to="/history" className="btn btn--secondary btn--sm">
              <History size={15} strokeWidth={2} aria-hidden="true" />
              Full History
            </Link>
          </div>

          {pendingInvitations.length > 0 ? (
            <section className="card" style={{ marginBottom: "var(--space-6)", borderColor: "#FDE68A" }}>
              <div className="card__header" style={{ background: "var(--color-warning-soft)" }}>
                <div>
                  <h3 className="card__title" style={{ color: "#92400E" }}>
                    Pending Group Invitations ({pendingInvitations.length})
                  </h3>
                  <p className="card__subtitle" style={{ color: "#A16207" }}>
                    Respond to join new expense groups.
                  </p>
                </div>
              </div>
              <div className="item-list">
                {pendingInvitations.map((inv) => (
                  <div key={inv.invitationId} className="item-row">
                    <div className="item-row__icon" style={{ background: "#FEF3C7", color: "#B45309" }}>
                      <Mail size={18} strokeWidth={2} aria-hidden="true" />
                    </div>
                    <div className="item-row__main">
                      <div className="item-row__title">{inv.groupName}</div>
                      <div className="item-row__meta">
                        Invited by {inv.invitedByName} · {formatDate(inv.createdAt)}
                      </div>
                    </div>
                    <div className="item-row__right">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={actingInviteId === inv.invitationId}
                        onClick={() => handleInvitationAction(inv.invitationId, "ACCEPT")}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger-outline btn--sm"
                        disabled={actingInviteId === inv.invitationId}
                        onClick={() => handleInvitationAction(inv.invitationId, "REJECT")}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <div className="dashboard-grid">
            <section className="card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">Recent Activity</h3>
                  <p className="card__subtitle">Latest expenses and settlements across your groups</p>
                </div>
                <Link to="/history" className="btn btn--ghost btn--sm">
                  View all
                </Link>
              </div>
              {recentActivities.length === 0 ? (
                <EmptyState
                  icon={<Receipt size={24} strokeWidth={1.8} />}
                  title="No activity yet"
                  description="Add your first shared expense to see it here."
                />
              ) : (
                <div className="item-list">
                  {recentActivities.map((act) => {
                    const isExpense = act.activityType === "EXPENSE";
                    const meta = isExpense
                      ? getCategoryMeta(act.category)
                      : { bg: "#DCFCE7", color: "#15803D", label: "Settlement" };
                    const to = isExpense
                      ? `/groups/${act.groupId}?tab=expenses`
                      : `/groups/${act.groupId}?tab=payments`;
                    return (
                      <Link key={`${act.activityType}-${act.referenceId}`} to={to} className="item-row" style={{ color: "inherit" }}>
                        <div className="item-row__icon" style={{ background: meta.bg, color: meta.color }}>
                          {isExpense ? (
                            <CategoryIcon category={act.category} size={18} />
                          ) : (
                            <ArrowLeftRight size={18} strokeWidth={2} aria-hidden="true" />
                          )}
                        </div>
                        <div className="item-row__main">
                          <div className="item-row__title">{act.title}</div>
                          <div className="item-row__meta">
                            <span>{act.groupName}</span>
                            <span>•</span>
                            <span>{act.description}</span>
                            <span>•</span>
                            <span>{formatDate(act.timestamp)}</span>
                          </div>
                        </div>
                        <div
                          className="item-row__right"
                          style={{ flexDirection: "column", alignItems: "flex-end", gap: "4px" }}
                        >
                          <span className="money font-bold">{formatCurrency(act.amount)}</span>
                          {isExpense ? (
                            <span className="badge badge--neutral">{meta.label}</span>
                          ) : (
                            <StatusBadge status={act.status} />
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">Spending by Category</h3>
                  <p className="card__subtitle">Your personal share across active expenses</p>
                </div>
              </div>
              <div className="card__body">
                {categoryBreakdown.length === 0 ? (
                  <EmptyState
                    icon={<PieChart size={24} strokeWidth={1.8} />}
                    title="No expense data yet"
                    description="Category breakdown appears once expenses are added."
                  />
                ) : (
                  <CategoryChart breakdown={categoryBreakdown} />
                )}
              </div>
            </section>
          </div>

          <section>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: "var(--text-lg)" }}>Your Groups</h3>
              <Link to="/groups" className="btn btn--ghost btn--sm">
                Manage groups →
              </Link>
            </div>

            {groups.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon={<Users size={24} strokeWidth={1.8} />}
                  title="Create your first group"
                  description="Organize a trip, apartment, or hangout to start splitting expenses."
                  action={
                    <button type="button" className="btn btn--primary" onClick={() => setCreateGroupOpen(true)}>
                      + Create Group
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="groups-grid">
                {groups.map((g) => {
                  const meta = getCategoryMeta(g.category);
                  const bal = Number(g.netBalance || 0);
                  const balCls = bal > 0 ? "text-positive" : bal < 0 ? "text-danger" : "text-muted";
                  const balLabel = bal > 0 ? "To Receive" : bal < 0 ? "To Pay" : "Settled";
                  return (
                    <Link key={g.groupId} to={`/groups/${g.groupId}`} className="card group-card">
                      <div className="group-card__top">
                        <div className="group-card__icon" style={{ background: meta.bg, color: meta.color }}>
                          <CategoryIcon category={g.category} size={20} />
                        </div>
                        <span className="badge badge--neutral">{meta.label}</span>
                      </div>
                      <h4 className="group-card__title">{g.name}</h4>
                      <p className="group-card__desc">{g.description || "Shared expense group"}</p>
                      <div className="group-card__footer">
                        <div>
                          <div className="group-card__balance-label">{balLabel}</div>
                          <div className={`group-card__balance-val ${balCls}`}>
                            {formatCurrency(bal, { absolute: true })}
                          </div>
                        </div>
                        <div className="text-xs text-muted" style={{ textAlign: "right" }}>
                          <div>
                            {g.memberCount} member{g.memberCount === 1 ? "" : "s"}
                          </div>
                          <div>
                            {g.expenseCount} expense{g.expenseCount === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <CreateGroupModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        onCreated={loadDashboard}
      />
    </AppShell>
  );
}
