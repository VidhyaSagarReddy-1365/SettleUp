import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";

export function RegisterPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorBanner, setErrorBanner] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setErrorBanner("");

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const errs = {};
    if (!trimmedName) errs.name = "Name is required";
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errs.email = "Enter a valid email address";
    }
    if (password.length < 8) {
      errs.password = "Password must be at least 8 characters";
    }
    if (confirmPassword !== password) {
      errs.confirmPassword = "Passwords do not match";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/auth/register", "POST", {
        name: trimmedName,
        email: trimmedEmail,
        password,
      });
      navigate("/login?registered=1");
    } catch (err) {
      if (err.details) setFieldErrors(err.details);
      setErrorBanner(err.message || "Could not create account.");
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
          <h2 className="auth-showcase__headline">Start splitting smarter in under a minute.</h2>
          <p className="auth-showcase__copy">
            Create your account to organize trips, shared homes, and everyday expenses with your friends.
          </p>
          <ul className="auth-showcase__points">
            <li>
              <span className="auth-showcase__check">✓</span> Free group creation &amp; email invitations
            </li>
            <li>
              <span className="auth-showcase__check">✓</span> Accurate ₹ rounding across every split
            </li>
            <li>
              <span className="auth-showcase__check">✓</span> Real-time notification updates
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

          <h1 className="auth-card__title">Create your account</h1>
          <p className="auth-card__subtitle">Track shared expenses and settle up stress-free.</p>

          {errorBanner ? (
            <div className="banner banner--error" role="alert" style={{ marginBottom: "var(--space-4)" }}>
              <div className="banner__content">{errorBanner}</div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="reg-name">
                  Full name <span className="required">*</span>
                </label>
                <input
                  id="reg-name"
                  type="text"
                  className={`form-control ${fieldErrors.name ? "is-invalid" : ""}`}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                {fieldErrors.name ? <p className="field-error">{fieldErrors.name}</p> : null}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-email">
                  Email address <span className="required">*</span>
                </label>
                <input
                  id="reg-email"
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
                <label className="form-label" htmlFor="reg-password">
                  Password <span className="required">*</span>
                </label>
                <input
                  id="reg-password"
                  type="password"
                  className={`form-control ${fieldErrors.password ? "is-invalid" : ""}`}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <span className="form-hint">Use 8 to 72 characters.</span>
                {fieldErrors.password ? <p className="field-error">{fieldErrors.password}</p> : null}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-confirm">
                  Confirm password <span className="required">*</span>
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  className={`form-control ${fieldErrors.confirmPassword ? "is-invalid" : ""}`}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                {fieldErrors.confirmPassword ? (
                  <p className="field-error">{fieldErrors.confirmPassword}</p>
                ) : null}
              </div>
            </div>

            <div style={{ marginTop: "var(--space-6)" }}>
              <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={submitting}>
                {submitting ? <span className="btn-spinner" aria-hidden="true" /> : null}
                {submitting ? "Creating account…" : "Create Account"}
              </button>
            </div>
          </form>

          <p className="auth-card__footer">
            Already have an account?{" "}
            <Link to="/login" className="font-semibold">
              Log in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
