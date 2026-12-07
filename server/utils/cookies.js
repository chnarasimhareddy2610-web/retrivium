import { config } from "../config/env.js";

/** Name of the HttpOnly refresh cookie. */
export const REFRESH_COOKIE_NAME = "retrivium_refresh";

/** Path the refresh cookie is scoped to: auth endpoints only. */
export const REFRESH_COOKIE_PATH = "/api/auth";

const baseOptions = Object.freeze({
  httpOnly: true,
  secure: config.isProduction,
  sameSite: config.cookieSameSite,
  path: REFRESH_COOKIE_PATH,
});

export function refreshCookieOptions(expiresAt) {
  return { ...baseOptions, ...(expiresAt ? { expires: expiresAt } : {}) };
}

export function setRefreshCookie(res, token, expiresAt) {
  res.cookie(REFRESH_COOKIE_NAME, token, refreshCookieOptions(expiresAt));
}

/**
 * Clear the refresh cookie. Options must match the ones used to set it
 * (path/sameSite/secure), otherwise browsers keep the stale cookie.
 */
export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, baseOptions);
}
