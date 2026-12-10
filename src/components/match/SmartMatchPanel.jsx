import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MapContainer, CircleMarker, Polyline, Popup, TileLayer } from "react-leaflet";
import { useAppData } from "../../context/AppDataContext";
import { useAuth } from "../../context/AuthContext";
import { calculateHaversineDistance, findSmartMatches } from "../../lib/matchService";
import { resolveItemZone, ZONE_CENTROIDS } from "../../lib/locationIntelligenceService";
import { hasValidCoords } from "../../lib/geo";
import { isSecurityOrAdminRole } from "../../lib/roleUtils";
import {
  Button,
  EmptyState,
  MatchPair,
  SegmentedControl,
  Skeleton,
} from "../ui";

const TILE_URL = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

function resolveMapPosition(item) {
  if (item && hasValidCoords(item.latitude, item.longitude)) {
    return {
      coords: [Number(item.latitude), Number(item.longitude)],
      exact: true,
    };
  }
  const zone = resolveItemZone(item);
  return {
    coords: ZONE_CENTROIDS[zone] || ZONE_CENTROIDS.Other,
    exact: false,
  };
}

function MatchDetailMap({ itemA, itemB }) {
  const posA = resolveMapPosition(itemA);
  const posB = resolveMapPosition(itemB);
  const center = [
    (posA.coords[0] + posB.coords[0]) * 0.5,
    (posA.coords[1] + posB.coords[1]) * 0.5,
  ];

  return (
    <div className="h-[190px] w-full rounded-[14px] overflow-hidden border border-[#2A3656] bg-[#0A1020]">
      <MapContainer
        center={center}
        zoom={16}
        scrollWheelZoom={false}
        className="h-full w-full"
        style={{ height: "100%", width: "100%" }}
        attributionControl={false}
      >
        <TileLayer url={TILE_URL} />
        <Polyline
          positions={[posA.coords, posB.coords]}
          pathOptions={{ color: "#3FD8E8", weight: 2.5, dashArray: "6 6" }}
        />
        <CircleMarker
          center={posA.coords}
          radius={7}
          pathOptions={{ color: "#F2A93B", fillColor: "#F2A93B", fillOpacity: 0.9, weight: 2 }}
        >
          <Popup>
            <div className="text-xs text-[#0b1c30]">
              <strong>Lost:</strong> {itemA.name}
              <div>{posA.exact ? "Exact GPS" : `${resolveItemZone(itemA)} zone`}</div>
            </div>
          </Popup>
        </CircleMarker>
        <CircleMarker
          center={posB.coords}
          radius={7}
          pathOptions={{ color: "#3FD8E8", fillColor: "#3FD8E8", fillOpacity: 0.9, weight: 2 }}
        >
          <Popup>
            <div className="text-xs text-[#0b1c30]">
              <strong>Found:</strong> {itemB.name}
              <div>{posB.exact ? "Exact GPS" : `${resolveItemZone(itemB)} zone`}</div>
            </div>
          </Popup>
        </CircleMarker>
      </MapContainer>
    </div>
  );
}

