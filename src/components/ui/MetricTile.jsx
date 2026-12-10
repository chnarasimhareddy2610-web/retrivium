/**
 * Tabular-nums metric card. Renders as a full-target button when `onClick`
 * is provided, or a calm static tile otherwise, with loading skeleton state.
 */
export default function MetricTile({
  label,
  value,
  sublabel = "",
  icon = null,
  tone = "default",
  loading = false,
  disabled = false,
  onClick = null,
  className = "",
}) {
  const toneColors = {
    default: "text-[#EAF0FB]",
    primary: "text-[#5B93FF]",
    cyan: "text-[#3FD8E8]",
    success: "text-[#2FBF8A]",
    warning: "text-[#F2A93B]",
    danger: "text-[#E5484D]",
  };

  const content = (
    <div className="flex items-start justify-between gap-3 w-full text-left">
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-[#9AA8C3]">{label}</p>
        {loading ? (
          <div className="mt-2 h-9 w-16 rounded-[8px] bg-[#1A2440] animate-pulse" />
        ) : (
          <p
            className={`mt-1 font-heading text-[32px] leading-10 font-semibold tabular-nums ${
              toneColors[tone] || toneColors.default
            }`}
          >
            {value}
          </p>
        )}
        {sublabel && (
          <p className="mt-1 text-[13px] text-[#9AA8C3] truncate">{sublabel}</p>
        )}
      </div>
      {icon && (
        <span className="w-10 h-10 rounded-[8px] bg-[#1A2440] border border-[#2A3656] flex items-center justify-center text-[#3FD8E8] flex-shrink-0">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {icon}
          </span>
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        disabled={disabled || loading}
        onClick={onClick}
        className={`w-full min-h-[44px] rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 transition-[border-color,background-color,transform] duration-200 ease-out hover:border-[#5B93FF]/70 hover:bg-[#162038] active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B93FF] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 ${className}`}
    >
      {content}
    </div>
  );
}
