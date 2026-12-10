import { useCallback, useEffect, useRef, useState } from "react";
import {
  getSignedImageRecord,
  isSignedImageRecordFresh,
  onSignedImageInvalidated,
  SIGNED_URL_EXPIRY_BUFFER_MS,
} from "../lib/itemService";

const EMPTY_STATE = {
  path: null,
  url: null,
  expiresAtMs: 0,
  error: false,
  retried: false,
};

/**
 * Resolve and maintain a short-lived signed Cloudinary URL for an item image.
 *
 * - Shares cached URLs and in-flight fetches via itemService.
 * - Proactively refreshes before expiry while mounted and tab is visible.
 * - Checks expiry on tab visibility return.
 * - Retries at most once on <img> load error before falling back to placeholder.
 */
export default function useSignedImage(image, imagePath) {
  const [state, setState] = useState(EMPTY_STATE);
  const mountedRef = useRef(true);
  const retryingRef = useRef(false);
  const activePathRef = useRef(imagePath || null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    activePathRef.current = imagePath || null;
    retryingRef.current = false;
  }, [imagePath]);

  useEffect(() => {
    if (image || !imagePath) return undefined;

    let active = true;

    const load = async () => {
      const record = await getSignedImageRecord(imagePath);
      if (!active || !mountedRef.current || activePathRef.current !== imagePath) return;

      if (record?.url) {
        setState({
          path: imagePath,
          url: record.url,
          expiresAtMs: record.expiresAtMs,
          error: false,
          retried: false,
        });
      } else {
        setState({
          path: imagePath,
          url: null,
          expiresAtMs: 0,
          error: true,
          retried: false,
        });
      }
    };

    load();

    const unsubscribe = onSignedImageInvalidated((invalidatedPath) => {
      if (invalidatedPath && invalidatedPath !== imagePath) return;
      retryingRef.current = false;
      load();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [image, imagePath]);

  const staticKey = image ? `static:${image}` : null;
  const isCurrentSigned = Boolean(!image && imagePath && state.path === imagePath);
  const currentUrl = image ? image : isCurrentSigned ? state.url : null;
  const currentExpiresAtMs = isCurrentSigned ? state.expiresAtMs : 0;
  const currentError = image
    ? state.path === staticKey && state.error
    : isCurrentSigned
    ? state.error
    : false;
  const currentRetried = isCurrentSigned ? state.retried : false;
  const loading = Boolean(!image && imagePath && !isCurrentSigned);

  useEffect(() => {
    if (image || !imagePath || !currentUrl || !currentExpiresAtMs || currentError) {
      return undefined;
    }

    let active = true;
    let timerId = null;

    const refreshIfNeeded = async () => {
      if (!active || !mountedRef.current || activePathRef.current !== imagePath) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

      const record = await getSignedImageRecord(imagePath);
      if (!active || !mountedRef.current || activePathRef.current !== imagePath) return;

      if (record?.url) {
        setState((prev) => ({
          path: imagePath,
          url: record.url,
          expiresAtMs: record.expiresAtMs,
          error: false,
          retried: prev.path === imagePath ? prev.retried : false,
        }));
      }
    };

    const scheduleTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }

      const delayMs = Math.max(
        1000,
        currentExpiresAtMs - SIGNED_URL_EXPIRY_BUFFER_MS - Date.now() + 50,
      );
      timerId = window.setTimeout(() => {
        refreshIfNeeded();
      }, delayMs);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (!isSignedImageRecordFresh({ url: currentUrl, expiresAtMs: currentExpiresAtMs })) {
        refreshIfNeeded();
      } else {
        scheduleTimer();
      }
    };

    scheduleTimer();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [image, imagePath, currentUrl, currentExpiresAtMs, currentError]);

  const onImageError = useCallback(async () => {
    if (staticKey) {
      setState({
        path: staticKey,
        url: null,
        expiresAtMs: 0,
        error: true,
        retried: true,
      });
      return;
    }

    if (!imagePath) {
      setState({
        path: null,
        url: null,
        expiresAtMs: 0,
        error: true,
        retried: true,
      });
      return;
    }

    if (retryingRef.current || currentRetried) {
      setState((prev) => ({
        ...prev,
        path: imagePath,
        error: true,
        retried: true,
      }));
      return;
    }

    retryingRef.current = true;
    const failedUrl = currentUrl;
    setState((prev) => ({
      ...prev,
      path: imagePath,
      retried: true,
    }));

    const record = await getSignedImageRecord(imagePath, { forceRefresh: true });
    if (!mountedRef.current || activePathRef.current !== imagePath) return;

    retryingRef.current = false;

    if (record?.url && record.url !== failedUrl) {
      setState({
        path: imagePath,
        url: record.url,
        expiresAtMs: record.expiresAtMs,
        error: false,
        retried: true,
      });
    } else {
      setState({
        path: imagePath,
        url: null,
        expiresAtMs: 0,
        error: true,
        retried: true,
      });
    }
  }, [staticKey, imagePath, currentRetried, currentUrl]);

  return {
    url: currentUrl,
    loading,
    error: currentError,
    onImageError,
  };
}
