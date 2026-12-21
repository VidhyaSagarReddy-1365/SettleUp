import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { ArrowLeftRight, Bell, History, LayoutGrid, Menu, User, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { getAvatarTone, getInitials } from "../utils/formatters.js";
import { BrandLogo } from "./BrandLogo.jsx";
import { ConfirmDialog } from "./ConfirmDialog.jsx";

const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", to: "/dashboard", Icon: LayoutGrid },
  { key: "groups", label: "Groups", to: "/groups", Icon: Users },
  { key: "settlements", label: "Settlements", to: "/settlements", Icon: ArrowLeftRight },
  { key: "history", label: "History", to: "/history", Icon: History },
  { key: "notifications", label: "Notifications", to: "/notifications", hasBadge: true, Icon: Bell },
  { key: "profile", label: "Profile", to: "/profile", Icon: User },
];

export function AppShell({ title = "SettleUp", activeKey, children }) {
  const { user, unreadCount, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const initials = getInitials(user?.name);
  const tone = getAvatarTone(user?.userId || user?.name);
  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${drawerOpen ? "is-open" : ""}`}
        onClick={() => setDrawerOpen(false)}
      />

      <aside className={`sidebar ${drawerOpen ? "is-open" : ""}`} aria-label="Primary navigation">
        <Link to="/dashboard" className="sidebar__brand" onClick={() => setDrawerOpen(false)}>
          <BrandLogo size={36} />
        </Link>

        <nav className="sidebar__nav">
          <span className="sidebar__section-label">Menu</span>
          {NAV_ITEMS.map(({ key, label, to, hasBadge, Icon }) => (
            <NavLink
              key={key}
              to={to}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `nav-link ${isActive || activeKey === key ? "is-active" : ""}`
              }
            >
              <Icon size={19} strokeWidth={2} aria-hidden="true" />
              <span>{label}</span>
              {hasBadge && unreadCount > 0 ? (
                <span className="nav-link__badge">{badgeText}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar__user">
            <span className={`avatar ${tone}`}>{initials}</span>
            <div className="sidebar__user-meta">
              <div className="sidebar__user-name">{user?.name || "User"}</div>
              <div className="sidebar__user-email">{user?.email || ""}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm btn--block"
            onClick={() => setLogoutOpen(true)}
          >
            Log Out
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="btn-icon topbar__menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              <Menu size={21} strokeWidth={2} aria-hidden="true" />
            </button>
            <h1 className="topbar__title">{title}</h1>
          </div>

          <div className="topbar__right">
            <Link
              to="/notifications"
              className="btn-icon notif-bell"
              aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            >
              <Bell size={20} strokeWidth={2} aria-hidden="true" />
              {unreadCount > 0 ? <span className="notif-bell__badge">{badgeText}</span> : null}
            </Link>

            <Link to="/profile" className="topbar__profile-link">
              <span className={`avatar avatar--sm ${tone}`}>{initials}</span>
              <span className="topbar__profile-name">{user?.name || "User"}</span>
            </Link>
          </div>
        </header>

        <main className="page-content">{children}</main>

        <footer className="app-footer">
          <span>© {new Date().getFullYear()} SettleUp · Smart Expense Splitting</span>
          <span>All amounts in INR (₹) · Live PostgreSQL Backend</span>
        </footer>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="Log out of SettleUp?"
        message="You will need to sign in again to view your groups and balances."
        confirmText="Log Out"
        tone="danger"
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false);
          logout();
        }}
      />
    </div>
  );
}