export default function SmartMatchPanel({ limit = null, compact = false }) {
  const { items, dbLoaded } = useAppData();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [filterMode, setFilterMode] = useState("my"); // "my" | "all"
  const [expandedKey, setExpandedKey] = useState("");

  const userId = user?.id;
  const userRole = profile?.role || user?.role || user?.user_metadata?.role;
  const isSecurity = isSecurityOrAdminRole(userRole);

  const matches = useMemo(() => {
    if (!dbLoaded || items.length === 0) return [];
    return findSmartMatches(items, userId, 40);
  }, [items, dbLoaded, userId]);

  const userMatches = useMemo(() => {
    if (!userId) return matches;
    return matches.filter(
      (m) => m.itemA.reportedBy === userId || m.itemB.reportedBy === userId,
    );
  }, [matches, userId]);

  const displayedMatches = useMemo(() => {
    const list = filterMode === "my" && userMatches.length > 0 ? userMatches : matches;
    return limit ? list.slice(0, limit) : list;
  }, [filterMode, userMatches, matches, limit]);

  if (!dbLoaded) {
    return (
      <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-40" />
        </div>
        <Skeleton className="h-28 w-full" />
      </section>
    );
  }

  return (
    <section
      aria-label="Smart Matches"
      className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 sm:p-5 flex flex-col gap-4 min-w-0"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2A3656] pb-3.5 min-w-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-[#3FD8E8] text-[22px]" aria-hidden="true">
              route
            </span>
            <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
              Smart Matches
            </h3>
            {matches.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#3FD8E8]/15 border border-[#3FD8E8]/35 text-[#3FD8E8] text-[12px] font-semibold tabular-nums">
                {matches.length} candidate{matches.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <p className="text-[14px] text-[#9AA8C3] mt-0.5">
            Lost and found pairs scored by category, title, zone, date, and GPS distance.
          </p>
        </div>

        {!compact && (
          <SegmentedControl
            label="Filter match scope"
            value={filterMode}
            onChange={setFilterMode}
            options={[
              { id: "my", label: `My Reports (${userMatches.length})` },
              { id: "all", label: `All Campus (${matches.length})` },
            ]}
          />
        )}
      </div>

      {displayedMatches.length === 0 ? (
        <EmptyState
          icon="pageview"
          title="No strong matches found yet"
          description={
            filterMode === "my" && userMatches.length === 0 && matches.length > 0
              ? "No candidate matches involve your reports yet. Switch to All Campus to review general candidates."
              : "When lost and found reports align on category, location, or timing, Return Path pairs appear here."
          }
          className="border-dashed"
        />
      ) : (
        <div className="flex flex-col gap-4">
          {displayedMatches.map((match, idx) => {
            const matchKey = `${match.itemA.id}-${match.itemB.id}-${idx}`;
            const isExpanded = expandedKey === matchKey;
            const isUserLost = match.itemA.reportedBy === userId;
            const isUserFound = match.itemB.reportedBy === userId;
            const canClaimFoundMatch =
              !isSecurity &&
              isUserLost &&
              !isUserFound &&
              Boolean(match.itemB?.id) &&
              match.itemB._fromDb &&
              match.itemB.status === "Found" &&
              match.itemB.recoveryState !== "handed_over" &&
              match.itemB.recoveryState !== "claim_approved";

            const sameCategory =
              (match.itemA.category || "Other").toLowerCase() ===
              (match.itemB.category || "Other").toLowerCase();
            const zoneA = resolveItemZone(match.itemA);
            const zoneB = resolveItemZone(match.itemB);
            const sameZone = zoneA === zoneB;
            const bothGps =
              hasValidCoords(match.itemA.latitude, match.itemA.longitude) &&
              hasValidCoords(match.itemB.latitude, match.itemB.longitude);
            const gpsMeters = bothGps
              ? Math.round(
                  calculateHaversineDistance(
                    match.itemA.latitude,
                    match.itemA.longitude,
                    match.itemB.latitude,
                    match.itemB.longitude,
                  ) * 1000,
                )
              : null;

            return (
              <div key={matchKey} className="flex flex-col gap-2 min-w-0">
                <MatchPair
                  lostItem={match.itemA}
                  foundItem={match.itemB}
                  matchScore={match.matchScore}
                  strength={match.strength}
                  reasons={match.reasons}
                  footer={
                    <>
                      <span className="text-[13px] text-[#9AA8C3]">
                        {isUserLost
                          ? "Think this found report is yours? File an ownership claim."
                          : "Expand to compare shared fields and campus positions."}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setExpandedKey((prev) => (prev === matchKey ? "" : matchKey))
                          }
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? "Hide comparison" : "Compare & Map"}
                        </Button>
                        <Link
                          to={match.itemB?.id ? `/items/${match.itemB.id}` : "/browse"}
                          className="min-h-[44px] px-3.5 py-2 rounded-[8px] bg-[#1A2440] border border-[#2A3656] hover:border-[#5B93FF]/60 text-[14px] font-semibold text-[#EAF0FB] inline-flex items-center transition-colors"
                        >
                          View item
                        </Link>
                        {canClaimFoundMatch && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() =>
                              navigate(`/claims?itemId=${encodeURIComponent(match.itemB.id)}`)
                            }
                            icon={
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                verified
                              </span>
                            }
                          >
                            This is mine
                          </Button>
                        )}
                      </div>
                    </>
                  }
                />

                {isExpanded && (
                  <div className="rounded-[14px] bg-[#0A1020] border border-[#3FD8E8]/35 p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-2.5 text-[14px]">
                      <p className="font-heading text-[15px] font-semibold text-[#EAF0FB]">
                        Shared attributes
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className={`p-2.5 rounded-[8px] border ${sameCategory ? "bg-[#103A31]/40 border-[#2FBF8A]/40" : "bg-[#121A2E] border-[#2A3656]"}`}>
                          <p className="text-[12px] text-[#9AA8C3]">Category</p>
                          <p className="font-semibold text-[#EAF0FB]">
                            {match.itemA.category} / {match.itemB.category}
                          </p>
                        </div>
                        <div className={`p-2.5 rounded-[8px] border ${sameZone ? "bg-[#103A31]/40 border-[#2FBF8A]/40" : "bg-[#121A2E] border-[#2A3656]"}`}>
                          <p className="text-[12px] text-[#9AA8C3]">Campus Zone</p>
                          <p className="font-semibold text-[#EAF0FB]">
                            {sameZone ? zoneA : `${zoneA} ↔ ${zoneB}`}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-[8px] bg-[#121A2E] border border-[#2A3656]">
                          <p className="text-[12px] text-[#9AA8C3]">Dates</p>
                          <p className="font-semibold text-[#EAF0FB]">
                            {match.itemA.date || "—"} ↔ {match.itemB.date || "—"}
                          </p>
                        </div>
                        <div className={`p-2.5 rounded-[8px] border ${gpsMeters !== null && gpsMeters <= 500 ? "bg-[#103A31]/40 border-[#2FBF8A]/40" : "bg-[#121A2E] border-[#2A3656]"}`}>
                          <p className="text-[12px] text-[#9AA8C3]">GPS Distance</p>
                          <p className="font-semibold text-[#EAF0FB] tabular-nums">
                            {gpsMeters !== null ? `${gpsMeters}m apart` : "Zone approximation"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <MatchDetailMap itemA={match.itemA} itemB={match.itemB} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
