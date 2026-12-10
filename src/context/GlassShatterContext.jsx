/* eslint-disable react-refresh/only-export-components */
import {
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";

const GlassShatterStage = lazy(() => import("../components/glass/GlassShatterStage"));

const GlassShatterContext = createContext(null);

const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [role="button"], [role="switch"], [contenteditable="true"], [data-shatter-ignore="true"]';

function getPrefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function GlassShatterProvider({ children }) {
  const location = useLocation();
  const isLandingRoute = location.pathname === "/";

  const [armed, setArmed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [shatterSession, setShatterSession] = useState(null);
  const [reducedPulse, setReducedPulse] = useState(null);
  const [reducedMotion, setReducedMotion] = useState(getPrefersReducedMotion);

  const busyRef = useRef(false);
  const reducedTimerRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    return () => {
      if (reducedTimerRef.current) window.clearTimeout(reducedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!shatterSession) return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [shatterSession]);

  const handleStageComplete = useCallback(() => {
    busyRef.current = false;
    setShatterSession(null);
  }, []);

  const triggerShatterAt = useCallback(
    async (clientX, clientY) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setArmed(false);

      const impactX = Number.isFinite(clientX) ? clientX : window.innerWidth * 0.5;
      const impactY = Number.isFinite(clientY) ? clientY : window.innerHeight * 0.45;

      if (reducedMotion) {
        try {
          const { playGlassShatterSound } = await import("../lib/glassShatter/glassAudio");
          playGlassShatterSound({ muted });
        } catch {
          // Audio optional
        }
        setReducedPulse({ x: impactX, y: impactY, key: Date.now() });
        reducedTimerRef.current = window.setTimeout(() => {
          setReducedPulse(null);
          busyRef.current = false;
        }, 720);
        return;
      }

      try {
        const { captureViewportTextureCanvas } = await import("../lib/glassShatter/domCapture");
        const { canvas, width, height } = await captureViewportTextureCanvas();
        setShatterSession({
          key: Date.now(),
          capturedCanvas: canvas,
          impactX,
          impactY,
          width,
          height,
        });
      } catch (err) {
        console.warn("Glass shatter capture failed:", err);
        busyRef.current = false;
      }
    },
    [muted, reducedMotion],
  );

  useEffect(() => {
    const shouldListen = isLandingRoute || armed;
    if (!shouldListen) return undefined;

    const handlePointerClick = (event) => {
      if (busyRef.current) return;
      if (event.button !== 0) return;

      const target = event.target;
      if (armed) {
        if (target instanceof Element && target.closest('[data-shatter-ignore="true"]')) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        triggerShatterAt(event.clientX, event.clientY);
        return;
      }

      if (target instanceof Element && target.closest(INTERACTIVE_SELECTOR)) {
        return;
      }
      triggerShatterAt(event.clientX, event.clientY);
    };

    document.addEventListener("click", handlePointerClick, true);
    return () => {
      document.removeEventListener("click", handlePointerClick, true);
    };
  }, [isLandingRoute, armed, triggerShatterAt]);

  useEffect(() => {
    if (!armed) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") setArmed(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [armed]);

  const value = useMemo(
    () => ({
      isShattering: Boolean(shatterSession || reducedPulse),
      armed,
      setArmed,
      muted,
      setMuted,
      reducedMotion,
      triggerShatterAt,
      isLandingRoute,
    }),
    [shatterSession, reducedPulse, armed, muted, reducedMotion, triggerShatterAt, isLandingRoute],
  );

  const hudHintText =
    shatterSession || reducedPulse
      ? "Shattering & reassembling…"
      : armed
      ? "Click anywhere on screen to shatter"
      : isLandingRoute
      ? "Click any open surface to shatter"
      : null;

  return (
    <GlassShatterContext.Provider value={value}>
      {children}

      {typeof document !== "undefined" &&
        createPortal(
          <>
            {armed && !shatterSession && (
              <div
                data-shatter-ignore="true"
                aria-hidden="true"
                className="fixed inset-0 z-[9990] pointer-events-none border-2 border-[#3FD8E8]/50 bg-[#3FD8E8]/5"
              />
            )}

            <div
              data-shatter-ignore="true"
              className="fixed bottom-4 right-4 z-[9995] flex items-center gap-1.5 rounded-full bg-[#121A2E]/90 backdrop-blur-md border border-[#2A3656] shadow-lg px-2.5 py-1.5 text-[#EAF0FB]"
            >
              {hudHintText && (
                <span className="hidden sm:inline text-[11px] font-medium text-[#9AA8C3] pl-1 pr-1.5 whitespace-nowrap">
                  {hudHintText}
                </span>
              )}

              {!isLandingRoute && (
                <button
                  type="button"
                  onClick={() => setArmed((prev) => !prev)}
                  disabled={Boolean(shatterSession || reducedPulse)}
                  title={armed ? "Cancel shatter mode (Esc)" : "Arm glass shatter on next click"}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                    armed
                      ? "bg-[#2563EB] text-white"
                      : "bg-[#1A2440] text-[#3FD8E8] border border-[#3FD8E8]/35 hover:bg-[#2563EB] hover:text-white"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {armed ? "close" : "auto_awesome"}
                  </span>
                  <span>{armed ? "Click Screen" : "Shatter"}</span>
                </button>
              )}

              {isLandingRoute && (
                <button
                  type="button"
                  onClick={() =>
                    triggerShatterAt(window.innerWidth * 0.5, window.innerHeight * 0.42)
                  }
                  disabled={Boolean(shatterSession || reducedPulse)}
                  title="Shatter page now"
                  className="flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#1A2440] text-[#3FD8E8] border border-[#3FD8E8]/35 hover:bg-[#2563EB] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span>Shatter</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                aria-label={muted ? "Unmute glass shatter sound" : "Mute glass shatter sound"}
                title={muted ? "Sound muted (click to unmute)" : "Sound on (click to mute)"}
                className="w-8 h-8 flex items-center justify-center rounded-full text-[#9AA8C3] hover:bg-[#1A2440] hover:text-[#EAF0FB] transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {muted ? "volume_off" : "volume_up"}
                </span>
              </button>
            </div>

            {reducedPulse && (
              <div
                key={reducedPulse.key}
                data-shatter-ignore="true"
                aria-hidden="true"
                className="fixed inset-0 z-[9999] pointer-events-none flex items-center justify-center"
                style={{
                  background: `radial-gradient(circle at ${reducedPulse.x}px ${reducedPulse.y}px, rgba(63,216,232,0.4) 0%, rgba(37,99,235,0.14) 38%, transparent 72%)`,
                  animation: "pulse 0.7s ease-out forwards",
                }}
              />
            )}

            {shatterSession && (
              <Suspense fallback={null}>
                <GlassShatterStage
                  key={shatterSession.key}
                  session={shatterSession}
                  muted={muted}
                  onComplete={handleStageComplete}
                />
              </Suspense>
            )}
          </>,
          document.body,
        )}
    </GlassShatterContext.Provider>
  );
}

export function useGlassShatter() {
  const ctx = useContext(GlassShatterContext);
  if (!ctx) {
    throw new Error("useGlassShatter must be used within GlassShatterProvider");
  }
  return ctx;
}
