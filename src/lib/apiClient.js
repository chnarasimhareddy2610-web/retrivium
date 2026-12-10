/**
 * Single shared API client for the Express/MongoDB backend.
 *
 * - The access token lives in memory only (never localStorage/sessionStorage).
 * - The refresh token never reaches JavaScript: it is an HttpOnly cookie scoped
 *   to /api/auth, so every request uses `credentials: "include"`.
 * - A 401 triggers one shared refresh (single-flight) and at most one retry of
 *   the original request. Login/register/logout pass `auth: false` so they can
 *   never start a refresh loop.
 */

const RAW_API_URL = import.meta.env.VITE_API_URL || "";
const DEV_FALLBACK_URL = "http://localhost:5000";

export const API_URL = (RAW_API_URL || (import.meta.env.DEV ? DEV_FALLBACK_URL : "")).replace(
  /\/+$/,
  "",
);

const IS_DEMO_MODE =
  Boolean(import.meta.env.DEV) && import.meta.env.VITE_DEMO_MODE === "true";

let accessToken = null;
let refreshPromise = null;
const authExpiredListeners = new Set();

/** Store the access token returned by the API (memory only). */
export function setAccessToken(token) {
  accessToken = token || null;
}

/** Current in-memory access token (or null). */
export function getAccessToken() {
  return accessToken;
}

/** Drop the in-memory access token. */
export function clearAccessToken() {
  accessToken = null;
}

/**
 * Subscribe to "the session is gone" events (refresh failed permanently).
 * Listeners receive `{ status, code, message }` for the failed refresh.
 * Returns an unsubscribe function.
 */
export function onAuthExpired(listener) {
  authExpiredListeners.add(listener);
  return () => authExpiredListeners.delete(listener);
}

function notifyAuthExpired(reason = null) {
  for (const listener of authExpiredListeners) {
    try {
      listener(reason);
    } catch (error) {
      console.error("Auth-expired listener failed:", error);
    }
  }
}

