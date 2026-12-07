/**
 * Server-side role helpers, mirroring the conventions in
 * src/lib/roleUtils.js so the API and the SPA agree on role names.
 */

export const ROLES = Object.freeze(["student", "security", "admin"]);

/** Normalise a role string; unknown values are returned lower-cased. */
export function normalizeRole(role) {
  if (!role) return null;
  const value = String(role).toLowerCase().trim();
  if (value === "security" || value === "security desk" || value === "security_desk") {
    return "security";
  }
  if (value === "admin") return "admin";
  if (value === "student" || value === "staff" || value === "student / staff") {
    return "student";
  }
  return value;
}

export function isSecurityOrAdminRole(role) {
  const normalized = normalizeRole(role);
  return normalized === "security" || normalized === "admin";
}

export function isKnownRole(role) {
  return ROLES.includes(normalizeRole(role));
}

export default { ROLES, normalizeRole, isSecurityOrAdminRole, isKnownRole };
