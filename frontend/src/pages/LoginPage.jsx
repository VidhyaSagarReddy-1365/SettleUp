import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, saveSession } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [banner, setBanner] = useState(() => {
    if (searchParams.get("reason") === "session_expired") {
      return { type: "warning", message: "Your session expired. Please log in again." };
    }
    if (searchParams.get("registered") === "1") {
      return {
        type: "success",
        message: "Account created successfully! Sign in with your email and password.",
      };
    }
    return null;
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setBanner(null);

    const trimmedEmail = email.trim();
    const errs = {};
    if (!trimmedEmail) errs.email = "Email is required";
    if (!password) errs.password = "Password is required";
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest("/auth/login", "POST", { email: trimmedEmail, password });
      const { accessToken, user } = res.data || {};
      if (!accessToken || !user) {
        throw new Error("Login response did not include an access token.");
      }
      saveSession(accessToken, user);
      showToast(`Welcome back, ${user.name}!`, "success", 2000);

      const nextParam = searchParams.get("next");
      if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
        navigate(nextParam, { replace: true });
      } else {
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      if (err.details) setFieldErrors(err.details);
      setBanner({
        type: "error",
        message: err.message || "Unable to sign in. Please check your credentials.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <aside className="auth-showcase" aria-hidden="true">
        <Link to="/" className="auth-showcase__brand">
          <span className="brand-mark">₹</span>
          <span>SettleUp</span>
        </Link>
        <div>
          <h2 className="auth-showcase__headline">Every rupee accounted for. Zero group drama.</h2>
          <p className="auth-showcase__copy">
            Keep trips, roommates, and weekend hangouts crystal clear with instant balances and confirmed settlements.
          </p>
          <ul className="auth-showcase__points">
            <li>
              <span className="auth-showcase__check">✓</span> Equal, exact &amp; percentage splits in INR
            </li>
            <li>
              <span className="auth-showcase__check">✓</span> Simplified minimum-transfer suggestions
            </li>
            <li>
              <span className="auth-showcase__check">✓</span> Receiver confirmation before balances update
            </li>
          </ul>
        </div>
        <p className="text-xs" style={{ color: "rgba(255,255,255,.72)" }}>
          © {new Date().getFullYear()} SettleUp
        </p>
      </aside>

      <main className="auth-form-panel">
        <div className="card auth-card">
          <Link
            to="/"
            className="sidebar__brand"
            style={{ border: "none", padding: 0, height: "auto", marginBottom: "var(--space-5)" }}
          >
            <span className="brand-mark" aria-hidden="true">
              ₹
            </span>
            <span className="brand-name">
              Settle<span>Up</span>
            </span>
          </Link>

          <h1 className="auth-card__title">Welcome back</h1>
          <p className="auth-card__subtitle">Sign in to manage your groups, expenses, and settlements.</p>

          {banner ? (
            <div
              className={`banner banner--${banner.type}`}
              role={banner.type === "error" ? "alert" : "status"}
              style={{ marginBottom: "var(--space-4)" }}
            >
              <div className="banner__content">{banner.message}</div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="login-email">
                  Email address <span className="required">*</span>
                </label>
                <input
                  id="login-email"
                  type="email"
                  className={`form-control ${fieldErrors.email ? "is-invalid" : ""}`}
                  placeholder="you@example.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                {fieldErrors.email ? <p className="field-error">{fieldErrors.email}</p> : null}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="login-password">
                  Password <span className="required">*</span>
                </label>
                <input
                  id="login-password"
                  type="password"
                  className={`form-control ${fieldErrors.password ? "is-invalid" : ""}`}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                {fieldErrors.password ? <p className="field-error">{fieldErrors.password}</p> : null}
              </div>
            </div>

            <div style={{ marginTop: "var(--space-6)" }}>
              <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={submitting}>
                {submitting ? <span className="btn-spinner" aria-hidden="true" /> : null}
                {submitting ? "Signing in…" : "Log In"}
              </button>
            </div>
          </form>

          <p className="auth-card__footer">
            Don't have an account?{" "}
            <Link to="/register" className="font-semibold">
              Create one
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
