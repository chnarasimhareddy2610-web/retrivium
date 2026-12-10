import { Link } from "react-router-dom";
import ItemImage from "../common/ItemImage";
import StatusBadge from "./StatusBadge";

/**
 * Reusable report card with responsive horizontal/stacked layout,
 * icon+word StatusBadge, recovery stage, owner tag, and action slot.
 */
export default function ItemCard({
  item,
  isOwner = false,
  selected = false,
  onSelect = null,
  onHover = null,
  actions = null,
  className = "",
}) {
  if (!item) return null;

  return (
    <article
      onMouseEnter={() => onHover?.(item)}
      onMouseLeave={() => onHover?.(null)}
      className={`rounded-[14px] bg-[#121A2E] border transition-[border-color,background-color,transform,box-shadow] duration-200 ease-out p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 ${
        selected
          ? "border-[#3FD8E8] bg-[#1A2440] shadow-lg shadow-[#3FD8E8]/10"
          : "border-[#2A3656] hover:border-[#5B93FF]/60 hover:bg-[#162038]"
      } ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1 w-full">
        <Link
          to={item.id ? `/items/${item.id}` : "/browse"}
          onClick={() => onSelect?.(item)}
          className="w-14 h-14 rounded-[8px] bg-[#0A1020] border border-[#2A3656] overflow-hidden flex-shrink-0"
        >
          <ItemImage
            image={item.image}
            imagePath={item.image_path}
            alt={item.name}
            className="w-full h-full object-cover"
          />
        </Link>

        <div className="flex flex-col min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={item.status} />
            {item.tag && (
              <span className="font-mono text-[13px] text-[#9AA8C3] tabular-nums">
                {item.tag}
              </span>
            )}
            {isOwner && (
              <span className="px-2 py-0.5 rounded-full bg-[#2563EB]/20 border border-[#5B93FF]/40 text-[#9FC2FF] text-[12px] font-semibold">
                Your report
              </span>
            )}
            {item.recoveryState && (
              <StatusBadge status={item.recoveryState} />
            )}
          </div>

          <Link
            to={item.id ? `/items/${item.id}` : "/browse"}
            onClick={() => onSelect?.(item)}
            className="font-heading text-[16px] font-semibold text-[#EAF0FB] hover:text-[#5B93FF] transition-colors break-words"
          >
            {item.name}
          </Link>

          <p className="text-[14px] text-[#9AA8C3] break-words">
            {item.location}
            {item.zone ? ` · ${item.zone}` : ""}
            {item.date ? ` · ${item.date}` : ""}
          </p>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center justify-end sm:justify-start gap-2 flex-shrink-0 w-full sm:w-auto">
          {actions}
        </div>
      )}
    </article>
  );
}
