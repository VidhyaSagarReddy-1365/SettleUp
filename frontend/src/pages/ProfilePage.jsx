import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../api/client.js";
import { AppShell } from "../components/AppShell.jsx";
import { ConfirmDialog } from "../components/ConfirmDialog.jsx";
import { ErrorBanner, LoadingState } from "../components/Feedback.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { getAvatarTone, getInitials } from "../utils/formatters.js";

export function ProfilePage() {
  const { updateUser, logout } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState("");
  const [profErrors, setProfErrors] = useState({});
  const [profBanner, setProfBanner] = useState("");
  const [savingProf, setSavingProf] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [pwErrors, setPwErrors] = useState({});
  const [pwBanner, setPwBanner] = useState(null);
  const [savingPw, setSavingPw] = useState(false);

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest("/users/me", "GET");
      setProfile(res.data);
      setName(res.data?.name || "");
      updateUser(res.data);
    } catch (err) {
      setError(err.message || "Failed to load profile.");
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfErrors({});
    setProfBanner("");

    const trimmed = name.trim();
    if (!trimmed) {
      setProfErrors({ name: "Name is required" });
      return;
    }

    setSavingProf(true);
    try {
      const res = await apiRequest("/users/me", "PUT", { name: trimmed });
      setProfile(res.data);
      updateUser(res.data);
      showToast("Profile updated successfully!", "success");
    } catch (err) {
      if (err.details) setProfErrors(err.details);
      setProfBanner(err.message || "Failed to update profile.");
    } finally {
      setSavingProf(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    setPwErrors({});
    setPwBanner(null);

    const errs = {};
    if (!currentPassword) errs.currentPassword = "Current password is required";
    if (newPassword.length < 8) errs.newPassword = "New password must be at least 8 characters";
    if (confirmNewPassword !== newPassword) errs.confirmNewPassword = "Passwords do not match";
    if (Object.keys(errs).length > 0) {
      setPwErrors(errs);
      return;
    }

    setSavingPw(true);
    try {
      await apiRequest("/users/me/password", "PUT", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      showToast("Password updated successfully!", "success");
      setPwBanner({
        type: "success",
        message: "Password changed. Use your new password next time you log in.",
      });
    } catch (err) {
      if (err.details) setPwErrors(err.details);
      setPwBanner({ type: "error", message: err.message || "Failed to change password." });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <AppShell title="Profile" activeKey="profile">
      {loading ? (
        <LoadingState message="Loading your profile…" />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadProfile} />
      ) : profile ? (
        <>
          <div className="page-header">
            <div>
              <h2 className="page-header__title">Account Settings</h2>
              <p className="page-header__subtitle">Update your display name, password, and session preferences.</p>
            </div>
            <div className="page-header__actions">
              <button type="button" className="btn btn--danger-outline" onClick={() => setLogoutConfirmOpen(true)}>
                Log Out
              </button>
            </div>
          </div>

          <div className="card profile-hero">
            <span className={`avatar avatar--xl ${getAvatarTone(profile.userId || profile.name)}`}>
              {getInitials(profile.name)}
            </span>
            <div>
              <h3 style={{ fontSize: "var(--text-xl)" }}>{profile.name}</h3>
              <p className="text-secondary">{profile.email}</p>
              <p className="text-xs text-muted" style={{ marginTop: "4px" }}>
                User ID: #{profile.userId}
              </p>
            </div>
          </div>

          <div className="profile-grid">
            <section className="card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">Personal Details</h3>
                  <p className="card__subtitle">Visible to members across your SettleUp groups</p>
                </div>
              </div>
              <form className="card__body" onSubmit={handleProfileSave} noValidate>
                {profBanner ? (
                  <div className="banner banner--error" role="alert" style={{ marginBottom: "var(--space-4)" }}>
                    <div className="banner__content">{profBanner}</div>
                  </div>
                ) : null}
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label" htmlFor="prof-name">
                      Display name <span className="required">*</span>
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      className={`form-control ${profErrors.name ? "is-invalid" : ""}`}
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                    {profErrors.name ? <p className="field-error">{profErrors.name}</p> : null}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="prof-email">
                      Email address
                    </label>
                    <input id="prof-email" type="email" className="form-control" value={profile.email} disabled />
                    <span className="form-hint">Email address cannot be changed.</span>
                  </div>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary" disabled={savingProf}>
                    {savingProf ? <span className="btn-spinner" aria-hidden="true" /> : null}
                    {savingProf ? "Saving…" : "Save Profile"}
                  </button>
                </div>
              </form>
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">Change Password</h3>
                  <p className="card__subtitle">Use at least 8 characters for strong protection</p>
                </div>
              </div>
              <form className="card__body" onSubmit={handlePasswordSave} noValidate>
                {pwBanner ? (
                  <div
                    className={`banner banner--${pwBanner.type}`}
                    role={pwBanner.type === "error" ? "alert" : "status"}
                    style={{ marginBottom: "var(--space-4)" }}
                  >
                    <div className="banner__content">{pwBanner.message}</div>
                  </div>
                ) : null}
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label" htmlFor="pw-current">
                      Current password <span className="required">*</span>
                    </label>
                    <input
                      id="pw-current"
                      type="password"
                      className={`form-control ${pwErrors.currentPassword ? "is-invalid" : ""}`}
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                    />
                    {pwErrors.currentPassword ? <p className="field-error">{pwErrors.currentPassword}</p> : null}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="pw-new">
                      New password <span className="required">*</span>
                    </label>
                    <input
                      id="pw-new"
                      type="password"
                      className={`form-control ${pwErrors.newPassword ? "is-invalid" : ""}`}
                      minLength={8}
                      maxLength={72}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                    {pwErrors.newPassword ? <p className="field-error">{pwErrors.newPassword}</p> : null}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="pw-confirm">
                      Confirm new password <span className="required">*</span>
                    </label>
                    <input
                      id="pw-confirm"
                      type="password"
                      className={`form-control ${pwErrors.confirmNewPassword ? "is-invalid" : ""}`}
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      required
                    />
                    {pwErrors.confirmNewPassword ? (
                      <p className="field-error">{pwErrors.confirmNewPassword}</p>
                    ) : null}
                  </div>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary" disabled={savingPw}>
                    {savingPw ? <span className="btn-spinner" aria-hidden="true" /> : null}
                    {savingPw ? "Updating…" : "Update Password"}
                  </button>
                </div>
              </form>
            </section>
          </div>

          <ConfirmDialog
            open={logoutConfirmOpen}
            title="Log out of SettleUp?"
            message="Your current session token will be cleared from this browser tab."
            confirmText="Log Out"
            tone="danger"
            onCancel={() => setLogoutConfirmOpen(false)}
            onConfirm={() => {
              setLogoutConfirmOpen(false);
              logout();
            }}
          />
        </>
      ) : null}
    </AppShell>
  );
}
