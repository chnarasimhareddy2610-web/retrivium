import ItemImage from "../common/ItemImage";
import ReturnPath from "./ReturnPath";
import StatusBadge from "./StatusBadge";

/**
 * Displays a Lost and Found candidate pair joined by the Return Path arc,
 * surfacing only real computed score and reason strings.
 */
export default function MatchPair({
  lostItem,
  foundItem,
  matchScore,
  strength,
  reasons = [],
  footer = null,
  className = "",
}) {
  if (!lostItem || !foundItem) return null;

  return (
    <div
      className={`rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 flex flex-col gap-4 min-w-0 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[13px] font-semibold tabular-nums ${
            strength === "Strong"
              ? "bg-[#2FBF8A]/15 text-[#2FBF8A] border-[#2FBF8A]/40"
              : "bg-[#3FD8E8]/15 text-[#3FD8E8] border-[#3FD8E8]/40"
          }`}
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            route
          </span>
          <span>
            {matchScore}% match ({strength})
          </span>
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-center min-w-0">
        {/* Lost origin */}
        <div className="rounded-[14px] bg-[#0A1020] border border-[#2A3656] p-3 flex items-start gap-3 min-w-0">
          <div className="w-12 h-12 rounded-[8px] bg-[#1A2440] overflow-hidden flex-shrink-0">
            <ItemImage
              imagePath={lostItem.image_path}
              alt={lostItem.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <StatusBadge status="lost" className="mb-1.5" />
            <p className="text-[15px] font-semibold text-[#EAF0FB] truncate">
              {lostItem.name}
            </p>
            <p className="text-[14px] text-[#9AA8C3] truncate">{lostItem.location}</p>
          </div>
        </div>

        {/* Connecting Return Path */}
        <div className="w-full md:w-28 px-2">
          <ReturnPath compact progress={Math.max(0.25, (matchScore || 50) / 100)} />
        </div>

        {/* Found destination */}
        <div className="rounded-[14px] bg-[#0A1020] border border-[#2A3656] p-3 flex items-start gap-3 min-w-0">
          <div className="w-12 h-12 rounded-[8px] bg-[#1A2440] overflow-hidden flex-shrink-0">
            <ItemImage
              imagePath={foundItem.image_path}
              alt={foundItem.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <StatusBadge status="found" className="mb-1.5" />
            <p className="text-[15px] font-semibold text-[#EAF0FB] truncate">
              {foundItem.name}
            </p>
            <p className="text-[14px] text-[#9AA8C3] truncate">{foundItem.location}</p>
          </div>
        </div>
      </div>

      {reasons.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {reasons.map((reason, idx) => (
            <li
              key={idx}
              className="px-2.5 py-1 rounded-[8px] bg-[#1A2440] border border-[#2A3656] text-[13px] text-[#EAF0FB] inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px] text-[#3FD8E8]" aria-hidden="true">
                check
              </span>
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      )}

      {footer && (
        <div className="pt-2 border-t border-[#2A3656] flex flex-wrap items-center justify-between gap-2">
          {footer}
        </div>
      )}
    </div>
  );
}
