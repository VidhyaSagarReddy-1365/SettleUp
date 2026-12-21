import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Receipt, Users } from "lucide-react";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { ConfirmDialog } from "../components/ConfirmDialog.jsx";
import { EmptyState, ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { APP_CONFIG, CATEGORY_META } from "../utils/constants.js";
import { formatCurrency, getAvatarTone, getInitials, round2, todayIsoDate } from "../utils/formatters.js";

export function ExpenseFormPage({ mode = "add" }) {
  const isEdit = mode === "edit";
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const currentUserId = Number(user?.userId);

  const queryGroupId = searchParams.get("groupId");
  const queryExpenseId = searchParams.get("expenseId");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [groups, setGroups] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState("");
  const [members, setMembers] = useState([]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("FOOD");
  const [paidByUserId, setPaidByUserId] = useState("");
  const [expenseDate, setExpenseDate] = useState(todayIsoDate());
  const [description, setDescription] = useState("");
  const [splitType, setSplitType] = useState("EQUAL");
  const [splitState, setSplitState] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [formBanner, setFormBanner] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const initSplitsFromMembers = useCallback((memberList, prefillExpense = null) => {
    const prefillMap = new Map();
    if (prefillExpense?.splits) {
      prefillExpense.splits.forEach((s) => prefillMap.set(Number(s.userId), s));
    }
    const nextState = {};
    memberList.forEach((m) => {
      const uid = Number(m.userId);
      const prev = prefillMap.get(uid);
      nextState[uid] = {
        selected: prefillExpense ? Boolean(prev) : true,
        shareAmount: prev ? String(prev.shareAmount ?? "") : "",
        percentage: prev && prev.percentage != null ? String(prev.percentage) : "",
      };
    });
    setSplitState(nextState);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const grpRes = await apiRequest("/groups", "GET");
      const groupList = Array.isArray(grpRes.data) ? grpRes.data : [];
      setGroups(groupList);

      let targetGroupId = queryGroupId || "";
      let existing = null;

      if (isEdit) {
        if (!queryExpenseId) {
          setLoading(false);
          return;
        }
        const endpoint = targetGroupId
          ? `/groups/${targetGroupId}/expenses/${queryExpenseId}`
          : `/expenses/${queryExpenseId}`;
        const expRes = await apiRequest(endpoint, "GET");
        existing = expRes.data;
        targetGroupId = String(existing.groupId);
        setTitle(existing.title || "");
        setAmount(String(existing.amount ?? ""));
        setCategory(existing.category || "FOOD");
        setPaidByUserId(String(existing.paidById));
        setExpenseDate(existing.expenseDate || todayIsoDate());
        setDescription(existing.description || "");
        setSplitType(existing.splitType || "EQUAL");
      } else {
        if (!targetGroupId && groupList.length > 0) {
          targetGroupId = String(groupList[0].groupId);
        } else if (targetGroupId && !groupList.some((g) => String(g.groupId) === String(targetGroupId))) {
          targetGroupId = groupList.length > 0 ? String(groupList[0].groupId) : "";
        }
      }

      if (!targetGroupId) {
        setActiveGroupId("");
        setLoading(false);
        return;
      }

      setActiveGroupId(String(targetGroupId));
      const memRes = await apiRequest(`/groups/${targetGroupId}/members`, "GET");
      const memList = Array.isArray(memRes.data) ? memRes.data : [];
      setMembers(memList);

      if (!isEdit) {
        const defaultPayer = memList.some((m) => Number(m.userId) === currentUserId)
          ? String(currentUserId)
          : memList[0]?.userId
          ? String(memList[0].userId)
          : "";
        setPaidByUserId(defaultPayer);
      }

      initSplitsFromMembers(memList, existing);
    } catch (err) {
      setError(err.message || "Could not load expense form.");
    } finally {
      setLoading(false);
    }
  }, [isEdit, queryGroupId, queryExpenseId, currentUserId, initSplitsFromMembers]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleGroupSwitch = async (nextGroupId) => {
    setActiveGroupId(nextGroupId);
    setSearchParams({ groupId: nextGroupId }, { replace: true });
    try {
      const memRes = await apiRequest(`/groups/${nextGroupId}/members`, "GET");
      const memList = Array.isArray(memRes.data) ? memRes.data : [];
      setMembers(memList);
      const defaultPayer = memList.some((m) => Number(m.userId) === currentUserId)
        ? String(currentUserId)
        : memList[0]?.userId
        ? String(memList[0].userId)
        : "";
      setPaidByUserId(defaultPayer);
      initSplitsFromMembers(memList, null);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const selectedIds = members.map((m) => Number(m.userId)).filter((uid) => splitState[uid]?.selected);
  const totalAmount = round2(amount);

  // Deterministic equal-split preview matching backend MoneyUtils.calculateEqualSplits (paise remainder in ascending userId order)
  const equalShareMap = new Map();
  if (splitType === "EQUAL" && selectedIds.length > 0 && totalAmount > 0) {
    const sorted = [...selectedIds].sort((a, b) => a - b);
    const totalPaise = Math.round(totalAmount * 100);
    const basePaise = Math.floor(totalPaise / sorted.length);
    const remainderPaise = totalPaise % sorted.length;
    sorted.forEach((uid, idx) => {
      const sharePaise = idx < remainderPaise ? basePaise + 1 : basePaise;
      equalShareMap.set(uid, sharePaise / 100);
    });
  }

  const getSplitValidation = () => {
    if (selectedIds.length === 0) {
      return { valid: false, message: "Select at least 1 participant to split this expense." };
    }
    if (splitType === "EQUAL") {
      const approx = totalAmount > 0 ? round2(totalAmount / selectedIds.length) : 0;
      return {
        valid: true,
        message: `Splitting ${formatCurrency(totalAmount)} equally across ${selectedIds.length} member${
          selectedIds.length === 1 ? "" : "s"
        } (~${formatCurrency(approx)} each).`,
      };
    }
    if (splitType === "EXACT") {
      const sum = round2(selectedIds.reduce((acc, uid) => acc + Number(splitState[uid]?.shareAmount || 0), 0));
      const diff = round2(totalAmount - sum);
      const valid = totalAmount > 0 && Math.abs(diff) < 0.005;
      return {
        valid,
        message: valid
          ? `Exact shares match total (${formatCurrency(totalAmount)}).`
          : `Assigned ${formatCurrency(sum)} of ${formatCurrency(totalAmount)} (${
              diff > 0 ? `${formatCurrency(diff)} remaining` : `${formatCurrency(Math.abs(diff))} over`
            }).`,
      };
    }
    const pctSum = round2(selectedIds.reduce((acc, uid) => acc + Number(splitState[uid]?.percentage || 0), 0));
    const valid = Math.abs(pctSum - 100) < 0.01;
    return {
      valid,
      message: valid ? "Percentages total 100%." : `Percentages (${pctSum}%) must add up to exactly 100%.`,
    };
  };

  const splitSummary = getSplitValidation();

  const handleAutoFill = () => {
    if (selectedIds.length === 0) return;
    const next = { ...splitState };
    const sorted = [...selectedIds].sort((a, b) => a - b);
    if (splitType === "EXACT") {
      const totalPaise = Math.round(totalAmount * 100);
      const basePaise = Math.floor(totalPaise / sorted.length);
      const remPaise = totalPaise % sorted.length;
      sorted.forEach((uid, idx) => {
        const sharePaise = idx < remPaise ? basePaise + 1 : basePaise;
        next[uid] = { ...next[uid], shareAmount: (sharePaise / 100).toFixed(2) };
      });
    } else if (splitType === "PERCENTAGE") {
      const totalBp = 10000;
      const baseBp = Math.floor(totalBp / sorted.length);
      const remBp = totalBp % sorted.length;
      sorted.forEach((uid, idx) => {
        const pctBp = idx < remBp ? baseBp + 1 : baseBp;
        next[uid] = { ...next[uid], percentage: (pctBp / 100).toFixed(2) };
      });
    }
    setSplitState(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setFormBanner("");

    const errs = {};
    if (!title.trim()) errs.title = "Expense title is required";
    if (!totalAmount || totalAmount <= 0) errs.amount = "Enter an amount greater than ₹0";
    if (!expenseDate) errs.expenseDate = "Expense date is required";
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    if (!splitSummary.valid) {
      setFormBanner(splitSummary.message);
      return;
    }

    const splits = selectedIds.map((uid) => {
      const st = splitState[uid] || {};
      if (splitType === "EXACT") return { userId: uid, shareAmount: round2(st.shareAmount) };
      if (splitType === "PERCENTAGE") return { userId: uid, percentage: round2(st.percentage) };
      return { userId: uid };
    });

    const payload = {
      title: title.trim(),
      description: description.trim(),
      amount: totalAmount,
      category,
      paidByUserId: Number(paidByUserId),
      splitType,
      expenseDate,
      splits,
    };

    setSubmitting(true);
    try {
      if (isEdit) {
        await apiRequest(`/groups/${activeGroupId}/expenses/${queryExpenseId}`, "PUT", payload);
        showToast("Expense updated successfully!", "success");
      } else {
        await apiRequest(`/groups/${activeGroupId}/expenses`, "POST", payload);
        showToast("Expense added successfully!", "success");
      }
      navigate(`/groups/${activeGroupId}?tab=expenses`);
    } catch (err) {
      if (err.details) setFieldErrors(err.details);
      setFormBanner(err.message || "Failed to save expense");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await apiRequest(`/groups/${activeGroupId}/expenses/${queryExpenseId}`, "DELETE");
      showToast("Expense deleted", "success");
      navigate(`/groups/${activeGroupId}?tab=expenses`);
    } catch (err) {
      showToast(err.message || "Failed to delete expense", "error");
      setDeleting(false);
      setDeleteConfirmOpen(false);
    }
  };

  const activeGroupName = groups.find((g) => String(g.groupId) === String(activeGroupId))?.name || "Group";
  const backUrl = activeGroupId ? `/groups/${activeGroupId}?tab=expenses` : "/groups";

  return (
    <AppShell title={isEdit ? "Edit Expense" : "Add Expense"} activeKey="groups">
      {loading ? (
        <LoadingState message={isEdit ? "Loading expense…" : "Loading group members…"} />
      ) : error ? (
        <div style={{ display: "grid", gap: "var(--space-4)" }}>
          <ErrorBanner message={error} onRetry={loadBootstrap} />
          <div>
            <Link to="/groups" className="btn btn--secondary">
              ← Back to Groups
            </Link>
          </div>
        </div>
      ) : isEdit && !queryExpenseId ? (
        <div className="card">
          <EmptyState
            icon={<Receipt size={24} strokeWidth={1.8} />}
            title="No expense selected"
            description="Choose an expense to edit from inside its group."
            action={
              <Link to={backUrl} className="btn btn--primary">
                Back to Groups
              </Link>
            }
          />
        </div>
      ) : !activeGroupId ? (
        <div className="card">
          <EmptyState
            icon={<Users size={24} strokeWidth={1.8} />}
            title="Create a group first"
            description="Expenses belong to a group so SettleUp can split shares and calculate balances."
            action={
              <Link to="/groups" className="btn btn--primary">
                Go to Groups
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to="/groups">Groups</Link>
            <span aria-hidden="true">/</span>
            <Link to={backUrl}>{activeGroupName}</Link>
            <span aria-hidden="true">/</span>
            <span>{isEdit ? "Edit Expense" : "Add Expense"}</span>
          </nav>

          <div className="page-header">
            <div>
              <h2 className="page-header__title">{isEdit ? "Edit Expense" : "Add New Expense"}</h2>
              <p className="page-header__subtitle">
                {isEdit
                  ? `Update bill details or adjust split shares in ${activeGroupName}.`
                  : `Record a shared bill in ${activeGroupName}.`}
              </p>
            </div>
            <div className="page-header__actions">
              {isEdit ? (
                <button
                  type="button"
                  className="btn btn--danger-outline"
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  Delete Expense
                </button>
              ) : null}
              <Link to={backUrl} className="btn btn--secondary">
                Cancel
              </Link>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="card" noValidate>
            <div className="card__body">
              {formBanner ? (
                <div className="banner banner--error" role="alert" style={{ marginBottom: "var(--space-5)" }}>
                  <div className="banner__content">{formBanner}</div>
                </div>
              ) : null}

              <div className="form-grid">
                {!isEdit && groups.length > 1 ? (
                  <div className="form-group">
                    <label className="form-label" htmlFor="exp-group">
                      Group <span className="required">*</span>
                    </label>
                    <select
                      id="exp-group"
                      className="form-control"
                      value={activeGroupId}
                      onChange={(e) => handleGroupSwitch(e.target.value)}
                    >
                      {groups.map((g) => (
                        <option key={g.groupId} value={g.groupId}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="form-grid form-grid--2">
                  <div className="form-group">
                    <label className="form-label" htmlFor="exp-title">
                      Expense title <span className="required">*</span>
                    </label>
                    <input
                      id="exp-title"
                      type="text"
                      className={`form-control ${fieldErrors.title ? "is-invalid" : ""}`}
                      placeholder="e.g. Dinner or Taxi Fare"
                      maxLength={150}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                    {fieldErrors.title ? <p className="field-error">{fieldErrors.title}</p> : null}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="exp-amount">
                      Amount (₹) <span className="required">*</span>
                    </label>
                    <div className="input-prefix-wrap">
                      <span className="input-prefix">₹</span>
                      <input
                        id="exp-amount"
                        type="number"
                        className={`form-control money ${fieldErrors.amount ? "is-invalid" : ""}`}
                        min="0.01"
                        step="0.01"
                        placeholder="0.00"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                      />
                    </div>
                    {fieldErrors.amount ? <p className="field-error">{fieldErrors.amount}</p> : null}
                  </div>
                </div>

                <div className="form-grid form-grid--3">
                  <div className="form-group">
                    <label className="form-label" htmlFor="exp-category">
                      Category <span className="required">*</span>
                    </label>
                    <select
                      id="exp-category"
                      className="form-control"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {APP_CONFIG.EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_META[cat]?.label || cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="exp-paidby">
                      Paid by <span className="required">*</span>
                    </label>
                    <select
                      id="exp-paidby"
                      className="form-control"
                      value={paidByUserId}
                      onChange={(e) => setPaidByUserId(e.target.value)}
                    >
                      {members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.name} {Number(m.userId) === currentUserId ? "(You)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="exp-date">
                      Expense date <span className="required">*</span>
                    </label>
                    <input
                      id="exp-date"
                      type="date"
                      className={`form-control ${fieldErrors.expenseDate ? "is-invalid" : ""}`}
                      value={expenseDate}
                      onChange={(e) => setExpenseDate(e.target.value)}
                      required
                    />
                    {fieldErrors.expenseDate ? <p className="field-error">{fieldErrors.expenseDate}</p> : null}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="exp-desc">
                    Notes (optional)
                  </label>
                  <input
                    id="exp-desc"
                    type="text"
                    className="form-control"
                    maxLength={500}
                    placeholder="Add bill details or receipt info"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ marginTop: "var(--space-2)" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "var(--space-2)",
                    }}
                  >
                    <span className="form-label">Split method &amp; participants</span>
                    {splitType !== "EQUAL" ? (
                      <button type="button" className="btn btn--ghost btn--sm" onClick={handleAutoFill}>
                        Auto-fill equally
                      </button>
                    ) : null}
                  </div>

                  <div className="split-type-tabs" role="group" aria-label="Split type">
                    {APP_CONFIG.SPLIT_TYPES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`split-type-btn ${splitType === st ? "is-active" : ""}`}
                        aria-pressed={splitType === st}
                        onClick={() => setSplitType(st)}
                      >
                        {st === "EQUAL" ? "Equal" : st === "EXACT" ? "Exact (₹)" : "Percentage (%)"}
                      </button>
                    ))}
                  </div>

                  <div className="participant-list">
                    {members.map((m) => {
                      const uid = Number(m.userId);
                      const st = splitState[uid] || { selected: false, shareAmount: "", percentage: "" };
                      const equalShare = st.selected ? (equalShareMap.get(uid) ?? 0) : 0;
                      return (
                        <div key={uid} className={`participant-row ${st.selected ? "is-selected" : ""}`}>
                          <input
                            type="checkbox"
                            className="participant-row__check"
                            checked={Boolean(st.selected)}
                            aria-label={`Include ${m.name}`}
                            onChange={(e) =>
                              setSplitState((prev) => ({
                                ...prev,
                                [uid]: { ...prev[uid], selected: e.target.checked },
                              }))
                            }
                          />
                          <span className={`avatar avatar--sm ${getAvatarTone(uid)}`}>{getInitials(m.name)}</span>
                          <div className="participant-row__info">
                            <div className="font-semibold text-sm">
                              {m.name} {uid === currentUserId ? <span className="text-xs text-muted">(You)</span> : null}
                            </div>
                            <div className="text-xs text-muted">{m.email}</div>
                          </div>

                          {splitType === "EQUAL" ? (
                            <span className="money font-semibold text-sm">
                              {st.selected ? formatCurrency(equalShare) : "₹0"}
                            </span>
                          ) : splitType === "EXACT" ? (
                            <div className="participant-row__input">
                              <div className="input-prefix-wrap">
                                <span className="input-prefix">₹</span>
                                <input
                                  type="number"
                                  className="form-control money"
                                  min="0"
                                  step="0.01"
                                  placeholder="0.00"
                                  disabled={!st.selected}
                                  value={st.shareAmount}
                                  onChange={(e) =>
                                    setSplitState((prev) => ({
                                      ...prev,
                                      [uid]: { ...prev[uid], shareAmount: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="participant-row__input">
                              <input
                                type="number"
                                className="form-control money"
                                min="0"
                                max="100"
                                step="0.01"
                                placeholder="0%"
                                disabled={!st.selected}
                                value={st.percentage}
                                onChange={(e) =>
                                  setSplitState((prev) => ({
                                    ...prev,
                                    [uid]: { ...prev[uid], percentage: e.target.value },
                                  }))
                                }
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className={`split-summary-bar ${splitSummary.valid ? "is-valid" : "is-invalid"}`}>
                    <span>{splitSummary.message}</span>
                    <span>
                      {selectedIds.length} participant{selectedIds.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="form-actions">
                <Link to={backUrl} className="btn btn--secondary">
                  Cancel
                </Link>
                <button type="submit" className="btn btn--primary" disabled={submitting}>
                  {submitting ? <span className="btn-spinner" aria-hidden="true" /> : null}
                  {submitting
                    ? isEdit
                      ? "Saving…"
                      : "Adding…"
                    : isEdit
                    ? "Save Changes"
                    : "Save Expense"}
                </button>
              </div>
            </div>
          </form>

          <ConfirmDialog
            open={deleteConfirmOpen}
            title={`Delete "${title || "this expense"}"?`}
            message="This removes the expense and recalculates everyone's balances."
            confirmText="Delete Expense"
            tone="danger"
            busy={deleting}
            onCancel={() => setDeleteConfirmOpen(false)}
            onConfirm={handleDelete}
          />
        </>
      )}
    </AppShell>
  );
}
