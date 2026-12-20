import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  apiRequest,
  clearAuthSession,
  getAuthToken,
  getStoredUser,
  setAuthSession,
  setUnauthorizedHandler,
} from "../api/client.js";
import { APP_CONFIG } from "../utils/constants.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => getAuthToken());
  const [user, setUser] = useState(() => getStoredUser());
  const [unreadCount, setUnreadCount] = useState(0);

  const logout = useCallback(
    (reason = null) => {
      clearAuthSession();
      setToken(null);
      setUser(null);
      setUnreadCount(0);
      navigate(reason ? `/login?reason=${encodeURIComponent(reason)}` : "/login", {
        replace: true,
      });
    },
    [navigate]
  );

  useEffect(() => {
    setUnauthorizedHandler(() => logout("session_expired"));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const refreshUnreadCount = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await apiRequest("/notifications", "GET");
      const list = Array.isArray(res.data) ? res.data : [];
      setUnreadCount(list.filter((n) => !n.read).length);
    } catch {
      // Silent failure on background notification polling
    }
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    refreshUnreadCount();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshUnreadCount();
      }
    }, APP_CONFIG.NOTIFICATION_POLL_MS);
    return () => clearInterval(timer);
  }, [token, refreshUnreadCount]);

  const saveSession = useCallback((nextToken, nextUser) => {
    setAuthSession(nextToken, nextUser);
    if (nextToken) setToken(nextToken);
    if (nextUser) setUser(nextUser);
  }, []);

  const updateUser = useCallback((nextUser) => {
    setAuthSession(getAuthToken(), nextUser);
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user && user.userId && user.email),
        unreadCount,
        setUnreadCount,
        refreshUnreadCount,
        saveSession,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
