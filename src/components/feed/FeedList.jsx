import { Link } from "react-router-dom";
import FeedCard from "./FeedCard";
import { EmptyState } from "../ui";

export default function FeedList({
  items,
  onFocusItem,
  onHoverItem = null,
  selectedItemId = null,
  activeMarkerId = null,
}) {
  const focusedId = selectedItemId || activeMarkerId;

  return (
    <section className="flex flex-col w-full min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-[#3FD8E8] text-[20px]" aria-hidden="true">
            dataset
          </span>
          <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
            Campus Reports
          </h2>
          <span className="font-mono text-[13px] px-2.5 py-0.5 rounded-full bg-[#1A2440] border border-[#2A3656] text-[#9AA8C3] tabular-nums">
            {items.length} matching
          </span>
        </div>
        <span className="text-[13px] text-[#9AA8C3]">Newest first</span>
      </div>

      {items.length > 0 ? (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <FeedCard
              key={item.id}
              item={item}
              selected={focusedId === item.id}
              onClickFocus={onFocusItem}
              onHover={onHoverItem}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon="search_off"
          title="No matching reports found"
          description="Try clearing a filter chip or switching to All Campus zones."
          action={
            <Link
              to="/reports/lost"
              className="min-h-[44px] px-4 py-2.5 rounded-[8px] bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] inline-flex items-center gap-1.5 transition-colors"
            >
              Report a lost item
            </Link>
          }
        />
      )}

      {/* Calm Security Desk & Claim Guidance */}
      <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 min-w-0">
        <div className="flex items-start gap-3 min-w-0">
          <span className="material-symbols-outlined text-[#3FD8E8] text-[22px] mt-0.5 flex-shrink-0" aria-hidden="true">
            security
          </span>
          <div className="min-w-0">
            <p className="font-heading text-[15px] font-semibold text-[#EAF0FB]">
              Spot something that belongs to you?
            </p>
            <p className="text-[14px] text-[#9AA8C3]">
              Submit an ownership claim with identifying proof so Security Desk can verify and arrange handover.
            </p>
          </div>
        </div>
        <Link
          to="/claims"
          className="min-h-[44px] px-4 py-2 rounded-[8px] bg-[#1A2440] border border-[#2A3656] hover:border-[#5B93FF]/60 text-[14px] font-semibold text-[#5B93FF] whitespace-nowrap inline-flex items-center transition-colors flex-shrink-0"
        >
          Go to Claims
        </Link>
      </div>
    </section>
  );
}
