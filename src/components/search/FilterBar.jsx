import { ZONES, CATEGORIES } from "../../data/dummyData";
import { FilterChips, SearchBar, SegmentedControl } from "../ui";

const CATEGORY_OPTIONS = ["All Categories", ...CATEGORIES];

export default function FilterBar({
  searchQuery,
  setSearchQuery,
  viewMode,
  setViewMode,
  activeStatus,
  setActiveStatus,
  activeZone,
  setActiveZone,
  activeCategory = "All Categories",
  setActiveCategory,
  hasActiveFilters = false,
  onClearAll = null,
  filteredCount = 0,
  totalCount = 0,
  foundCount = 0,
  lostCount = 0,
}) {
  const statusOptions = [
    { id: "all", label: "All Items", count: totalCount },
    { id: "found", label: "Found Only", count: foundCount },
    { id: "lost", label: "Lost Only", count: lostCount },
  ];

  return (
    <div className="sticky top-14 lg:top-0 z-30 bg-[#121A2E]/92 backdrop-blur-xl border-b border-[#2A3656] flex flex-col w-full min-w-0">
      {/* Search + Mobile View Switcher */}
      <div className="px-4 sm:px-6 pt-3 pb-2 flex items-center gap-2.5 min-w-0">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search items, locations, reference tags..."
          className="flex-1 min-w-0"
        />

        <div className="lg:hidden flex-shrink-0">
          <SegmentedControl
            label="Browse view mode"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { id: "list", label: "List", icon: "format_list_bulleted" },
              { id: "map", label: "Map", icon: "map" },
            ]}
          />
        </div>
      </div>

      {/* Status Chips + Clear All */}
      <div className="px-4 sm:px-6 py-1.5 min-w-0">
        <FilterChips
          label="Status:"
          options={statusOptions}
          value={activeStatus}
          onChange={setActiveStatus}
          onClearAll={hasActiveFilters ? onClearAll : null}
        />
      </div>

      {/* Campus Zone Chips */}
      <div className="px-4 sm:px-6 py-1 min-w-0">
        <FilterChips
          label="Zone:"
          options={ZONES}
          value={activeZone}
          onChange={setActiveZone}
        />
      </div>

      {/* Item Category Chips */}
      <div className="px-4 sm:px-6 pt-1 pb-2.5 min-w-0">
        <FilterChips
          label="Category:"
          options={CATEGORY_OPTIONS}
          value={activeCategory}
          onChange={(cat) => setActiveCategory?.(cat)}
        />
      </div>

      {/* Telemetry Summary Strip */}
      <div className="w-full min-w-0 bg-[#0A1020]/70 border-t border-[#2A3656]/70 px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#9AA8C3] tabular-nums">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#3FD8E8]" aria-hidden="true" />
          <span>
            Showing <strong className="text-[#EAF0FB]">{filteredCount}</strong> of {totalCount} reports
          </span>
        </span>
        <span className="hidden sm:inline text-[#9AA8C3]">
          Click Focus on a card or tap a map pin to sync view
        </span>
      </div>
    </div>
  );
}
