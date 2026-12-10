import { useEffect, useRef } from "react";
import { getFocusableElements, trapFocusKeyDown } from "./focusTrap";

/**
 * Accessible slide-out drawer with focus trap, focus restoration, Escape close,
 * backdrop click close, scroll lock, and 300ms ease-out motion.
 */
export default function Drawer({
  open,
  onClose,
  title = "Navigation",
  side = "left",
  widthClass = "w-[280px] max-w-[85vw]",
  headerExtra = null,
  children,
}) {
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const container = panelRef.current;
      if (!container) return;
      const focusable = getFocusableElements(container);
      if (focusable[0]) focusable[0].focus();
      else container.focus();
    }, 10);

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose?.();
        return;
      }
      trapFocusKeyDown(event, panelRef.current);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === "function" && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [open, onClose]);

  const isRight = side === "right";
  const hiddenTransform = isRight ? "translate-x-full" : "-translate-x-full";
  const positionClass = isRight ? "right-0 border-l" : "left-0 border-r";

  return (
    <div
      className={`fixed inset-0 z-[70] ${open ? "pointer-events-auto" : "pointer-events-none"}`}
      aria-hidden={!open}
      inert={open ? undefined : true}
    >
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-[#050814]/75 backdrop-blur-xs transition-opacity duration-300 ease-out motion-reduce:transition-none ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`fixed top-0 ${positionClass} h-full ${widthClass} bg-[#121A2E]/95 backdrop-blur-xl border-[#2A3656] shadow-2xl flex flex-col transform transition-transform duration-300 ease-out motion-reduce:transition-none focus:outline-none ${
          open ? "translate-x-0" : hiddenTransform
        }`}
      >
        {headerExtra !== undefined ? (
          headerExtra
        ) : (
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#2A3656] flex-shrink-0">
            <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB] truncate">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:bg-[#1A2440] hover:text-[#EAF0FB] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}
        {children}
      </aside>
    </div>
  );
}
