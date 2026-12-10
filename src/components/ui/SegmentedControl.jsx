/**
 * Accessible segmented mode/tab selector (`List`/`Map`, `My Reports`/`All Campus`, etc.).
 */
export default function SegmentedControl({
  options = [],
  value,
  onChange,
  label = "View switch",
  disabled = false,
  loading = false,
  className = "",
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex items-center p-1 rounded-[8px] bg-[#0A1020] border border-[#2A3656] gap-1 ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={disabled || loading}
            aria-pressed={active}
            onClick={() => onChange?.(opt.id)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-[6px] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] motion-reduce:active:scale-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              active
                ? "bg-[#2563EB] text-white shadow-xs"
                : "text-[#9AA8C3] hover:text-[#EAF0FB] hover:bg-[#1A2440]"
            }`}
          >
            {opt.icon && (
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {opt.icon}
              </span>
            )}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