/** Normalized API failure (HTTP status, backend error code, message). */
export class ApiError extends Error {
  constructor(message, { status = 0, code = "REQUEST_FAILED", details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Extract per-field messages from an ApiError's `details` array
 * (`[{ field, message }]`) into `{ [field]: message }`.
 */
export function getFieldErrors(error) {
  const details = error?.details;
  if (!Array.isArray(details) || details.length === 0) return {};

  const fieldErrors = {};
  for (const item of details) {
    const field = item?.field ? String(item.field) : "";
    const message = item?.message ? String(item.message) : "";
    if (field && message && !fieldErrors[field]) {
      fieldErrors[field] = message;
    }
  }
  return fieldErrors;
}

/**
 * Convert an ApiError or Error into a safe, user-facing message without
 * exposing internal stack traces.
 */
export function formatApiErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  if (typeof error === "string") return error;

  const code = error.code;
  const status = Number(error.status) || 0;
  const rawMessage = typeof error.message === "string" && error.message.trim() ? error.message.trim() : "";

  if (code === "REFRESH_TOKEN_REUSED") {
    return "Your session was reset because an older sign-in token was reused. Please sign in again.";
  }
  if (
    code === "NO_REFRESH_TOKEN" ||
    code === "INVALID_REFRESH_TOKEN" ||
    code === "NO_ACCESS_TOKEN" ||
    code === "INVALID_ACCESS_TOKEN"
  ) {
    return "Your session has expired. Please sign in again.";
  }
  if (code === "INVALID_CREDENTIALS") {
    return rawMessage || "Invalid email or password.";
  }
  if (code === "RATE_LIMITED" || status === 429) {
    return rawMessage || "Too many requests. Please wait a moment and try again.";
  }
  if (code === "INSUFFICIENT_ROLE") {
    return "You do not have permission to perform this action.";
  }
  if (code === "ORIGIN_NOT_ALLOWED") {
    return "This request was blocked because the app origin is not allowed by the API.";
  }
  if (code === "VALIDATION_ERROR") {
    const firstDetail = Array.isArray(error.details) ? error.details[0]?.message : null;
    if (firstDetail && (!rawMessage || rawMessage === "Validation failed.")) {
      return firstDetail;
    }
    return rawMessage || "Please check the highlighted fields and try again.";
  }
  if (code === "IMAGE_UPLOAD_UNAVAILABLE") {
    return rawMessage || "Photo uploads are not configured on the server.";
  }
  if (status >= 500) {
    return "A server error occurred. Please try again shortly.";
  }

  return rawMessage || fallback;
}

function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function resolveUrl(path) {
  if (!API_URL) {
    throw new ApiError(
      "The API URL is not configured. Set VITE_API_URL in .env.local to your Express backend URL.",
      { code: "API_URL_MISSING" },
    );
  }
  return `${API_URL}${path}`;
}

/**
 * Exchange the HttpOnly refresh cookie for a new access token.
 * Concurrent callers share one in-flight request.
 */
export function refreshAccessToken() {
  if (IS_DEMO_MODE) {
    return Promise.reject(
      new ApiError("Auth refresh is disabled in demo mode.", {
        status: 0,
        code: "DEMO_MODE",
      }),
    );
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      let response;
      try {
        response = await fetch(resolveUrl("/api/auth/refresh"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        });
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(
          "Cannot reach the Retrivium API. Make sure the Express server is running.",
          { code: "NETWORK_ERROR" },
        );
      }

      const payload = parseJson(await response.text());

      if (!response.ok || !payload?.success) {
        const errorCode =
          payload?.error?.code ||
          (response.status === 429 ? "RATE_LIMITED" : "REFRESH_FAILED");
        const errorMessage =
          payload?.error?.message || "Your session has expired. Please sign in again.";
        const errorDetails = Array.isArray(payload?.error?.details)
          ? payload.error.details
          : null;

        clearAccessToken();
        notifyAuthExpired({
          status: response.status,
          code: errorCode,
          message: errorMessage,
        });
        throw new ApiError(errorMessage, {
          status: response.status,
          code: errorCode,
          details: errorDetails,
        });
      }

      setAccessToken(payload.data?.accessToken);
      return payload.data;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

async function sendRequest(path, { method = "GET", body, token = null } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(resolveUrl(path), {
      method,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "Cannot reach the Retrivium API. Make sure the Express server is running.",
      { code: "NETWORK_ERROR" },
    );
  }

  const payload = parseJson(await response.text());

  if (!response.ok || payload?.success === false) {
    const fallbackCode =
      response.status === 429
        ? "RATE_LIMITED"
        : response.status === 403
        ? "FORBIDDEN"
        : "REQUEST_FAILED";

    throw new ApiError(
      payload?.error?.message ||
        (response.ok
          ? "The API returned an unsuccessful response."
          : `Request failed with status ${response.status}.`),
      {
        status: response.status,
        code: payload?.error?.code || fallbackCode,
        details: Array.isArray(payload?.error?.details) ? payload.error.details : null,
      },
    );
  }

  return payload;
}

/**
 * Perform an API call.
 *
 * @param {string} path  Absolute API path beginning with `/api/`.
 * @param {object} [options]
 * @param {string} [options.method]
 * @param {object} [options.body]       JSON request body.
 * @param {boolean} [options.auth]      Attach the access token (default true).
 * @param {boolean} [options.retryOn401] Retry once after a successful refresh.
 */
export async function apiRequest(path, { method = "GET", body, auth = true, retryOn401 = true } = {}) {
  if (IS_DEMO_MODE && typeof path === "string" && path.startsWith("/api/auth/")) {
    throw new ApiError("Authentication requests are disabled in demo mode.", {
      status: 0,
      code: "DEMO_MODE",
    });
  }

  try {
    return await sendRequest(path, { method, body, token: auth ? accessToken : null });
  } catch (error) {
    const canRefresh = auth && retryOn401 && error instanceof ApiError && error.status === 401;
    if (!canRefresh) throw error;

    const refreshed = await refreshAccessToken();
    return sendRequest(path, {
      method,
      body,
      token: refreshed?.accessToken || accessToken,
    });
  }
}

export default apiRequest;
