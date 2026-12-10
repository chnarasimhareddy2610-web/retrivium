/**
 * Accessible search input with 44px touch height, optional loading spinner,
 * and a 44px clear button.
 */
export default function SearchBar({
  value,
  onChange,
  onClear,
  placeholder = "Search items, locations, tags...",
  label = "Search reports",
  loading = false,
  disabled = false,
  className = "",
}) {
  return (
    <div className={`relative flex items-center w-full min-w-0 ${className}`}>
      <label className="sr-only" htmlFor="way-home-search">
        {label}
      </label>
      <span
        className="material-symbols-outlined absolute left-3.5 text-[#9AA8C3] text-[20px] pointer-events-none"
        aria-hidden="true"
      >
        search
      </span>
      <input
        id="way-home-search"
        type="search"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-[8px] bg-[#0A1020] text-[#EAF0FB] placeholder:text-[#7D8CA8] text-[16px] border border-[#2A3656] focus:border-[#5B93FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B93FF] transition-colors disabled:opacity-50"
      />
      {loading ? (
        <span
          aria-hidden="true"
          className="absolute right-3.5 w-4 h-4 border-2 border-[#3FD8E8] border-t-transparent rounded-full animate-spin"
        />
      ) : (
        Boolean(value) && (
          <button
            type="button"
            onClick={() => (onClear ? onClear() : onChange?.(""))}
            aria-label="Clear search"
            className="absolute right-1 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:text-[#EAF0FB] hover:bg-[#1A2440] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        )
      )}
    </div>
  );
}
