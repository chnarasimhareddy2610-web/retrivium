import { useState } from "react";
import { hasValidCoords } from "../../lib/geo";

export default function LocationInsights({
  hotspots = [],
  totalActiveCount = 0,
  lostCount = 0,
  foundCount = 0,
  userCoords = null,
  isNearMeActive = false,
  nearMeRadius = 250,
  nearbyCount = 0,
  onActivateNearMe,
  onClearNearMe,
  onChangeRadius,
  geoStatus = "idle", // idle | loading | success | error
  geoError = "",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const topHotspot = hotspots.length > 0 ? hotspots[0] : null;

  return (
    <div className="w-full bg-[#121A2E]/85 border-b border-[#2A3656] transition-all">
      {/* Telemetry Summary Bar / Toggle Header */}
      <div className="px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#9AA8C3]">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="flex items-center gap-1.5 font-semibold text-[#EAF0FB]">
            <span className="w-2 h-2 rounded-full bg-[#2FBF8A]" aria-hidden="true" />
            <span className="tabular-nums">{totalActiveCount} active reports</span>
          </span>
          <span className="text-[#2A3656] hidden sm:inline">•</span>
          <span className="text-[12px] text-[#9AA8C3] tabular-nums truncate">
            {lostCount} Lost, {foundCount} Found
          </span>
          {topHotspot && (
            <>
              <span className="text-[#2A3656] hidden md:inline">•</span>
              <span className="hidden md:flex items-center gap-1 text-[12px] text-[#F2A93B] font-medium">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  local_fire_department
                </span>
                Top Hotspot: <strong className="text-[#EAF0FB]">{topHotspot.zone}</strong> (
                {topHotspot.count})
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isNearMeActive && (
            <span className="px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-[#3FD8E8]/15 border border-[#3FD8E8]/35 text-[#3FD8E8] flex items-center gap-1 tabular-nums">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                near_me
              </span>
              {nearbyCount} within {nearMeRadius}m
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#1A2440] border border-[#2A3656] hover:border-[#5B93FF]/60 text-[#EAF0FB] text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px] text-[#3FD8E8]" aria-hidden="true">
              analytics
            </span>
            <span>{isOpen ? "Hide Insights" : "Location Insights"}</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {isOpen ? "expand_less" : "expand_more"}
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible Location Insights & Near Me Controls */}
      {isOpen && (
        <div className="px-4 sm:px-6 py-4 border-t border-[#2A3656] bg-[#0A1020]/90 flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Top Hotspots Overview Card */}
            <div className="p-3.5 rounded-[12px] bg-[#121A2E] border border-[#2A3656] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-[#9AA8C3]">
                  Campus Hotspot Activity
                </span>
                <span className="text-[11px] text-[#9AA8C3] font-mono tabular-nums">
                  {hotspots.length} active zones
                </span>
              </div>

              {hotspots.length > 0 ? (
                <div className="space-y-1.5 mt-0.5">
                  {hotspots.slice(0, 3).map((spot, idx) => (
                    <div
                      key={spot.zone}
                      className="flex items-center justify-between text-[13px] py-1.5 border-b border-[#2A3656]/70 last:border-b-0"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] text-[#9AA8C3] tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-[#EAF0FB] truncate">
                          {spot.zone}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            spot.activityLevel === "High"
                              ? "bg-[#E5484D]/15 text-[#E5484D]"
                              : spot.activityLevel === "Moderate"
                              ? "bg-[#F2A93B]/15 text-[#F2A93B]"
                              : "bg-[#3FD8E8]/15 text-[#3FD8E8]"
                          }`}
                        >
                          {spot.activityLevel}
                        </span>
                      </div>
                      <span className="text-[12px] font-mono text-[#9AA8C3] tabular-nums flex-shrink-0">
                        {spot.count} ({spot.lostCount}L / {spot.foundCount}F)
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#9AA8C3] italic">
                  No active report hotspots currently.
                </p>
              )}
            </div>

            {/* Near Me Location Filter Card */}
            <div className="p-3.5 rounded-[12px] bg-[#121A2E] border border-[#2A3656] flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-[#9AA8C3] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-[#5B93FF]" aria-hidden="true">
                      my_location
                    </span>
                    Near Me Reports
                  </span>
                  {isNearMeActive && (
                    <span className="text-[11px] font-semibold text-[#3FD8E8]">
                      Active Filter
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#9AA8C3] leading-relaxed">
                  Filter reports within walking distance of your current position. Permission is requested only when you click.
                </p>
              </div>

              {geoError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-[8px] bg-[#3D1620]/70 border border-[#E5484D]/45 text-[#FECACA] text-[12px] flex items-start gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#E5484D] flex-shrink-0" aria-hidden="true">
                    error
                  </span>
                  <span>{geoError}</span>
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#2A3656]">
                {!isNearMeActive ? (
                  <button
                    type="button"
                    onClick={onActivateNearMe}
                    disabled={geoStatus === "loading"}
                    className="min-h-[44px] px-3.5 py-2 bg-[#2563EB] text-white rounded-[8px] text-[13px] font-semibold hover:bg-[#1D4ED8] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {geoStatus === "loading" ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Acquiring position…</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          near_me
                        </span>
                        <span>Find Near Me</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center bg-[#0A1020] border border-[#2A3656] p-1 rounded-[8px] gap-1">
                      {[100, 250, 500].map((rad) => (
                        <button
                          key={rad}
                          type="button"
                          onClick={() => onChangeRadius?.(rad)}
                          className={`min-h-[36px] px-2.5 py-1 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer ${
                            nearMeRadius === rad
                              ? "bg-[#2563EB] text-white"
                              : "text-[#9AA8C3] hover:text-[#EAF0FB]"
                          }`}
                        >
                          {rad}m
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={onClearNearMe}
                      className="min-h-[40px] px-3 py-1.5 border border-[#2A3656] text-[#EAF0FB] rounded-[8px] text-[12px] font-semibold hover:bg-[#1A2440] transition-colors cursor-pointer"
                    >
                      Clear Near Me
                    </button>
                  </div>
                )}

                {isNearMeActive &&
                  userCoords &&
                  hasValidCoords(userCoords.latitude, userCoords.longitude) && (
                    <span className="text-[12px] font-mono text-[#9AA8C3] tabular-nums">
                      ±{userCoords.accuracy ? Math.round(userCoords.accuracy) : 10}m accuracy
                    </span>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
