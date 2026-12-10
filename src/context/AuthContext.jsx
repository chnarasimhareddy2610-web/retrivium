/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  apiRequest,
  clearAccessToken,
  onAuthExpired,
  refreshAccessToken,
  setAccessToken,
} from "../lib/apiClient";
import { normalizeRole } from "../lib/roleUtils";

/**
 * Authentication context backed by the Express API.
 *
 * Public interface is unchanged for existing consumers:
 *   user, session, profile, loading, signIn, signUp, signOut
 *
 * `user` keeps a `user_metadata` shim (full_name/role) because several existing
 * components read Supabase-style metadata; `profile` maps the MongoDB user onto
 * the snake_case profile contract those components already use.
 */

const AuthContext = createContext(null);

function toUser(raw) {
  if (!raw) return null;
  const role = normalizeRole(raw.role) || "student";

  return {
    id: raw.id,
    email: raw.email,
    role,
    fullName: raw.fullName ?? null,
    user_metadata: {
      full_name: raw.fullName ?? null,
      role,
    },
  };
}

function toProfile(raw) {
  if (!raw) return null;

  return {
    id: raw.id,
    full_name: raw.fullName ?? null,
    email: raw.email ?? null,
    student_id: raw.studentId ?? null,
    department: raw.department ?? null,
    year: raw.year ?? null,
    phone: raw.phone ?? null,
    avatar_url: raw.avatarUrl ?? null,
    role: normalizeRole(raw.role) || "student",
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState("");

  const clearAuthNotice = useCallback(() => {
    setAuthNotice("");
  }, []);

  const clearSession = useCallback(() => {
    clearAccessToken();
    setUser(null);
    setSession(null);
    setProfile(null);
  }, []);

  const applySession = useCallback((data) => {
    if (data?.accessToken) setAccessToken(data.accessToken);

    const nextUser = toUser(data?.user);
    setUser(nextUser);
    setProfile(toProfile(data?.user));
    setSession(nextUser ? { user: nextUser } : null);
  }, []);

  // Session restoration: the HttpOnly refresh cookie is the only persisted
  // credential, so a reload exchanges it for a fresh in-memory access token.
  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthExpired((reason) => {
      if (!active) return;
      clearSession();
      if (reason?.code === "REFRESH_TOKEN_REUSED") {
        setAuthNotice(
          "Your session was reset because an older sign-in token was reused. Please sign in again.",
        );
      }
      setLoading(false);
    });

    (async () => {
      try {
        const data = await refreshAccessToken();
        if (active) applySession(data);
      } catch {
        // Not signed in (or the session expired): nothing to restore.
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      unsubscribe();
    };
  }, [applySession, clearSession]);

  const signIn = useCallback(
    async ({ email, password }) => {
      const payload = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { email, password },
        auth: false,
      });

      setAuthNotice("");
      applySession(payload.data);
      return payload.data;
    },
    [applySession],
  );

  const signUp = useCallback(
    async ({ email, password, fullName }) => {
      // Public registration always creates a student account (server-side rule).
      const payload = await apiRequest("/api/auth/register", {
        method: "POST",
        body: { fullName, email, password },
        auth: false,
      });

      setAuthNotice("");
      applySession(payload.data);
      return payload.data;
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST", auth: false });
    } catch (error) {
      console.warn("Sign-out request failed; clearing the local session anyway:", error.message);
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      session,
      profile,
      loading,
      authNotice,
      clearAuthNotice,
      signIn,
      signUp,
      signOut,
    }),
    [
      user,
      session,
      profile,
      loading,
      authNotice,
      clearAuthNotice,
      signIn,
      signUp,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
