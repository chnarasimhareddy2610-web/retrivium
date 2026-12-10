/**
 * Accessible horizontal chip group for status, zone, and category filtering
 * with optional Clear-All chip and >= 44px touch targets.
 */
export default function FilterChips({
  label,
  options = [],
  value,
  onChange,
  onClearAll = null,
  disabled = false,
  className = "",
}) {
  return (
    <div className={`flex items-center gap-2 overflow-x-auto no-scrollbar w-full min-w-0 ${className}`}>
      {label && (
        <span className="text-[14px] font-semibold text-[#9AA8C3] flex-shrink-0 mr-0.5">
          {label}
        </span>
      )}
      {options.map((opt) => {
        const id = typeof opt === "string" ? opt : opt.id;
        const text = typeof opt === "string" ? opt : opt.label;
        const count = typeof opt === "object" ? opt.count : undefined;
        const active = value === id;

        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange?.(id)}
            className={`min-h-[44px] px-3.5 py-2 rounded-[8px] border text-[14px] font-medium flex-shrink-0 inline-flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.98] motion-reduce:active:scale-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              active
                ? "bg-[#2563EB] text-white border-[#5B93FF]"
                : "bg-[#121A2E] text-[#9AA8C3] border-[#2A3656] hover:bg-[#1A2440] hover:text-[#EAF0FB]"
            }`}
          >
            <span>{text}</span>
            {typeof count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded text-[12px] font-mono tabular-nums ${
                  active ? "bg-white/20 text-white" : "bg-[#1A2440] text-[#9AA8C3]"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
      {onClearAll && (
        <button
          type="button"
          disabled={disabled}
          onClick={onClearAll}
          className="min-h-[44px] px-3 py-2 rounded-[8px] text-[14px] font-semibold text-[#5B93FF] hover:bg-[#1A2440] flex-shrink-0 transition-colors cursor-pointer disabled:opacity-50"
        >
          Clear all
        </button>
      )}
    </div>
  );
}
