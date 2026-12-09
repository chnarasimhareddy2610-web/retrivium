/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import { fetchAllItems, normalizeDbItem } from "../lib/itemService";

const AppDataContext = createContext(null);

// Polling is the only refresh mechanism in this phase (no Socket.IO yet).
const POLL_MS = 30_000;

const EMPTY_FEED = { userId: null, rows: [], loaded: false };

// Shared empty list so derived feed references stay stable across renders.
const EMPTY_ROWS = [];

/**
 * Fetch and normalize the campus feed.
 *
 * Deliberately free of React state: each caller decides whether a response
 * still belongs to the signed-in user before committing it to the feed.
 */
async function fetchCampusFeed() {
  const rows = await fetchAllItems();
  return rows.map(normalizeDbItem);
}

/** Merge a failed load into the current feed without dropping that user's rows. */
function feedAfterLoadError(prev, userId) {
  return prev.userId === userId ? { ...prev, loaded: true } : { userId, rows: [], loaded: true };
}

export function AppDataProvider({ children }) {
  const { user, profile } = useAuth();

  /**
   * The feed is stored together with the user it was fetched for.
   *
   * Tagging (instead of clearing rows from inside an effect) means a previous
   * session's rows can never render for the next user: anything tagged with a
   * different id is ignored below, so switching or removing authentication
   * shows the loading/empty state until the new user's data arrives.
   */
  const [feed, setFeed] = useState(EMPTY_FEED);

  const userId = user?.id || null;

  // Latest signed-in user, so a response that lands after a sign-out (or after
  // a different user signs in) can be discarded instead of written to state.
  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const currentUser = useMemo(
    () => ({
      id: userId,
      name: profile?.full_name || user?.user_metadata?.full_name || user?.email || "User",
      email: user?.email || "",
      role: profile?.role || "student",
      department: profile?.department || null,
      year: profile?.year || null,
      studentId: profile?.student_id || null,
      phone: profile?.phone || null,
    }),
    [userId, profile, user],
  );

  /**
   * Load the campus feed from the API.
   *
   * On failure the previous rows are kept for the same user (never replaced
   * with an empty list), so a transient API error cannot blank a working
   * screen, and the first load is still marked finished so the UI shows its
   * empty state instead of an endless spinner.
   */
  const loadItems = useCallback(async () => {
    if (!userId) return;

    try {
      const rows = await fetchCampusFeed();
      if (userIdRef.current !== userId) return;
      setFeed({ userId, rows, loaded: true });
    } catch (err) {
      console.warn("Could not load items from the API:", err?.message || err);
      if (userIdRef.current !== userId) return;
      setFeed((prev) => feedAfterLoadError(prev, userId));
    }
  }, [userId]);

  // Load on sign-in.
  //
  // The async loader is declared inside the effect on purpose: every setFeed
  // then happens after an await, so nothing is written during the effect's
  // synchronous pass. `cancelled` discards an in-flight response after
  // sign-out or an account switch, and the userIdRef guard covers a response
  // that lands while the next user is already rendered. Sign-out/switch needs
  // no row cleanup: the derived feed below stops matching the current user,
  // which clears what is rendered.
  useEffect(() => {
    if (!userId) return undefined;

    let cancelled = false;

    const load = async () => {
      try {
        const rows = await fetchCampusFeed();
        if (cancelled || userIdRef.current !== userId) return;
        setFeed({ userId, rows, loaded: true });
      } catch (err) {
        console.warn("Could not load items from the API:", err?.message || err);
        if (cancelled || userIdRef.current !== userId) return;
        setFeed((prev) => feedAfterLoadError(prev, userId));
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Periodic fallback so map/list stay in sync with the API. Only runs for an
  // authenticated user and is cleaned up whenever the user or hook changes.
  useEffect(() => {
    if (!userId) return undefined;

    const timer = window.setInterval(() => {
      loadItems();
    }, POLL_MS);

    return () => window.clearInterval(timer);
  }, [userId, loadItems]);

  // Only the current user's feed is ever exposed to consumers.
  const hasCurrentFeed = Boolean(userId) && feed.userId === userId;

  // Memoized so consumers receive the same array reference until the feed for
  // this user actually changes; the fallback is the shared EMPTY_ROWS constant
  // rather than a fresh array per render.
  const dbItems = useMemo(
    () => (hasCurrentFeed ? feed.rows : EMPTY_ROWS),
    [hasCurrentFeed, feed.rows],
  );
  const dbLoaded = hasCurrentFeed ? feed.loaded : false;

  // Real data only — the deprecated mock feed is never merged in.
  const items = useMemo(() => (dbLoaded ? dbItems : EMPTY_ROWS), [dbLoaded, dbItems]);

  const totalCount = items.length;
  const foundCount = items.filter((i) => i.status === "Found").length;
  const lostCount = items.filter((i) => i.status === "Lost").length;
  const myReportsCount = items.filter((i) => i.reportedBy === currentUser.id).length;

  /** Called by ReportFormPage after a successful insert for instant feedback. */
  const addDbItem = useCallback(
    (normalizedItem) => {
      if (!userId) return;

      setFeed((prev) =>
        prev.userId === userId
          ? { ...prev, rows: [normalizedItem, ...prev.rows] }
          : { userId, rows: [normalizedItem], loaded: true },
      );
    },
    [userId],
  );

  /**
   * Re-sync items after a server-side mutation (claim decision, handover), so
   * Browse / Reports reflect the new status without a reload.
   */
  const refreshItems = useCallback(() => {
    if (!userId) return Promise.resolve();
    return loadItems();
  }, [userId, loadItems]);

  /**
   * Legacy addItem — kept so nothing else breaks.
   */
  const addItem = useCallback(
    (newItem) => {
      const formattedItem = {
        id: newItem.id || Date.now(),
        name: newItem.name,
        location: newItem.location,
        zone: newItem.zone || null,
        latitude: newItem.latitude ?? null,
        longitude: newItem.longitude ?? null,
        recoveryState: newItem.recoveryState || null,
        status: newItem.status || "Lost",
        category: newItem.category || "Other",
        date: new Date().toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        tag: newItem.tag || "",
        description:
          newItem.description || `${newItem.status} item reported at ${newItem.location}`,
        custody: newItem.custody || (newItem.status === "Found" ? "Held at Security Desk" : null),
        reportedBy: newItem.reportedBy || currentUser.name,
        image: newItem.image || null,
        image_path: null,
        imagePublicId: null,
        markerId: newItem.markerId || null,
        _fromDb: false,
      };

      if (!userId) return formattedItem;

      setFeed((prev) =>
        prev.userId === userId
          ? { ...prev, rows: [formattedItem, ...prev.rows] }
          : { userId, rows: [formattedItem], loaded: true },
      );

      return formattedItem;
    },
    [currentUser.name, userId],
  );

  const value = useMemo(
    () => ({
      items,
      dbItems,
      dbLoaded,
      totalCount,
      foundCount,
      lostCount,
      myReportsCount,
      addItem,
      addDbItem,
      refreshItems,
      currentUser,
    }),
    [
      items,
      dbItems,
      dbLoaded,
      totalCount,
      foundCount,
      lostCount,
      myReportsCount,
      addItem,
      addDbItem,
      refreshItems,
      currentUser,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error("useAppData must be used within an AppDataProvider");
  return context;
}
