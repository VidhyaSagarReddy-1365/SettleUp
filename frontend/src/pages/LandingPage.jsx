import { Link } from "react-router-dom";
import {
  ArrowLeftRight,
  Bell,
  Calculator,
  Check,
  CheckCircle2,
  Mail,
  PieChart,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      <header className="landing-nav">
        <div className="landing-nav__inner">
          <Link to="/" className="sidebar__brand" style={{ border: "none", padding: 0, height: "auto" }}>
            <BrandLogo size={36} />
          </Link>

          <nav className="landing-nav__links" aria-label="Landing navigation">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
          </nav>

          <div className="landing-nav__actions">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn--primary">
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn--ghost">
                  Log In
                </Link>
                <Link to="/register" className="btn btn--primary">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero__inner">
            <div>
              <span className="hero__eyebrow">
                <Sparkles size={14} strokeWidth={2.2} aria-hidden="true" />
                Built for trips, flatmates &amp; friends
              </span>
              <h1 className="hero__title">
                Split shared bills without the <span>awkward math</span>.
              </h1>
              <p className="hero__subtitle">
                Track group expenses in INR, split equally or by exact amounts and percentages,
                and settle up in the fewest possible payments — with receiver confirmation.
              </p>
              <div className="hero__cta">
                {isAuthenticated ? (
                  <Link to="/dashboard" className="btn btn--primary btn--lg">
                    Open Dashboard
                  </Link>
                ) : (
                  <>
                    <Link to="/register" className="btn btn--primary btn--lg">
                      Create Free Account
                    </Link>
                    <Link to="/login" className="btn btn--secondary btn--lg">
                      Sign In
                    </Link>
                  </>
                )}
              </div>
              <div className="hero__trust">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <Check size={14} strokeWidth={2.5} color="var(--color-primary)" aria-hidden="true" />
                  Equal, Exact &amp; Percentage Splits
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <Check size={14} strokeWidth={2.5} color="var(--color-primary)" aria-hidden="true" />
                  Smart Payment Suggestions
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <Check size={14} strokeWidth={2.5} color="var(--color-primary)" aria-hidden="true" />
                  Two-Step Payment Confirmation
                </span>
              </div>
            </div>

            <div className="hero-preview" aria-label="SettleUp workflow highlights">
              <div className="hero-preview__top">
                <div>
                  <p className="text-xs font-semibold text-muted" style={{ textTransform: "uppercase", letterSpacing: ".05em" }}>
                    Why SettleUp
                  </p>
                  <h2 style={{ fontSize: "1.15rem", marginTop: "2px" }}>Clear Group Spending &amp; Payments</h2>
                </div>
                <span className="badge badge--success">Live Synced</span>
              </div>

              <div className="hero-preview__rows">
                <div className="hero-preview__row">
                  <div style={{ display: "flex", alignItems: "center", gap: ".75rem" }}>
                    <span
                      className="item-row__icon"
                      style={{ background: "#E0F2FE", color: "#0284C7", width: "36px", height: "36px" }}
                    >
                      <Calculator size={18} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-semibold text-sm">Accurate Rupee &amp; Paisa Splits</p>
                      <p className="text-xs text-muted">Split bills equally, by exact amounts, or by percentages</p>
                    </div>
                  </div>
                </div>
                <div className="hero-preview__row">
                  <div style={{ display: "flex", alignItems: "center", gap: ".75rem" }}>
                    <span
                      className="item-row__icon"
                      style={{ background: "#EDE9FE", color: "#7C3AED", width: "36px", height: "36px" }}
                    >
                      <ArrowLeftRight size={18} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-semibold text-sm">Fewer Payments Needed</p>
                      <p className="text-xs text-muted">Smart payment suggestions to clear balances quickly</p>
                    </div>
                  </div>
                </div>
                <div className="hero-preview__row" style={{ background: "var(--color-primary-tint)", borderColor: "#BBF7D0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: ".75rem" }}>
                    <span
                      className="item-row__icon"
                      style={{ background: "#DCFCE7", color: "#15803D", width: "36px", height: "36px" }}
                    >
                      <ShieldCheck size={18} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-semibold text-sm">Verified Payment Approvals</p>
                      <p className="text-xs text-muted">Balances update only after receiver confirmation</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-section" id="features">
          <div className="section-heading">
            <h2>Everything you need to keep group money fair</h2>
            <p>From group trips to shared apartment bills, SettleUp keeps every rupee clear.</p>
          </div>
          <div className="feature-grid">
            <article className="card feature-card">
              <div className="feature-card__icon" aria-hidden="true">
                <Calculator size={22} strokeWidth={2} />
              </div>
              <h3>Flexible Expense Splits</h3>
              <p>Split bills equally, assign exact rupee amounts, or divide by percentages with instant checks before saving.</p>
            </article>
            <article className="card feature-card">
              <div className="feature-card__icon" aria-hidden="true">
                <Zap size={22} strokeWidth={2} />
              </div>
              <h3>Smart Payment Plan</h3>
              <p>See simple payment suggestions so everyone settles up with fewer transfers and zero guesswork.</p>
            </article>
            <article className="card feature-card">
              <div className="feature-card__icon" aria-hidden="true">
                <CheckCircle2 size={22} strokeWidth={2} />
              </div>
              <h3>Two-Step Confirmations</h3>
              <p>Senders record UPI, Cash, Card, or Bank payments; balances update only once the receiver taps Confirm.</p>
            </article>
            <article className="card feature-card">
              <div className="feature-card__icon" aria-hidden="true">
                <Mail size={22} strokeWidth={2} />
              </div>
              <h3>Email Group Invitations</h3>
              <p>Invite registered users by email, track pending vs. accepted members, and accept or decline in one click.</p>
            </article>
            <article className="card feature-card">
              <div className="feature-card__icon" aria-hidden="true">
                <PieChart size={22} strokeWidth={2} />
              </div>
              <h3>Category Insights</h3>
              <p>Spot where your money goes across categories with a live dashboard breakdown chart.</p>
            </article>
            <article className="card feature-card">
              <div className="feature-card__icon" aria-hidden="true">
                <Bell size={22} strokeWidth={2} />
              </div>
              <h3>Live Activity &amp; Alerts</h3>
              <p>Stay informed with automatic notification polling and a filterable history of all expenses and settlements.</p>
            </article>
          </div>
        </section>

        <section className="steps-band" id="how-it-works">
          <div className="landing-section">
            <div className="section-heading">
              <h2>How SettleUp works in 3 simple steps</h2>
              <p>No spreadsheets. No endless reminders.</p>
            </div>
            <div className="steps-grid">
              <div>
                <div className="step-card__num">1</div>
                <h3>Create a group &amp; invite friends</h3>
                <p className="text-secondary" style={{ marginTop: ".4rem" }}>
                  Pick Trip, Home, Friends, or Other and send invitations directly by email.
                </p>
              </div>
              <div>
                <div className="step-card__num">2</div>
                <h3>Log expenses as they happen</h3>
                <p className="text-secondary" style={{ marginTop: ".4rem" }}>
                  Choose who paid, select participants, and pick Equal, Exact, or Percentage splits.
                </p>
              </div>
              <div>
                <div className="step-card__num">3</div>
                <h3>Record &amp; confirm settlements</h3>
                <p className="text-secondary" style={{ marginTop: ".4rem" }}>
                  Follow simplified payment suggestions and confirm partial or full transfers anytime.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-section" style={{ paddingTop: "var(--space-12)", paddingBottom: "var(--space-12)" }}>
          <div className="landing-cta-box">
            <h2>Ready to settle your next group effortlessly?</h2>
            <p>Create your account to organize shared trips, flatmate bills, and group settlements.</p>
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <Link to="/register" className="btn btn--secondary btn--lg">
                Get Started Free
              </Link>
              <Link
                to="/login"
                className="btn btn--lg"
                style={{ background: "rgba(255,255,255,.16)", color: "#fff", borderColor: "rgba(255,255,255,.35)" }}
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="app-footer" style={{ maxWidth: "none" }}>
        <span>© {new Date().getFullYear()} SettleUp · Built for seamless shared expenses</span>
        <span>Currency: INR (₹) · Secure JWT Authentication</span>
      </footer>
    </>
  );
}
