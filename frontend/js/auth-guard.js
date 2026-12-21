/**
 * Auth Guard — runs synchronously before protected pages render.
 * Checks sessionStorage for a valid JWT token and redirects unauthenticated
 * visitors to `pages/login.html` immediately so protected UI never flashes.
 */
(function guardProtectedPage() {
  const TOKEN_KEY = "settleup_token";
  const USER_KEY = "settleup_user";

  const token = sessionStorage.getItem(TOKEN_KEY);
  const rawUser = sessionStorage.getItem(USER_KEY);

  let hasValidUser = false;
  if (rawUser) {
    try {
      const parsed = JSON.parse(rawUser);
      hasValidUser = Boolean(parsed && (parsed.userId || parsed.id) && parsed.email);
    } catch {
      hasValidUser = false;
    }
  }

  if (!token || !hasValidUser) {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    const inPages = window.location.pathname.includes("/pages/");
    const target = inPages ? "login.html" : "pages/login.html";
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.replace(`${target}?next=${next}`);
    return;
  }

  document.documentElement.classList.add("auth-verified");
})();
