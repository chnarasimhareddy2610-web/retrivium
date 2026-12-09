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
 * Returns an unsubscribe function.
 */
export function onAuthExpired(listener) {
  authExpiredListeners.add(listener);
  return () => authExpiredListeners.delete(listener);
}

function notifyAuthExpired() {
  for (const listener of authExpiredListeners) {
    try {
      listener();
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
        clearAccessToken();
        notifyAuthExpired();
        throw new ApiError(
          payload?.error?.message || "Your session has expired. Please sign in again.",
          {
            status: response.status,
            code: payload?.error?.code || "REFRESH_FAILED",
          },
        );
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

  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message || `Request failed with status ${response.status}.`,
      {
        status: response.status,
        code: payload?.error?.code || "REQUEST_FAILED",
        details: payload?.error?.details ?? null,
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
