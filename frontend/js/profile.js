import { apiRequest } from "./api.js";
import { CONFIG } from "./config.js";
import { resetMockDatabase } from "../mock/mock-api.js";
import { confirmDialog, initAppShell, renderErrorBanner, renderLoading, syncShellUser } from "./ui.js";
import {
  applyFormErrors,
  clearAuthSession,
  clearFormErrors,
  escapeHtml,
  getAuthToken,
  getAvatarTone,
  getInitials,
  getUserId,
  setAuthSession,
  setButtonLoading,
  showToast,
} from "./utils.js";

initAppShell({ activePage: "profile", title: "Profile" });

const root = document.getElementById("profile-root");

async function loadProfile() {
  root.innerHTML = renderLoading("Loading your profile…");
  try {
    const res = await apiRequest("/users/me", "GET");
    const user = res.data;
    setAuthSession(getAuthToken(), user);
    syncShellUser(user);
    renderProfile(user);
  } catch (err) {
    root.innerHTML = renderErrorBanner(err.message || "Failed to load profile.", "prof-retry-btn");
    document.getElementById("prof-retry-btn")?.addEventListener("click", loadProfile);
  }
}

function renderProfile(user) {
  const initials = getInitials(user.name);
  const tone = getAvatarTone(getUserId(user) || user.name);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-header__title">Account Settings</h2>
        <p class="page-header__subtitle">Update your display name, password, and session preferences.</p>
      </div>
      <div class="page-header__actions">
        <button type="button" class="btn btn--danger-outline" id="profile-logout-btn">Log Out</button>
      </div>
    </div>

    <div class="card profile-hero">
      <span class="avatar avatar--xl ${tone}" id="profile-hero-avatar">${escapeHtml(initials)}</span>
      <div>
        <h3 style="font-size:var(--text-xl);" id="profile-hero-name">${escapeHtml(user.name)}</h3>
        <p class="text-secondary">${escapeHtml(user.email)}</p>
        <p class="text-xs text-muted" style="margin-top:4px;">User ID: #${escapeHtml(user.userId ?? user.id)}</p>
      </div>
    </div>

    <div class="profile-grid">
      <section class="card">
        <div class="card__header">
          <div>
            <h3 class="card__title">Personal Details</h3>
            <p class="card__subtitle">Visible to members across your SettleUp groups</p>
          </div>
        </div>
        <form id="profile-update-form" class="card__body" novalidate>
          <div id="profile-update-banner" hidden style="margin-bottom:var(--space-4);"></div>
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label" for="prof-name">Display name <span class="required">*</span></label>
              <input type="text" id="prof-name" name="name" class="form-control" maxlength="100" value="${escapeHtml(user.name)}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-email">Email address</label>
              <input type="email" id="prof-email" class="form-control" value="${escapeHtml(user.email)}" disabled />
              <span class="form-hint">Email address cannot be changed.</span>
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn--primary" id="prof-save-btn">Save Profile</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="card__header">
          <div>
            <h3 class="card__title">Change Password</h3>
            <p class="card__subtitle">Use at least 8 characters for strong protection</p>
          </div>
        </div>
        <form id="password-change-form" class="card__body" novalidate>
          <div id="pw-change-banner" hidden style="margin-bottom:var(--space-4);"></div>
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label" for="pw-current">Current password <span class="required">*</span></label>
              <input type="password" id="pw-current" name="currentPassword" class="form-control" autocomplete="current-password" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="pw-new">New password <span class="required">*</span></label>
              <input type="password" id="pw-new" name="newPassword" class="form-control" minlength="8" maxlength="72" autocomplete="new-password" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="pw-confirm">Confirm new password <span class="required">*</span></label>
              <input type="password" id="pw-confirm" name="confirmNewPassword" class="form-control" autocomplete="new-password" required />
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn--primary" id="pw-save-btn">Update Password</button>
          </div>
        </form>
      </section>
    </div>

    ${
      CONFIG.USE_MOCK_API
        ? `
      <section class="card" style="margin-top:var(--space-6);border-color:#FDE68A;">
        <div class="card__body card__body--compact" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-4);">
          <div>
            <h4 class="font-semibold text-sm">Mock Mode Controls</h4>
            <p class="text-xs text-muted">Reset all demo groups, expenses, invitations, settlements, and notifications back to the initial JSON fixtures.</p>
          </div>
          <button type="button" class="btn btn--secondary btn--sm" id="reset-mock-btn">Reset Demo Data</button>
        </div>
      </section>
    `
        : ""
    }
  `;

  // Profile update
  const profForm = document.getElementById("profile-update-form");
  const profBanner = document.getElementById("profile-update-banner");
  profForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors(profForm);
    profBanner.hidden = true;

    const name = profForm.name.value.trim();
    if (!name) {
      applyFormErrors(profForm, { name: "Name is required" });
      return;
    }

    const btn = document.getElementById("prof-save-btn");
    setButtonLoading(btn, true, "Saving…");
    try {
      const res = await apiRequest("/users/me", "PUT", { name });
      const updated = res.data;
      setAuthSession(getAuthToken(), updated);
      syncShellUser(updated);
      document.getElementById("profile-hero-name").textContent = updated.name;
      document.getElementById("profile-hero-avatar").textContent = getInitials(updated.name);
      showToast("Profile updated successfully!", "success");
    } catch (err) {
      if (err.details) applyFormErrors(profForm, err.details);
      profBanner.hidden = false;
      profBanner.innerHTML = `<div class="banner banner--error">${escapeHtml(err.message)}</div>`;
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Password change
  const pwForm = document.getElementById("password-change-form");
  const pwBanner = document.getElementById("pw-change-banner");
  pwForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors(pwForm);
    pwBanner.hidden = true;

    const currentPassword = pwForm.currentPassword.value;
    const newPassword = pwForm.newPassword.value;
    const confirmNewPassword = pwForm.confirmNewPassword.value;
    const localErrors = {};
    if (!currentPassword) localErrors.currentPassword = "Current password is required";
    if (newPassword.length < 8) localErrors.newPassword = "New password must be at least 8 characters";
    if (confirmNewPassword !== newPassword) localErrors.confirmNewPassword = "Passwords do not match";
    if (Object.keys(localErrors).length > 0) {
      applyFormErrors(pwForm, localErrors);
      return;
    }

    const btn = document.getElementById("pw-save-btn");
    setButtonLoading(btn, true, "Updating…");
    try {
      await apiRequest("/users/me/password", "PUT", { currentPassword, newPassword });
      pwForm.reset();
      showToast("Password updated successfully!", "success");
      pwBanner.hidden = false;
      pwBanner.innerHTML = `<div class="banner banner--success">Password changed. Use your new password next time you log in.</div>`;
    } catch (err) {
      if (err.details) applyFormErrors(pwForm, err.details);
      pwBanner.hidden = false;
      pwBanner.innerHTML = `<div class="banner banner--error">${escapeHtml(err.message)}</div>`;
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Logout
  document.getElementById("profile-logout-btn").addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Log out of SettleUp?",
      message: "Your current session token will be cleared from this browser tab.",
      confirmText: "Log Out",
      tone: "danger",
    });
    if (ok) {
      clearAuthSession();
      window.location.href = "login.html";
    }
  });

  // Mock reset
  document.getElementById("reset-mock-btn")?.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Reset mock demo data?",
      message: "This restores the initial JSON fixtures and keeps your current session signed in as Aarav.",
      confirmText: "Reset Data",
      tone: "danger",
    });
    if (!ok) return;
    resetMockDatabase();
    showToast("Demo data restored to initial fixtures.", "success");
    setTimeout(() => window.location.reload(), 500);
  });
}

loadProfile();
