import { CONFIG } from "./config.js";
import { clearAuthSession, getAuthToken, resolvePageUrl } from "./utils.js";
import { mockRequest } from "../mock/mock-api.js";

/**
 * Custom API error carrying HTTP status and field-level validation `details`.
 */
export class ApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message || "Something went wrong");
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

/**
 * Extract field-level validation details from either `result.errors` (contract)
 * or a plain map placed in `result.data` (Spring Boot GlobalExceptionHandler).
 */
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

/**
 * Centralized API request wrapper used by all pages.
 * - Routes to `mockRequest()` when `CONFIG.USE_MOCK_API` is `true`.
 * - Sends `Content-Type: application/json` and `Authorization: Bearer <token>` otherwise.
 * - On HTTP 401 outside `/auth/`, clears `sessionStorage` and redirects to `pages/login.html`.
 * - Surfaces field errors via `error.details`.
 *
 * @param {string} endpoint API path starting with `/` (e.g. `/groups/1/expenses`)
 * @param {string} method   HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`)
 * @param {object|null} body JSON request payload
 * @returns {Promise<{success: boolean, message: string, data: any}>}
 */
export async function apiRequest(endpoint, method = "GET", body = null) {
  const normalizedMethod = String(method || "GET").toUpperCase();
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const isAuthRoute = normalizedEndpoint.startsWith("/auth/");

  let responseStatus = 200;
  let result = null;

  if (CONFIG.USE_MOCK_API) {
    const mockRes = await mockRequest(normalizedEndpoint, normalizedMethod, body);
    responseStatus = mockRes.status;
    result = mockRes.body;
  } else {
    const headers = {
      Accept: "application/json",
    };
    if (body !== null && body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const token = getAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let response;
    try {
      response = await fetch(`${CONFIG.API_BASE_URL}${normalizedEndpoint}`, {
        method: normalizedMethod,
        headers,
        body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(
        "Unable to reach the SettleUp server. Check that the backend is running on http://localhost:8080 or enable mock mode.",
        0,
        null
      );
    }

    responseStatus = response.status;
    const rawText = await response.text();
    try {
      result = rawText ? JSON.parse(rawText) : { success: response.ok, message: "", data: null };
    } catch {
      result = {
        success: response.ok,
        message: response.ok ? "Request completed" : "Unexpected server response",
        data: null,
      };
    }
  }

  // Handle expired / missing authentication outside /auth/* routes
  if (responseStatus === 401 && !isAuthRoute) {
    clearAuthSession();
    const loginUrl = resolvePageUrl("pages/login.html");
    window.location.replace(`${loginUrl}?reason=session_expired`);
    throw new ApiError("Your session has expired. Please sign in again.", 401, null);
  }

  if (responseStatus >= 400 || !result || result.success === false) {
    const message = result?.message || `Request failed (${responseStatus})`;
    const details = extractErrorDetails(result);
    throw new ApiError(message, responseStatus, details);
  }

  return result;
}
