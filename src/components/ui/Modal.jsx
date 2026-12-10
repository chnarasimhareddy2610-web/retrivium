import { useEffect, useId, useRef } from "react";
import { getFocusableElements, trapFocusKeyDown } from "./focusTrap";

/**
 * Accessible modal overlay (`rounded-[22px]`, glass surface) with focus trap,
 * focus restoration on close, Escape dismissal, and scroll lock.
 */
export default function Modal({
  open,
  onClose,
  title,
  subtitle = "",
  maxWidthClass = "max-w-lg",
  children,
  footer = null,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      const container = dialogRef.current;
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
      trapFocusKeyDown(event, dialogRef.current);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevBodyOverflow;
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === "function" && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#050814]/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`w-full ${maxWidthClass} rounded-[22px] bg-[#121A2E]/95 backdrop-blur-xl border border-[#2A3656] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] focus:outline-none`}
      >
        <div className="px-5 py-4 border-b border-[#2A3656] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[14px] text-[#9AA8C3] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:bg-[#1A2440] hover:text-[#EAF0FB] transition-colors cursor-pointer flex-shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="px-5 py-4 border-t border-[#2A3656] bg-[#0A1020]/60 flex flex-wrap justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
