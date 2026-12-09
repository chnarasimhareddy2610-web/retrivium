import { useEffect, useRef } from "react";

/**
 * useRealtimeRefresh
 *
 * Keeps a page in sync with server-side changes. This phase has no realtime
 * transport (Socket.IO arrives later), so the hook polls the API on a fixed
 * cadence and refreshes immediately after the caller's own mutations.
 *
 * Design:
 * - Only runs while `userId` is truthy (authenticated users only).
 * - One interval per hook instance; cleared on unmount or dependency change.
 * - Rapid ticks are debounced so overlapping refreshes never stack up.
 * - Never calls onRefresh after unmount (mounted ref).
 *
 * `channelKey` and `tables` are still accepted so existing call sites keep
 * working; they only take part in the effect dependencies.
 *
 * @param {object} options
 * @param {string|null} options.userId       - Current user id. Pass null to disable.
 * @param {string} options.channelKey        - Stable key for this subscription context.
 * @param {Array<{table: string}>} options.tables - Retained for call-site compatibility.
 * @param {() => void} options.onRefresh     - Callback invoked on each refresh tick.
 * @param {number} [options.debounceMs=500]  - Debounce window used to batch ticks.
 * @param {number} [options.pollMs=30000]    - Polling cadence.
 */
export function useRealtimeRefresh({
  userId,
  channelKey,
  tables,
  onRefresh,
  debounceMs = 500,
  pollMs = 30_000,
}) {
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!userId) return undefined;

    let mounted = true;
    let debounceTimer = null;

    const interval = window.setInterval(() => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (mounted) onRefreshRef.current?.();
      }, debounceMs);
    }, pollMs);

    return () => {
      mounted = false;
      window.clearInterval(interval);
      if (debounceTimer) window.clearTimeout(debounceTimer);
    };
  }, [userId, channelKey, tables, debounceMs, pollMs]);
}

export default useRealtimeRefresh;
