import { CONFIG } from "./config.js";
import { apiRequest } from "./api.js";
import {
  applyFormErrors,
  clearFormErrors,
  escapeHtml,
  getAuthToken,
  getQueryParam,
  getStoredUser,
  setAuthSession,
  setButtonLoading,
  showToast,
} from "./utils.js";

function showAuthBanner(message, type = "error") {
  const banner = document.getElementById("auth-banner");
  if (!banner) return;
  banner.hidden = false;
  banner.innerHTML = `
    <div class="banner banner--${type}" role="${type === "error" ? "alert" : "status"}">
      <div class="banner__content">${escapeHtml(message)}</div>
    </div>
  `;
}

function hideAuthBanner() {
  const banner = document.getElementById("auth-banner");
  if (banner) {
    banner.hidden = true;
    banner.innerHTML = "";
  }
}

// Redirect authenticated users away from login/register pages
if (getAuthToken() && getStoredUser()) {
  window.location.replace("dashboard.html");
}

// ---------------- LOGIN PAGE ----------------
const loginForm = document.getElementById("login-form");
if (loginForm) {
  const reason = getQueryParam("reason");
  const registered = getQueryParam("registered");

  if (reason === "session_expired") {
    showAuthBanner("Your session expired. Please log in again.", "warning");
  } else if (registered === "1") {
    showAuthBanner("Account created successfully! Sign in with your email and password.", "success");
  }

  // Reveal demo autofill card when running against mock adapter
  if (CONFIG.USE_MOCK_API) {
    const demoBox = document.getElementById("demo-credentials-box");
    if (demoBox) demoBox.hidden = false;
    document.getElementById("fill-demo-btn")?.addEventListener("click", () => {
      document.getElementById("login-email").value = "aarav@settleup.in";
      document.getElementById("login-password").value = "password123";
      clearFormErrors(loginForm);
      hideAuthBanner();
    });
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors(loginForm);
    hideAuthBanner();

    const email = loginForm.email.value.trim();
    const password = loginForm.password.value;
    const localErrors = {};
    if (!email) localErrors.email = "Email is required";
    if (!password) localErrors.password = "Password is required";
    if (Object.keys(localErrors).length > 0) {
      applyFormErrors(loginForm, localErrors);
      return;
    }

    const submitBtn = document.getElementById("login-submit-btn");
    setButtonLoading(submitBtn, true, "Signing in…");

    try {
      const res = await apiRequest("/auth/login", "POST", { email, password });
      const { accessToken, user } = res.data || {};
      if (!accessToken || !user) {
        throw new Error("Login response did not include an access token.");
      }
      setAuthSession(accessToken, user);
      showToast(`Welcome back, ${user.name}!`, "success", 2000);

      const nextParam = getQueryParam("next");
      if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
        window.location.href = nextParam;
      } else {
        window.location.href = "dashboard.html";
      }
    } catch (err) {
      if (err.details) applyFormErrors(loginForm, err.details);
      showAuthBanner(err.message || "Unable to sign in. Please check your credentials.", "error");
      setButtonLoading(submitBtn, false);
    }
  });
}

// ---------------- REGISTER PAGE ----------------
const registerForm = document.getElementById("register-form");
if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors(registerForm);
    hideAuthBanner();

    const name = registerForm.name.value.trim();
    const email = registerForm.email.value.trim();
    const password = registerForm.password.value;
    const confirmPassword = registerForm.confirmPassword.value;

    const localErrors = {};
    if (!name) localErrors.name = "Name is required";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      localErrors.email = "Enter a valid email address";
    }
    if (password.length < 8) {
      localErrors.password = "Password must be at least 8 characters";
    }
    if (confirmPassword !== password) {
      localErrors.confirmPassword = "Passwords do not match";
    }
    if (Object.keys(localErrors).length > 0) {
      applyFormErrors(registerForm, localErrors);
      return;
    }

    const submitBtn = document.getElementById("register-submit-btn");
    setButtonLoading(submitBtn, true, "Creating account…");

    try {
      // IMPORTANT: Omit `confirmPassword` from POST /api/v1/auth/register payload
      await apiRequest("/auth/register", "POST", { name, email, password });
      window.location.href = "login.html?registered=1";
    } catch (err) {
      if (err.details) applyFormErrors(registerForm, err.details);
      showAuthBanner(err.message || "Could not create account.", "error");
      setButtonLoading(submitBtn, false);
    }
  });
}
