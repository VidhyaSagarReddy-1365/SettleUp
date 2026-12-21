import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, Clock } from "lucide-react";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { EmptyState, ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { CategoryIcon } from "../components/Icons.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { APP_CONFIG, CATEGORY_META } from "../utils/constants.js";
import {
  formatCurrency,
  formatDate,
  getCategoryMeta,
  getPaymentMethodLabel,
} from "../utils/formatters.js";

export function HistoryPage() {
  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState("");
  const [type, setType] = useState("");
  const [category, setCategory] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);

  useEffect(() => {
    apiRequest("/groups", "GET")
      .then((res) => setGroups(Array.isArray(res.data) ? res.data : []))
      .catch(() => setGroups([]));
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (groupId) params.set("groupId", groupId);
    if (type) params.set("type", type);
    if (category && category !== "ALL") params.set("category", category);
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);

    const qs = params.toString();
    try {
      const res = await apiRequest(qs ? `/history?${qs}` : "/history", "GET");
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (err) {
      setError(err.message || "Failed to load history.");
    } finally {
      setLoading(false);
    }
  }, [groupId, type, category, fromDate, toDate]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const grouped = new Map();
  items.forEach((item) => {
    const key = item.date || "Other";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  });

  const handleReset = () => {
    setGroupId("");
    setType("");
    setCategory("ALL");
    setFromDate("");
    setToDate("");
  };

  return (
    <AppShell title="History" activeKey="history">
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Activity History</h2>
          <p className="page-header__subtitle">Filter expenses and settlements across all your groups.</p>
        </div>
      </div>

      <div className="filters-bar">
        <div className="form-group">
          <label className="form-label" htmlFor="hf-group">
            Group
          </label>
          <select id="hf-group" className="form-control" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">All groups</option>
            {groups.map((g) => (
              <option key={g.groupId} value={g.groupId}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="hf-type">
            Type
          </label>
          <select id="hf-type" className="form-control" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Expenses &amp; Settlements</option>
            <option value="EXPENSE">Expenses only</option>
            <option value="SETTLEMENT">Settlements only</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="hf-cat">
            Category
          </label>
          <select id="hf-cat" className="form-control" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="ALL">All categories</option>
            {APP_CONFIG.EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_META[cat]?.label || cat}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="hf-from">
            From date
          </label>
          <input id="hf-from" type="date" className="form-control" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="hf-to">
            To date
          </label>
          <input id="hf-to" type="date" className="form-control" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>

        <button type="button" className="btn btn--secondary" onClick={handleReset}>
          Reset
        </button>
      </div>

      {loading ? (
        <LoadingState message="Filtering activity timeline…" />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadHistory} />
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Clock size={24} strokeWidth={1.8} />}
            title="No matching records"
            description="Adjust your group, type, category, or date filters to view more activity."
          />
        </div>
      ) : (
        <>
          <div style={{ marginBottom: "var(--space-3)", fontSize: "var(--text-xs)", color: "var(--color-text-muted)", fontWeight: 600 }}>
            Showing {items.length} record{items.length === 1 ? "" : "s"}
          </div>
          <div style={{ display: "grid", gap: "var(--space-5)" }}>
            {Array.from(grouped.entries()).map(([dateKey, rows]) => (
              <section key={dateKey} className="card">
                <div className="card__header" style={{ padding: "var(--space-3) var(--space-5)", background: "var(--color-bg)" }}>
                  <h3 className="text-xs font-semibold text-muted" style={{ textTransform: "uppercase", letterSpacing: ".06em" }}>
                    {formatDate(dateKey)}
                  </h3>
                  <span className="text-xs text-muted">
                    {rows.length} item{rows.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="item-list">
                  {rows.map((it) => {
                    const isExpense = it.type === "EXPENSE";
                    const meta = isExpense
                      ? getCategoryMeta(it.category)
                      : { bg: "#DCFCE7", color: "#15803D", label: "Payment" };
                    const to = isExpense
                      ? `/groups/${it.groupId}?tab=expenses`
                      : `/groups/${it.groupId}?tab=payments`;
                    return (
                      <Link key={`${it.type}-${it.id}`} to={to} className="item-row" style={{ color: "inherit" }}>
                        <div className="item-row__icon" style={{ background: meta.bg, color: meta.color }}>
                          {isExpense ? (
                            <CategoryIcon category={it.category} size={18} />
                          ) : (
                            <ArrowLeftRight size={18} strokeWidth={2} aria-hidden="true" />
                          )}
                        </div>
                        <div className="item-row__main">
                          <div className="item-row__title">{it.title}</div>
                          <div className="item-row__meta">
                            <span>{it.groupName}</span>
                            <span>•</span>
                            {isExpense ? (
                              <>
                                <span>Paid by {it.paidByName}</span>
                                <span>•</span>
                                <span>{it.splitType}</span>
                              </>
                            ) : (
                              <span>{getPaymentMethodLabel(it.paymentMethod)}</span>
                            )}
                            {it.description ? <span>• {it.description}</span> : null}
                          </div>
                        </div>
                        <div className="item-row__right" style={{ flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
                          <span className="money font-bold">{formatCurrency(it.amount)}</span>
                          {isExpense ? (
                            <span className="badge badge--neutral">
                              {meta.label}
                              {Number(it.myShare) > 0 ? ` · Share ${formatCurrency(it.myShare)}` : ""}
                            </span>
                          ) : (
                            <StatusBadge status={it.status} />
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </AppShell>
  );
}
