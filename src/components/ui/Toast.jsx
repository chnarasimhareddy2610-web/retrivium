/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useMemo, useState } from "react";

const ToastContext = createContext(null);

const TOAST_STYLES = {
  info: "border-[#5B93FF]/50 bg-[#121A2E]/95 text-[#EAF0FB]",
  success: "border-[#2FBF8A]/50 bg-[#103A31]/95 text-[#EAF0FB]",
  warning: "border-[#F2A93B]/50 bg-[#1A2440]/95 text-[#EAF0FB]",
  error: "border-[#E5484D]/60 bg-[#3D1620]/95 text-[#FECACA]",
};

export function Toast({
  message,
  tone = "info",
  onDismiss = null,
}) {
  if (!message) return null;
  const isError = tone === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`rounded-[14px] border backdrop-blur-md shadow-xl px-4 py-3 flex items-center justify-between gap-3 text-[14px] ${
        TOAST_STYLES[tone] || TOAST_STYLES.info
      }`}
    >
      <span className="min-w-0 flex-1">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            close
          </span>
        </button>
      )}
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((message, { tone = "info", durationMs = 4000 } = {}) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    if (durationMs > 0) {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
    }
    return id;
  }, []);

  const value = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-16 lg:top-4 right-4 z-[90] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((item) => (
          <div key={item.id} className="pointer-events-auto">
            <Toast
              message={item.message}
              tone={item.tone}
              onDismiss={() => dismissToast(item.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
