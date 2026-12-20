import { APP_CONFIG } from "../utils/constants.js";

/**
 * Error raised when a backend API call fails or returns `success: false`.
 */
export class ApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message || "Something went wrong");
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function getAuthToken() {
  return sessionStorage.getItem(APP_CONFIG.STORAGE_KEYS.TOKEN);
}

export function getStoredUser() {
  try {
    const raw = sessionStorage.getItem(APP_CONFIG.STORAGE_KEYS.USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token, user) {
  if (token) sessionStorage.setItem(APP_CONFIG.STORAGE_KEYS.TOKEN, token);
  if (user) sessionStorage.setItem(APP_CONFIG.STORAGE_KEYS.USER, JSON.stringify(user));
}

export function clearAuthSession() {
  sessionStorage.removeItem(APP_CONFIG.STORAGE_KEYS.TOKEN);
  sessionStorage.removeItem(APP_CONFIG.STORAGE_KEYS.USER);
}

function extractErrorDetails(result) {
  if (!result || typeof result !== "object") return null;
  if (result.errors && typeof result.errors === "object" && !Array.isArray(result.errors)) {
    return result.errors;
  }
  if (
    result.success === false &&
    result.data &&
    typeof result.data === "object" &&
    !Array.isArray(result.data)
  ) {
    return result.data;
  }
  return null;
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

/**
 * Sends a JSON HTTP request to the live Spring Boot backend (`/api/v1/...`).
 * Automatically injects `Authorization: Bearer <token>` and handles 401 session expiration.
 */
export async function apiRequest(endpoint, method = "GET", body = null) {
  const normalizedMethod = String(method || "GET").toUpperCase();
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const isAuthRoute = normalizedEndpoint.startsWith("/auth/");

  const headers = { Accept: "application/json" };
  if (body !== null && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${APP_CONFIG.API_BASE_URL}${normalizedEndpoint}`, {
      method: normalizedMethod,
      headers,
      body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Unable to reach the SettleUp server. Ensure the backend is running on http://localhost:8080.",
      0,
      null
    );
  }

  const rawText = await response.text();
  let result;
  try {
    result = rawText ? JSON.parse(rawText) : { success: response.ok, message: "", data: null };
  } catch {
    result = {
      success: response.ok,
      message: response.ok ? "Request completed" : "Unexpected server response",
      data: null,
    };
  }

  if (response.status === 401 && !isAuthRoute) {
    clearAuthSession();
    if (unauthorizedHandler) unauthorizedHandler();
    throw new ApiError("Your session has expired. Please sign in again.", 401, null);
  }

  if (response.status >= 400 || !result || result.success === false) {
    const message = result?.message || `Request failed (${response.status})`;
    throw new ApiError(message, response.status, extractErrorDetails(result));
  }

  return result;
}
