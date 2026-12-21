import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Mail,
  Receipt,
  Scale,
  Wallet,
} from "lucide-react";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { ConfirmDialog } from "../components/ConfirmDialog.jsx";
import { EmptyState, ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { CategoryIcon } from "../components/Icons.jsx";
import { Modal } from "../components/Modal.jsx";
import { SettlePaymentModal } from "../components/SettlePaymentModal.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { APP_CONFIG, CATEGORY_META } from "../utils/constants.js";
import {
  formatCurrency,
  formatDate,
  getAvatarTone,
  getCategoryMeta,
  getInitials,
  getPaymentMethodLabel,
  round2,
} from "../utils/formatters.js";

const EMPTY_MEMBERS = [];

const TABS = ["overview", "expenses", "members", "balances", "payments"];

export function GroupDetailsPage() {
  const { groupId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();

  const currentUserId = Number(user?.userId);
  const tabParam = searchParams.get("tab") || "overview";
  const activeTab = TABS.includes(tabParam) ? tabParam : "overview";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [simplifyPlan, setSimplifyPlan] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [settlements, setSettlements] = useState([]);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);

  const [editGroupOpen, setEditGroupOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("TRIP");
  const [editDesc, setEditDesc] = useState("");
  const [editError, setEditError] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  const [settleOpen, setSettleOpen] = useState(false);
  const [settlePrefill, setSettlePrefill] = useState({});

  const [confirmState, setConfirmState] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [grpRes, expRes, balRes, simpRes, setRes] = await Promise.all([
        apiRequest(`/groups/${groupId}`, "GET"),
        apiRequest(`/groups/${groupId}/expenses`, "GET"),
        apiRequest(`/groups/${groupId}/balances`, "GET"),
        apiRequest(`/groups/${groupId}/simplify`, "GET"),
        apiRequest(`/groups/${groupId}/settlements`, "GET"),
      ]);

      const grp = grpRes.data;
      setGroup(grp);
      setExpenses(Array.isArray(expRes.data) ? expRes.data : []);
      setBalances(Array.isArray(balRes.data) ? balRes.data : []);
      setSimplifyPlan(simpRes.data || { guaranteedOptimal: true, transactions: [] });
      setSettlements(Array.isArray(setRes.data) ? setRes.data : []);

      if (grp?.myRole === "ADMIN") {
        try {
          const invRes = await apiRequest(`/groups/${groupId}/invitations`, "GET");
          setInvitations(Array.isArray(invRes.data) ? invRes.data : []);
        } catch {
          setInvitations([]);
        }
      } else {
        setInvitations([]);
      }
    } catch (err) {
      setError(err.message || "Could not load group details.");
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const setTab = (nextTab) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const openEditGroup = () => {
    if (!group) return;
    setEditName(group.name || "");
    setEditCategory(group.category || "TRIP");
    setEditDesc(group.description || "");
    setEditError("");
    setEditGroupOpen(true);
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    if (!editName.trim()) {
      setEditError("Group name is required");
      return;
    }
    setEditBusy(true);
    setEditError("");
    try {
      await apiRequest(`/groups/${groupId}`, "PUT", {
        name: editName.trim(),
        category: editCategory,
        description: editDesc.trim(),
      });
      showToast("Group updated successfully!", "success");
      setEditGroupOpen(false);
      await loadAll();
    } catch (err) {
      setEditError(err.message || "Failed to update group");
    } finally {
      setEditBusy(false);
    }
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    const trimmed = inviteEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setInviteError("Enter a valid email address");
      return;
    }
    setInviteBusy(true);
    setInviteError("");
    try {
      const res = await apiRequest(`/groups/${groupId}/invitations`, "POST", { email: trimmed });
      showToast(res.message || "Invitation sent!", "success");
      setInviteEmail("");
      setInviteModalOpen(false);
      await loadAll();
      setTab("members");
    } catch (err) {
      setInviteError(err.message || "Could not send invitation");
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCancelInvite = async (invitationId) => {
    try {
      await apiRequest(`/invitations/${invitationId}/cancel`, "PATCH");
      showToast("Invitation cancelled", "info");
      await loadAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRoleToggle = async (member) => {
    const nextRole = member.role === "ADMIN" ? "MEMBER" : "ADMIN";
    try {
      await apiRequest(`/groups/${groupId}/members/${member.userId}/role`, "PATCH", {
        role: nextRole,
      });
      showToast(`${member.name} is now ${nextRole}`, "success");
      await loadAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleSettlementAction = async (settlementId, action) => {
    try {
      const res = await apiRequest(`/settlements/${settlementId}/respond`, "PATCH", { action });
      showToast(
        res.message || (action === "CONFIRM" ? "Payment confirmed!" : "Payment rejected"),
        action === "CONFIRM" ? "success" : "info"
      );
      await refreshUnreadCount();
      await loadAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.action();
      setConfirmState(null);
    } catch (err) {
      showToast(err.message || "Action failed", "error");
    } finally {
      setConfirmBusy(false);
    }
  };

  const myBalEntry = balances.find((b) => Number(b.userId) === currentUserId);
  const myBalance = Number(myBalEntry?.netBalance || 0);
  const balCls = myBalance > 0.01 ? "text-positive" : myBalance < -0.01 ? "text-danger" : "text-muted";
  const balLabel = myBalance > 0.01 ? "To Receive" : myBalance < -0.01 ? "To Pay" : "Settled";
  const totalExpense = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const pendingInvites = invitations.filter((inv) => inv.status === "PENDING");
  const resolvedInvites = invitations.filter((inv) => inv.status !== "PENDING");
  const isAdmin = group?.myRole === "ADMIN";
  const isArchived = Boolean(group?.archived);
  const meta = getCategoryMeta(group?.category);
  const simplifiedTransactions = simplifyPlan?.transactions || [];
  const pendingOutgoingTotal = round2(
    settlements
      .filter((s) => s.status === "PENDING" && Number(s.senderId) === currentUserId)
      .reduce((sum, s) => sum + Number(s.amount || 0), 0)
  );
  const pendingByPair = settlements
    .filter((s) => s.status === "PENDING")
    .reduce((acc, s) => {
      const key = `${Number(s.senderId)}-${Number(s.receiverId)}`;
      acc[key] = round2((acc[key] || 0) + Number(s.amount || 0));
      return acc;
    }, {});
  const myOutgoingPlans = simplifiedTransactions.filter(
    (tx) => Number(tx.fromUserId) === currentUserId
  );
  const firstPayableTx =
    myOutgoingPlans.find((tx) => {
      const alreadyPending = pendingByPair[`${Number(tx.fromUserId)}-${Number(tx.toUserId)}`] || 0;
      return round2(Number(tx.amount || 0) - alreadyPending) > 0.01;
    }) || myOutgoingPlans[0];
  const openSettleModal = () => {
    if (firstPayableTx) {
      const alreadyPending =
        pendingByPair[`${Number(firstPayableTx.fromUserId)}-${Number(firstPayableTx.toUserId)}`] || 0;
      const rem = round2(Number(firstPayableTx.amount || 0) - alreadyPending);
      setSettlePrefill({
        receiverId: firstPayableTx.toUserId,
        amount: rem > 0 ? rem : "",
      });
    } else {
      setSettlePrefill({});
    }
    setSettleOpen(true);
  };
  const myRemainingToPay = myBalance < -0.01 ? round2(Math.abs(myBalance) - pendingOutgoingTotal) : 0;
  const settlePayableSummary =
    myBalance >= -0.01
      ? {
          canPay: false,
          message:
            myBalance > 0.01
              ? `You are set to receive ${formatCurrency(myBalance)} in this group, so you don't need to send a payment right now.`
              : "Your balance is already settled in this group.",
        }
      : myRemainingToPay <= 0.01
        ? {
            canPay: false,
            message: `All of your pending payment (${formatCurrency(Math.abs(myBalance))}) is already waiting for approval.`,
          }
        : {
            canPay: true,
            message:
              pendingOutgoingTotal > 0.01
                ? `You need to pay ${formatCurrency(Math.abs(myBalance))} total (${formatCurrency(pendingOutgoingTotal)} pending approval, ${formatCurrency(myRemainingToPay)} remaining).`
                : `You need to pay ${formatCurrency(myRemainingToPay)} in this group.`,
          };

  return (
    <AppShell title={group?.name || "Group Details"} activeKey="groups">
      {loading ? (
        <LoadingState message="Loading group details…" />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadAll} />
      ) : !group ? null : (
        <>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to="/groups">Groups</Link>
            <span aria-hidden="true">/</span>
            <span>{group.name}</span>
          </nav>

          {isArchived ? (
            <div className="banner banner--warning" style={{ marginBottom: "var(--space-5)" }}>
              <div className="banner__content">
                This group is archived. Historical expenses and settlements remain visible in read-only mode.
              </div>
            </div>
          ) : null}

          <div className="page-header">
            <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-4)" }}>
              <div
                className="group-card__icon"
                style={{ width: "52px", height: "52px", background: meta.bg, color: meta.color }}
              >
                <CategoryIcon category={group?.category} size={24} />
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  <h2 className="page-header__title">{group.name}</h2>
                  <span className="badge badge--neutral">{meta.label}</span>
                  {isAdmin ? <span className="badge badge--primary">Admin</span> : null}
                  {isArchived ? <span className="badge badge--warning">Archived</span> : null}
                </div>
                <p className="page-header__subtitle">{group.description || "Shared expense group"}</p>
              </div>
            </div>

            {!isArchived ? (
              <div className="page-header__actions">
                {isAdmin ? (
                  <>
                    <button type="button" className="btn btn--secondary" onClick={openEditGroup}>
                      Edit Group
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={() => {
                        setInviteEmail("");
                        setInviteError("");
                        setInviteModalOpen(true);
                      }}
                    >
                      + Invite
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={openSettleModal}
                >
                  Settle Up
                </button>
                <Link to={`/expenses/add?groupId=${groupId}`} className="btn btn--primary">
                  + Add Expense
                </Link>
              </div>
            ) : null}
          </div>

          <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            <div className="card kpi-card">
              <span className="kpi-card__label">Total Group Spend</span>
              <div className="kpi-card__value">{formatCurrency(totalExpense)}</div>
              <span className="kpi-card__hint">
                {expenses.length} expense{expenses.length === 1 ? "" : "s"} recorded
              </span>
            </div>
            <div className="card kpi-card">
              <span className="kpi-card__label">Your Balance ({balLabel})</span>
              <div className={`kpi-card__value ${balCls}`}>
                {formatCurrency(myBalance, { showSign: Math.abs(myBalance) > 0.01 })}
              </div>
              <span className="kpi-card__hint">Updated when payments are confirmed</span>
            </div>
            <div className="card kpi-card">
              <span className="kpi-card__label">Members</span>
              <div className="kpi-card__value">{group.members?.length || 0}</div>
              <span className="kpi-card__hint">
                {pendingInvites.length} pending invite{pendingInvites.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          <div className="tabs" role="tablist" aria-label="Group sections">
            <button
              type="button"
              className="tab-btn"
              role="tab"
              aria-selected={activeTab === "overview"}
              onClick={() => setTab("overview")}
            >
              Overview
            </button>
            <button
              type="button"
              className="tab-btn"
              role="tab"
              aria-selected={activeTab === "expenses"}
              onClick={() => setTab("expenses")}
            >
              Expenses ({expenses.length})
            </button>
            <button
              type="button"
              className="tab-btn"
              role="tab"
              aria-selected={activeTab === "members"}
              onClick={() => setTab("members")}
            >
              Members ({group.members?.length || 0})
            </button>
            <button
              type="button"
              className="tab-btn"
              role="tab"
              aria-selected={activeTab === "balances"}
              onClick={() => setTab("balances")}
            >
              Balances
            </button>
            <button
              type="button"
              className="tab-btn"
              role="tab"
              aria-selected={activeTab === "payments"}
              onClick={() => setTab("payments")}
            >
              Payments ({settlements.length})
            </button>
          </div>

          {activeTab === "overview" ? (
            <div className="dashboard-grid" style={{ marginBottom: 0 }}>
              <section className="card">
                <div className="card__header">
                  <div>
                    <h3 className="card__title">Recent Expenses</h3>
                    <p className="card__subtitle">Latest shared bills in {group.name}</p>
                  </div>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setTab("expenses")}>
                    View all
                  </button>
                </div>
                {expenses.length === 0 ? (
                  <EmptyState
                    icon={<Receipt size={24} strokeWidth={1.8} />}
                    title="No expenses yet"
                    description="Add the first bill to start tracking splits."
                    action={
                      !isArchived ? (
                        <Link to={`/expenses/add?groupId=${groupId}`} className="btn btn--primary btn--sm">
                          + Add Expense
                        </Link>
                      ) : null
                    }
                  />
                ) : (
                  <div className="item-list">
                    {expenses.slice(0, 4).map((e) => {
                      const eMeta = getCategoryMeta(e.category);
                      return (
                        <div key={e.expenseId} className="item-row">
                          <div className="item-row__icon" style={{ background: eMeta.bg, color: eMeta.color }}>
                            <CategoryIcon category={e.category} size={18} />
                          </div>
                          <div className="item-row__main">
                            <div className="item-row__title">{e.title}</div>
                            <div className="item-row__meta">
                              Paid by {e.paidByName} · {formatDate(e.expenseDate)} · {e.splitType}
                            </div>
                          </div>
                          <div className="item-row__right">
                            <span className="money font-bold">{formatCurrency(e.amount)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <div style={{ display: "grid", gap: "var(--space-5)", alignContent: "start" }}>
                <section className="card">
                  <div className="card__header">
                    <h3 className="card__title">Group Snapshot</h3>
                  </div>
                  <div className="card__body" style={{ display: "grid", gap: ".75rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span className="text-muted">Category</span>
                      <span className="font-semibold">{meta.label}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span className="text-muted">Created</span>
                      <span className="font-semibold">{formatDate(group.createdAt)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span className="text-muted">Pending payments</span>
                      <span className="font-semibold">
                        {settlements.filter((s) => s.status === "PENDING").length}
                      </span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span className="text-muted">Your role</span>
                      <StatusBadge status={group.myRole} />
                    </div>
                  </div>
                </section>

                {!isArchived ? (
                  <section className="card" style={{ borderColor: "#FECACA" }}>
                    <div
                      className="card__body card__body--compact"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "var(--space-3)",
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <h4 className="font-semibold text-sm">{isAdmin ? "Archive Group" : "Leave Group"}</h4>
                        <p className="text-xs text-muted">
                          {isAdmin
                            ? "Hide this group once all balances and pending payments are cleared."
                            : "Available once your balance is ₹0 and no payments are pending."}
                        </p>
                      </div>
                      {isAdmin ? (
                        <button
                          type="button"
                          className="btn btn--danger-outline btn--sm"
                          onClick={() =>
                            setConfirmState({
                              title: `Archive "${group.name}"?`,
                              message: "Members will be notified and this group will move out of active lists.",
                              confirmText: "Archive Group",
                              tone: "danger",
                              action: async () => {
                                await apiRequest(`/groups/${groupId}`, "DELETE");
                                showToast("Group archived", "info");
                                navigate("/groups");
                              },
                            })
                          }
                        >
                          Archive
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--danger-outline btn--sm"
                          onClick={() =>
                            setConfirmState({
                              title: `Leave "${group.name}"?`,
                              message: "You can only leave when your balance is ₹0 and no settlements are pending.",
                              confirmText: "Leave Group",
                              tone: "danger",
                              action: async () => {
                                await apiRequest(`/groups/${groupId}/leave`, "POST");
                                showToast("Left group successfully", "info");
                                navigate("/groups");
                              },
                            })
                          }
                        >
                          Leave
                        </button>
                      )}
                    </div>
                  </section>
                ) : null}
              </div>
            </div>
          ) : null}

          {activeTab === "expenses" ? (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "var(--space-3)",
                  marginBottom: "var(--space-4)",
                }}
              >
                <h3 style={{ fontSize: "var(--text-lg)" }}>All Expenses</h3>
                {!isArchived ? (
                  <Link to={`/expenses/add?groupId=${groupId}`} className="btn btn--primary btn--sm">
                    + Add Expense
                  </Link>
                ) : null}
              </div>
              <div className="card">
                {expenses.length === 0 ? (
                  <EmptyState
                    icon={<Receipt size={24} strokeWidth={1.8} />}
                    title="No expenses recorded"
                    description="Track food, travel, rent, or other shared bills for this group."
                    action={
                      !isArchived ? (
                        <Link to={`/expenses/add?groupId=${groupId}`} className="btn btn--primary btn--sm">
                          + Add First Expense
                        </Link>
                      ) : null
                    }
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Expense</th>
                          <th>Category</th>
                          <th>Paid By</th>
                          <th>Split</th>
                          <th>Date</th>
                          <th className="col-right">Amount</th>
                          <th className="col-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expenses.map((e) => {
                          const eMeta = getCategoryMeta(e.category);
                          const mySplit = (e.splits || []).find((s) => Number(s.userId) === currentUserId);
                          const canModify = !isArchived && Number(e.createdById) === currentUserId;
                          return (
                            <tr key={e.expenseId}>
                              <td>
                                <div className="font-semibold">{e.title}</div>
                                {e.description ? <div className="text-xs text-muted">{e.description}</div> : null}
                                {mySplit ? (
                                  <div className="text-xs text-positive font-medium">
                                    Your share: {formatCurrency(mySplit.shareAmount)}
                                  </div>
                                ) : null}
                              </td>
                              <td>
                                <span className="badge badge--neutral">
                                  <CategoryIcon category={e.category} size={13} /> {eMeta.label}
                                </span>
                              </td>
                              <td>{e.paidByName}</td>
                              <td>
                                <span className="badge badge--info">{e.splitType}</span>
                              </td>
                              <td className="text-muted">{formatDate(e.expenseDate)}</td>
                              <td className="col-right money font-bold">{formatCurrency(e.amount)}</td>
                              <td className="col-right" style={{ whiteSpace: "nowrap" }}>
                                {canModify ? (
                                  <>
                                    <Link
                                      to={`/expenses/edit?groupId=${groupId}&expenseId=${e.expenseId}`}
                                      className="btn btn--ghost btn--sm"
                                    >
                                      Edit
                                    </Link>
                                    <button
                                      type="button"
                                      className="btn btn--ghost btn--sm text-danger"
                                      onClick={() =>
                                        setConfirmState({
                                          title: `Delete "${e.title}"?`,
                                          message: "This removes the expense and recalculates everyone's balances.",
                                          confirmText: "Delete Expense",
                                          tone: "danger",
                                          action: async () => {
                                            await apiRequest(
                                              `/groups/${groupId}/expenses/${e.expenseId}`,
                                              "DELETE"
                                            );
                                            showToast("Expense deleted", "success");
                                            await loadAll();
                                          },
                                        })
                                      }
                                    >
                                      Delete
                                    </button>
                                  </>
                                ) : (
                                  <span className="text-xs text-muted">By {e.createdByName}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}

          {activeTab === "members" ? (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "var(--space-3)",
                  marginBottom: "var(--space-5)",
                }}
              >
                <div>
                  <h3 style={{ fontSize: "var(--text-lg)" }}>Group Members &amp; Invitations</h3>
                  <p className="text-xs text-muted">
                    {group.members?.length || 0} accepted · {pendingInvites.length} pending invitation
                    {pendingInvites.length === 1 ? "" : "s"}
                  </p>
                </div>
                {isAdmin && !isArchived ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      setInviteEmail("");
                      setInviteError("");
                      setInviteModalOpen(true);
                    }}
                  >
                    + Invite Member
                  </button>
                ) : null}
              </div>

              <div className="card" style={{ marginBottom: "var(--space-5)" }}>
                <div className="card__header">
                  <h4 className="card__title">Accepted Members ({group.members?.length || 0})</h4>
                </div>
                <div className="item-list">
                  {(group.members || []).map((m) => {
                    const isMe = Number(m.userId) === currentUserId;
                    const canManage = isAdmin && !isArchived && !isMe;
                    return (
                      <div key={m.userId} className="item-row">
                        <span className={`avatar ${getAvatarTone(m.userId)}`}>{getInitials(m.name)}</span>
                        <div className="item-row__main">
                          <div className="item-row__title">
                            {m.name} {isMe ? <span className="text-xs text-muted font-medium">(You)</span> : null}
                          </div>
                          <div className="item-row__meta">
                            {m.email} · Joined {formatDate(m.joinedAt)}
                          </div>
                        </div>
                        <div className="item-row__right">
                          <StatusBadge status={m.role} />
                          {canManage ? (
                            <>
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={() => handleRoleToggle(m)}
                              >
                                {m.role === "ADMIN" ? "Make Member" : "Make Admin"}
                              </button>
                              <button
                                type="button"
                                className="btn btn--danger-outline btn--sm"
                                onClick={() =>
                                  setConfirmState({
                                    title: `Remove ${m.name}?`,
                                    message: "Only members with a ₹0 settled balance can be removed.",
                                    confirmText: "Remove Member",
                                    tone: "danger",
                                    action: async () => {
                                      await apiRequest(`/groups/${groupId}/members/${m.userId}`, "DELETE");
                                      showToast(`${m.name} removed from group`, "info");
                                      await loadAll();
                                    },
                                  })
                                }
                              >
                                Remove
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {isAdmin ? (
                <>
                  <div className="card">
                    <div className="card__header">
                      <h4 className="card__title">Pending Invitations ({pendingInvites.length})</h4>
                    </div>
                    {pendingInvites.length === 0 ? (
                      <EmptyState
                        icon={<Mail size={24} strokeWidth={1.8} />}
                        title="No pending invitations"
                        description="Invite registered friends by email to start splitting expenses together."
                      />
                    ) : (
                      <div className="item-list">
                        {pendingInvites.map((inv) => (
                          <div key={inv.invitationId} className="item-row">
                            <span className={`avatar ${getAvatarTone(inv.invitedUserEmail)}`} style={{ opacity: 0.8 }}>
                              {getInitials(inv.invitedUserName || inv.invitedUserEmail)}
                            </span>
                            <div className="item-row__main">
                              <div className="item-row__title">{inv.invitedUserName || inv.invitedUserEmail}</div>
                              <div className="item-row__meta">
                                {inv.invitedUserEmail} · Invited by {inv.invitedByName} on {formatDate(inv.createdAt)}
                              </div>
                            </div>
                            <div className="item-row__right">
                              <StatusBadge status={inv.status} />
                              {!isArchived ? (
                                <button
                                  type="button"
                                  className="btn btn--danger-outline btn--sm"
                                  onClick={() => handleCancelInvite(inv.invitationId)}
                                >
                                  Cancel
                                </button>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {resolvedInvites.length > 0 ? (
                    <details className="card" style={{ marginTop: "var(--space-5)", padding: 0 }}>
                      <summary
                        style={{
                          padding: "var(--space-4) var(--space-5)",
                          cursor: "pointer",
                          fontWeight: 600,
                          color: "var(--color-text-secondary)",
                        }}
                      >
                        Past invitations ({resolvedInvites.length})
                      </summary>
                      <div className="item-list" style={{ borderTop: "1px solid var(--color-border)" }}>
                        {resolvedInvites.map((inv) => (
                          <div key={inv.invitationId} className="item-row">
                            <div className="item-row__main">
                              <div className="item-row__title">{inv.invitedUserName || inv.invitedUserEmail}</div>
                              <div className="item-row__meta">
                                {inv.invitedUserEmail} · Responded {formatDate(inv.respondedAt || inv.createdAt)}
                              </div>
                            </div>
                            <div className="item-row__right">
                              <StatusBadge status={inv.status} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}

          {activeTab === "balances" ? (
            <div className="dashboard-grid" style={{ gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1fr)", marginBottom: 0 }}>
              <section className="card">
                <div className="card__header">
                  <div>
                    <h3 className="card__title">Member Summary</h3>
                    <p className="card__subtitle">Calculated automatically from expenses and confirmed payments</p>
                  </div>
                  <span className="money font-bold text-sm">Total: {formatCurrency(totalExpense)}</span>
                </div>
                {balances.length === 0 ? (
                  <EmptyState
                    icon={<Scale size={24} strokeWidth={1.8} />}
                    title="No balances yet"
                    description="Add expenses to see each member's summary."
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Member</th>
                          <th className="col-right">Paid</th>
                          <th className="col-right">Share</th>
                          <th className="col-right">Settled</th>
                          <th className="col-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {balances.map((b) => {
                          const isMe = Number(b.userId) === currentUserId;
                          const net = Number(b.netBalance || 0);
                          const netCls = net > 0.01 ? "text-positive" : net < -0.01 ? "text-danger" : "text-muted";
                          const settledNet = Number(b.settlementsSent || 0) - Number(b.settlementsReceived || 0);
                          return (
                            <tr key={b.userId}>
                              <td>
                                <div style={{ display: "flex", alignItems: "center", gap: ".6rem" }}>
                                  <span className={`avatar avatar--sm ${getAvatarTone(b.userId)}`}>
                                    {getInitials(b.name)}
                                  </span>
                                  <div>
                                    <div className="font-semibold">
                                      {b.name} {isMe ? <span className="text-xs text-muted">(You)</span> : null}
                                    </div>
                                    <div className="text-xs text-muted">{b.email}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="col-right money">{formatCurrency(b.totalPaid)}</td>
                              <td className="col-right money">{formatCurrency(b.totalShare)}</td>
                              <td className="col-right money text-muted">
                                {formatCurrency(settledNet, { showSign: settledNet !== 0 })}
                              </td>
                              <td className={`col-right money font-bold ${netCls}`}>
                                {formatCurrency(net, { showSign: Math.abs(net) > 0.01 })}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="card">
                <div className="card__header">
                  <div>
                    <h3 className="card__title">Recommended Payments</h3>
                    <p className="card__subtitle">
                      {simplifyPlan?.guaranteedOptimal
                        ? "Fewest possible payments to settle everyone up"
                        : "Fast payment plan to settle everyone up"}
                    </p>
                  </div>
                  <span className="badge badge--primary">
                    {simplifiedTransactions.length} payment{simplifiedTransactions.length === 1 ? "" : "s"}
                  </span>
                </div>
                {simplifiedTransactions.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 size={24} strokeWidth={1.8} />}
                    title="Everyone is settled!"
                    description="No pending payments are needed in this group."
                  />
                ) : (
                  <div>
                    {simplifiedTransactions.map((tx) => {
                      const iAmSender = Number(tx.fromUserId) === currentUserId;
                      const iAmReceiver = Number(tx.toUserId) === currentUserId;
                      const alreadyPending =
                        pendingByPair[`${Number(tx.fromUserId)}-${Number(tx.toUserId)}`] || 0;
                      const remainingAmount = round2(Number(tx.amount || 0) - alreadyPending);
                      return (
                        <div key={`${tx.fromUserId}-${tx.toUserId}`} className="simplify-tx">
                          <div className="simplify-tx__flow">
                            <span className={`avatar avatar--sm ${getAvatarTone(tx.fromUserId)}`}>
                              {getInitials(tx.fromUserName)}
                            </span>
                            <strong>{iAmSender ? "You" : tx.fromUserName}</strong>
                            <span className="simplify-tx__arrow" aria-label="pays">
                              <ArrowRight size={14} strokeWidth={2} aria-hidden="true" /> pays <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
                            </span>
                            <span className={`avatar avatar--sm ${getAvatarTone(tx.toUserId)}`}>
                              {getInitials(tx.toUserName)}
                            </span>
                            <strong>{iAmReceiver ? "You" : tx.toUserName}</strong>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: ".65rem" }}>
                            <span
                              className={`money font-bold ${
                                iAmSender ? "text-danger" : iAmReceiver ? "text-positive" : ""
                              }`}
                            >
                              {formatCurrency(tx.amount)}
                            </span>
                            {iAmSender && !isArchived ? (
                              remainingAmount > 0.01 ? (
                                <button
                                  type="button"
                                  className="btn btn--primary btn--sm"
                                  onClick={() => {
                                    setSettlePrefill({
                                      receiverId: tx.toUserId,
                                      amount: remainingAmount,
                                    });
                                    setSettleOpen(true);
                                  }}
                                >
                                  Settle Up
                                </button>
                              ) : (
                                <span className="badge badge--warning">Payment Pending</span>
                              )
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {activeTab === "payments" ? (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "var(--space-3)",
                  marginBottom: "var(--space-4)",
                }}
              >
                <div>
                  <h3 style={{ fontSize: "var(--text-lg)" }}>Group Settlement Payments</h3>
                  <p className="text-xs text-muted">Only the receiver can confirm or reject a pending payment.</p>
                </div>
                {!isArchived ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={openSettleModal}
                  >
                    Record Payment
                  </button>
                ) : null}
              </div>

              <div className="card">
                {settlements.length === 0 ? (
                  <EmptyState
                    icon={<Wallet size={24} strokeWidth={1.8} />}
                    title="No payments recorded yet"
                    description="Use Settle Up to record a UPI, Cash, Card, or Bank Transfer payment."
                  />
                ) : (
                  <div className="item-list">
                    {settlements.map((s) => {
                      const canConfirm = !isArchived && s.status === "PENDING" && Number(s.receiverId) === currentUserId;
                      return (
                        <div key={s.settlementId} className="item-row">
                          <div
                            className="item-row__icon"
                            style={{ background: "var(--color-primary-tint)", color: "var(--color-primary)" }}
                          >
                            <ArrowLeftRight size={18} strokeWidth={2} aria-hidden="true" />
                          </div>
                          <div className="item-row__main">
                            <div className="item-row__title">
                              {s.senderName} → {s.receiverName}
                            </div>
                            <div className="item-row__meta">
                              <span>{getPaymentMethodLabel(s.paymentMethod)}</span>
                              <span>•</span>
                              <span>{formatDate(s.createdAt, true)}</span>
                              {s.note ? <span>• {s.note}</span> : null}
                            </div>
                          </div>
                          <div className="item-row__right">
                            <span className="money font-bold">{formatCurrency(s.amount)}</span>
                            <StatusBadge status={s.status} />
                            {canConfirm ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--primary btn--sm"
                                  onClick={() => handleSettlementAction(s.settlementId, "CONFIRM")}
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--danger-outline btn--sm"
                                  onClick={() => handleSettlementAction(s.settlementId, "REJECT")}
                                >
                                  Reject
                                </button>
                              </>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </>
      )}

      <Modal
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title="Invite Member"
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setInviteModalOpen(false)}
              disabled={inviteBusy}
            >
              Cancel
            </button>
            <button type="submit" form="invite-member-form" className="btn btn--primary" disabled={inviteBusy}>
              {inviteBusy ? <span className="btn-spinner" aria-hidden="true" /> : null}
              {inviteBusy ? "Sending…" : "Send Invitation"}
            </button>
          </>
        }
      >
        <form id="invite-member-form" onSubmit={handleSendInvite} noValidate>
          {inviteError ? (
            <div className="banner banner--error" role="alert" style={{ marginBottom: "var(--space-4)" }}>
              <div className="banner__content">{inviteError}</div>
            </div>
          ) : null}
          <div className="form-group">
            <label className="form-label" htmlFor="inv-email">
              Registered user's email address <span className="required">*</span>
            </label>
            <input
              id="inv-email"
              type="email"
              className="form-control"
              placeholder="friend@example.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
            <span className="form-hint">They will receive an invitation notification to accept or decline.</span>
          </div>
        </form>
      </Modal>

      <Modal
        open={editGroupOpen}
        onClose={() => setEditGroupOpen(false)}
        title="Edit Group Settings"
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setEditGroupOpen(false)}
              disabled={editBusy}
            >
              Cancel
            </button>
            <button type="submit" form="edit-group-form" className="btn btn--primary" disabled={editBusy}>
              {editBusy ? <span className="btn-spinner" aria-hidden="true" /> : null}
              {editBusy ? "Saving…" : "Save Changes"}
            </button>
          </>
        }
      >
        <form id="edit-group-form" onSubmit={handleSaveGroup} noValidate>
          {editError ? (
            <div className="banner banner--error" role="alert" style={{ marginBottom: "var(--space-4)" }}>
              <div className="banner__content">{editError}</div>
            </div>
          ) : null}
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="eg-name">
                Group name <span className="required">*</span>
              </label>
              <input
                id="eg-name"
                type="text"
                className="form-control"
                maxLength={100}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="eg-cat">
                Category
              </label>
              <select
                id="eg-cat"
                className="form-control"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
              >
                {APP_CONFIG.GROUP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat]?.label || cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="eg-desc">
                Description
              </label>
              <textarea
                id="eg-desc"
                className="form-control"
                maxLength={500}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
            </div>
          </div>
        </form>
      </Modal>

      <SettlePaymentModal
        open={settleOpen}
        onClose={() => setSettleOpen(false)}
        fixedGroupId={groupId}
        fixedMembers={group?.members || EMPTY_MEMBERS}
        prefill={settlePrefill}
        payableSummary={settlePayableSummary}
        onRecorded={async () => {
          await loadAll();
          setTab("payments");
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmText={confirmState?.confirmText}
        tone={confirmState?.tone}
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={executeConfirm}
      />
    </AppShell>
  );
}
