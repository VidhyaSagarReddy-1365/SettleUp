import { CONFIG } from "./config.js";
import { clearAuthSession, getAuthToken, resolvePageUrl } from "./utils.js";
import { mockRequest } from "../mock/mock-api.js";
import { executeLiveRequest } from "./live-adapter.js";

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
 * Performs a single raw HTTP request against the Spring Boot API and throws {@link ApiError}
 * on non-2xx responses or expired authentication tokens.
 */
async function rawFetch(endpoint, method = "GET", body = null) {
  const normalizedMethod = String(method || "GET").toUpperCase();
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const isAuthRoute = normalizedEndpoint.startsWith("/auth/");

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

  const responseStatus = response.status;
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

/**
 * Centralized API request wrapper used by all pages.
 * - Routes to `mockRequest()` when `CONFIG.USE_MOCK_API` is `true`.
 * - Routes through `executeLiveRequest()` against the Spring Boot backend otherwise.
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

  if (!CONFIG.USE_MOCK_API) {
    return executeLiveRequest(normalizedEndpoint, normalizedMethod, body, rawFetch);
  }

  const mockRes = await mockRequest(normalizedEndpoint, normalizedMethod, body);
  const responseStatus = mockRes.status;
  const result = mockRes.body;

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
