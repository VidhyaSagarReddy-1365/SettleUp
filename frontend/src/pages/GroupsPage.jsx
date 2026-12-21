import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Clock, Receipt, Users } from "lucide-react";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { CreateGroupModal } from "../components/CreateGroupModal.jsx";
import { EmptyState, ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { CategoryIcon } from "../components/Icons.jsx";
import { APP_CONFIG, CATEGORY_META } from "../utils/constants.js";
import { formatCurrency, getCategoryMeta } from "../utils/formatters.js";

export function GroupsPage() {
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest("/groups", "GET");
      setGroups(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err.message || "Could not load groups.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const query = search.trim().toLowerCase();
  const filtered = groups.filter((g) => {
    const matchCat = categoryFilter === "ALL" || g.category === categoryFilter;
    const matchQ =
      !query ||
      g.name.toLowerCase().includes(query) ||
      (g.description || "").toLowerCase().includes(query);
    return matchCat && matchQ;
  });

  return (
    <AppShell title="Groups" activeKey="groups">
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Your Expense Groups</h2>
          <p className="page-header__subtitle">Organize trips, flatmates, and friend hangouts.</p>
        </div>
        <div className="page-header__actions">
          <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}>
            + Create Group
          </button>
        </div>
      </div>

      <div className="filters-bar">
        <div className="form-group" style={{ flex: 2 }}>
          <label className="form-label" htmlFor="group-search">
            Search groups
          </label>
          <input
            id="group-search"
            type="search"
            className="form-control"
            placeholder="Search by group name or description…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ maxWidth: "220px" }}>
          <label className="form-label" htmlFor="group-cat-filter">
            Category
          </label>
          <select
            id="group-cat-filter"
            className="form-control"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All categories</option>
            {APP_CONFIG.GROUP_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_META[cat]?.label || cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Loading your groups…" />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadGroups} />
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Users size={24} strokeWidth={1.8} />}
            title={groups.length === 0 ? "No groups yet" : "No matching groups"}
            description={
              groups.length === 0
                ? "Create your first group to start splitting expenses with friends."
                : "Try clearing your search or category filter."
            }
            action={
              groups.length === 0 ? (
                <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}>
                  + Create Group
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="groups-grid">
          {filtered.map((g) => {
            const meta = getCategoryMeta(g.category);
            const bal = Number(g.netBalance || 0);
            const balCls = bal > 0 ? "text-positive" : bal < 0 ? "text-danger" : "text-muted";
            const balText = bal > 0 ? "To Receive" : bal < 0 ? "To Pay" : "Settled";

            return (
              <Link key={g.groupId} to={`/groups/${g.groupId}`} className="card group-card">
                <div className="group-card__top">
                  <div className="group-card__icon" style={{ background: meta.bg, color: meta.color }}>
                    <CategoryIcon category={g.category} size={20} />
                  </div>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <span className="badge badge--neutral">{meta.label}</span>
                    {g.myRole === "ADMIN" ? <span className="badge badge--primary">Admin</span> : null}
                  </div>
                </div>
                <h3 className="group-card__title">{g.name}</h3>
                <p className="group-card__desc">{g.description || "Shared expense group"}</p>
                <div
                  style={{
                    display: "flex",
                    gap: "var(--space-4)",
                    marginTop: "var(--space-3)",
                    fontSize: "var(--text-xs)",
                    color: "var(--color-text-muted)",
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Users size={13} strokeWidth={2} aria-hidden="true" />
                    {g.memberCount} member{g.memberCount === 1 ? "" : "s"}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Receipt size={13} strokeWidth={2} aria-hidden="true" />
                    {g.expenseCount} expense{g.expenseCount === 1 ? "" : "s"}
                  </span>
                  {g.pendingInvitationCount > 0 ? (
                    <span className="text-warning" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      <Clock size={13} strokeWidth={2} aria-hidden="true" />
                      {g.pendingInvitationCount} pending
                    </span>
                  ) : null}
                </div>
                <div className="group-card__footer">
                  <div>
                    <div className="group-card__balance-label">{balText}</div>
                    <div className={`group-card__balance-val ${balCls}`}>
                      {formatCurrency(bal, { absolute: true })}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="group-card__balance-label">Total spend</div>
                    <div className="money font-semibold text-sm">{formatCurrency(g.totalExpense)}</div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => navigate(`/groups/${created.groupId}`)}
      />
    </AppShell>
  );
}
