/**
 * Accessible form field wrapper with visible label, hint text, and inline error
 * announcement (`role="alert"`).
 */
export default function Field({
  id,
  label,
  hint = "",
  error = "",
  required = false,
  counter = null,
  children,
  className = "",
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {(label || counter) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <label
              htmlFor={id}
              className="text-[14px] font-semibold text-[#EAF0FB] leading-5"
            >
              {label}
              {required && (
                <span className="text-[#E5484D] ml-1" aria-hidden="true">
                  *
                </span>
              )}
            </label>
          )}
          {counter && (
            <span className="text-[13px] font-mono text-[#9AA8C3] tabular-nums">
              {counter}
            </span>
          )}
        </div>
      )}

      {children}

      {hint && !error && (
        <p id={id ? `${id}-hint` : undefined} className="text-[14px] text-[#9AA8C3]">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={id ? `${id}-error` : undefined}
          role="alert"
          className="text-[14px] text-[#E5484D] flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px] flex-shrink-0" aria-hidden="true">
            error
          </span>
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
