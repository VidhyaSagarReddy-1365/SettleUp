import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { getAvatarTone, getInitials } from "../utils/formatters.js";
import { ConfirmDialog } from "./ConfirmDialog.jsx";

const NAV_ITEMS = [
  {
    key: "dashboard",
    label: "Dashboard",
    to: "/dashboard",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
  },
  {
    key: "groups",
    label: "Groups",
    to: "/groups",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    key: "settlements",
    label: "Settlements",
    to: "/settlements",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 3v20" />
        <path d="m21 7-4-4-4 4" />
        <path d="M7 21V1" />
        <path d="m3 17 4 4 4-4" />
      </svg>
    ),
  },
  {
    key: "history",
    label: "History",
    to: "/history",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l4 2" />
      </svg>
    ),
  },
  {
    key: "notifications",
    label: "Notifications",
    to: "/notifications",
    hasBadge: true,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
    ),
  },
  {
    key: "profile",
    label: "Profile",
    to: "/profile",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M20 21a8 8 0 0 0-16 0" />
      </svg>
    ),
  },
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
          <span className="brand-mark" aria-hidden="true">
            ₹
          </span>
          <span className="brand-name">
            Settle<span>Up</span>
          </span>
        </Link>

        <nav className="sidebar__nav">
          <span className="sidebar__section-label">Menu</span>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.key}
              to={item.to}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `nav-link ${isActive || activeKey === item.key ? "is-active" : ""}`
              }
            >
              {item.icon}
              <span>{item.label}</span>
              {item.hasBadge && unreadCount > 0 ? (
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
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <h1 className="topbar__title">{title}</h1>
          </div>

          <div className="topbar__right">
            <Link
              to="/notifications"
              className="btn-icon notif-bell"
              aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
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
