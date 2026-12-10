import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAppData } from "../context/AppDataContext";
import { useAuth } from "../context/AuthContext";
import { isSecurityOrAdminRole } from "../lib/roleUtils";
import { fetchMyClaims, normalizeDbClaim } from "../lib/claimService";
import { getZoneStats } from "../lib/locationIntelligenceService";
import SmartMatchPanel from "../components/match/SmartMatchPanel";
import ItemImage from "../components/common/ItemImage";
import {
  Button,
  EmptyState,
  ErrorState,
  ItemCard,
  MetricTile,
  Skeleton,
  StatusBadge,
} from "../components/ui";

function ClaimsCard({ userId, isSecurity }) {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(() => !!userId);
  const [error, setError] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    fetchMyClaims(userId)
      .then((rows) => {
        if (active) {
          setClaims(rows.map(normalizeDbClaim));
          setError(null);
        }
      })
      .catch((e) => {
        if (active) setError(e.message || "Couldn't load claims.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, reloadNonce]);

  const pendingClaims = claims.filter((c) => c.status === "Pending");

  return (
    <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 sm:p-5 flex flex-col gap-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
          Your Claims
        </h3>
        {!loading && claims.length > 0 && (
          <Link
            to="/claims"
            className="text-[13px] font-semibold text-[#5B93FF] hover:underline tabular-nums"
          >
            {claims.length} total →
          </Link>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load claims"
          message={error}
          onRetry={() => {
            setLoading(true);
            setReloadNonce((n) => n + 1);
          }}
        />
      ) : pendingClaims.length === 0 ? (
        <EmptyState
          icon="check_circle"
          title="No pending claims"
          description={
            isSecurity
              ? "Review incoming student claims on the Claims page."
              : "File a claim on a found item to track verification here."
          }
          className="py-6"
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {pendingClaims.slice(0, 4).map((claim) => (
            <Link
              key={claim.id}
              to="/claims"
              className="flex items-start gap-3 p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] hover:border-[#5B93FF]/60 transition-colors min-w-0"
            >
              {claim.itemImagePath && (
                <div className="w-10 h-10 rounded-[8px] bg-[#1A2440] overflow-hidden flex-shrink-0">
                  <ItemImage
                    imagePath={claim.itemImagePath}
                    alt={claim.itemName}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[15px] text-[#EAF0FB] font-semibold truncate">
                    {claim.itemName}
                  </p>
                  <StatusBadge status={claim.rawStatus || "pending"} />
                </div>
                <p className="text-[13px] text-[#9AA8C3] truncate">{claim.itemLocation}</p>
                <p className="text-[12px] text-[#9AA8C3] font-mono tabular-nums">{claim.date}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function CampusNetworkPanel({ items, onOpenZone }) {
  const zoneStats = useMemo(() => getZoneStats(items), [items]);
  const [hoveredZone, setHoveredZone] = useState(null);

  const activeZoneObj =
    zoneStats.find((z) => z.zone === hoveredZone) || zoneStats[0] || null;

  const zonePreviewItems = useMemo(() => {
    if (!activeZoneObj) return [];
    return items
      .filter((item) => (item.zone || "Other") === activeZoneObj.zone)
      .slice(0, 3);
  }, [items, activeZoneObj]);

  return (
    <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 sm:p-5 flex flex-col gap-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
            Campus Zone Network
          </h3>
          <p className="text-[14px] text-[#9AA8C3]">
            Live report activity grouped by campus zone. Select a zone to filter Browse.
          </p>
        </div>
        <Link to="/browse" className="text-[14px] font-semibold text-[#5B93FF] hover:underline">
          Open full map →
        </Link>
      </div>

      {zoneStats.length === 0 ? (
        <EmptyState
          icon="hub"
          title="No active campus zones"
          description="Zone telemetry appears once active Lost or Found reports are submitted."
          className="py-6"
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Interactive Zone Nodes + Accessible Text List */}
          <ul className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {zoneStats.map((stat) => {
              const selected = activeZoneObj?.zone === stat.zone;
              return (
                <li key={stat.zone}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredZone(stat.zone)}
                    onFocus={() => setHoveredZone(stat.zone)}
                    onClick={() => onOpenZone(stat.zone)}
                    className={`w-full min-h-[44px] text-left rounded-[10px] border p-3 transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#1A2440] border-[#3FD8E8]/70"
                        : "bg-[#0A1020] border-[#2A3656] hover:border-[#5B93FF]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[15px] text-[#EAF0FB] truncate">
                        {stat.zone}
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-[#3FD8E8] tabular-nums">
                        {stat.total}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#9AA8C3] mt-1 tabular-nums">
                      {stat.lostCount} Lost · {stat.foundCount} Found
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Hovered/Focused Zone Live Preview */}
          <div className="lg:col-span-5 rounded-[10px] bg-[#0A1020] border border-[#2A3656] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#2A3656] pb-2">
              <span className="text-[14px] font-semibold text-[#EAF0FB]">
                {activeZoneObj?.zone || "Zone"} preview
              </span>
              <span className="text-[12px] text-[#3FD8E8] font-semibold">
                {activeZoneObj?.activityLevel} activity
              </span>
            </div>
            {zonePreviewItems.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {zonePreviewItems.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/items/${item.id}`}
                      className="flex items-center justify-between gap-2 text-[14px] text-[#EAF0FB] hover:text-[#5B93FF] transition-colors"
                    >
                      <span className="truncate">{item.name}</span>
                      <StatusBadge status={item.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-[#9AA8C3]">No active items in this zone.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { currentUser, items, dbLoaded, totalCount, foundCount, lostCount, myReportsCount } =
    useAppData();
  const { user, profile } = useAuth();
  const userId = user?.id || currentUser.id;
  const isSecurity = isSecurityOrAdminRole(profile?.role || user?.role || currentUser.role);

  const recentItems = dbLoaded ? items.slice(0, 5) : [];
  const myItems = useMemo(
    () => (dbLoaded && userId ? items.filter((i) => i.reportedBy === userId).slice(0, 3) : []),
    [dbLoaded, items, userId],
  );

  if (!dbLoaded) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-6 pb-24 flex flex-col gap-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-6 pb-24 min-w-0">
      <div className="flex flex-col gap-6 min-w-0">
        {/* Greeting & Above-the-Fold Urgent Reporting Actions */}
        <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#3FD8E8] uppercase tracking-wider mb-1">
              Campus Recovery Overview
            </p>
            <h1 className="font-heading text-[28px] sm:text-[32px] leading-10 font-semibold text-[#EAF0FB]">
              Welcome back, {currentUser.name.split(" ")[0]}
            </h1>
            <p className="text-[16px] text-[#9AA8C3] mt-1">
              {items.length === 0
                ? "No reports logged yet. Submit a report to begin tracking."
                : `${items.length} active report${items.length === 1 ? "" : "s"} across campus · ${myReportsCount} reported by you.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
            <Button
              variant="primary"
              size="lg"
              onClick={() => navigate("/reports/lost")}
              icon={
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  search_off
                </span>
              }
            >
              Report lost
            </Button>
            <Button
              variant="cyan"
              size="lg"
              onClick={() => navigate("/reports/found")}
              icon={
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  where_to_vote
                </span>
              }
            >
              Report found
            </Button>
          </div>
        </section>

        {/* Real Metric Tiles — Clicking Opens Matching Filtered View */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 min-w-0">
          <MetricTile
            label="Total Reports"
            value={totalCount}
            sublabel="Open Browse"
            icon="inventory_2"
            tone="primary"
            onClick={() => navigate("/browse")}
          />
          <MetricTile
            label="Found Items"
            value={foundCount}
            sublabel="Filter Found"
            icon="where_to_vote"
            tone="cyan"
            onClick={() => navigate("/browse?status=found")}
          />
          <MetricTile
            label="Lost Items"
            value={lostCount}
            sublabel="Filter Lost"
            icon="search_off"
            tone="warning"
            onClick={() => navigate("/browse?status=lost")}
          />
          <MetricTile
            label="My Reports"
            value={myReportsCount}
            sublabel="Open Reports"
            icon="description"
            tone="success"
            onClick={() => navigate("/reports")}
          />
        </div>

        {/* Smart Matches Panel */}
        <SmartMatchPanel limit={3} />

        {/* Real Campus Zone Network Panel */}
        <CampusNetworkPanel
          items={items}
          onOpenZone={(zone) => navigate(`/browse?zone=${encodeURIComponent(zone)}`)}
        />

        {/* Recent Activity, My Reports & Claims */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-w-0">
          <div className="lg:col-span-2 flex flex-col gap-4 min-w-0">
            <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 sm:p-5 flex flex-col gap-4 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                    Recent Activity
                  </h3>
                  <p className="text-[13px] text-[#9AA8C3] font-mono tabular-nums">
                    Newest first · {recentItems.length} shown
                  </p>
                </div>
                <Link
                  to="/browse"
                  className="text-[14px] font-semibold text-[#5B93FF] hover:underline"
                >
                  View all →
                </Link>
              </div>

              {recentItems.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {recentItems.map((item) => (
                    <ItemCard
                      key={item.id}
                      item={item}
                      isOwner={Boolean(userId && item.reportedBy === userId)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon="inbox"
                  title="No reports on campus yet"
                  description="Your submitted lost or found reports will appear here."
                />
              )}
            </div>
          </div>

          <div className="flex flex-col gap-4 min-w-0">
            <ClaimsCard key={userId} userId={userId} isSecurity={isSecurity} />

            {/* My Reports Snapshot */}
            <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 sm:p-5 flex flex-col gap-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                  My Reports
                </h3>
                <Link to="/reports" className="text-[13px] font-semibold text-[#5B93FF] hover:underline">
                  Manage →
                </Link>
              </div>
              {myItems.length === 0 ? (
                <p className="text-[14px] text-[#9AA8C3]">You have not filed any reports yet.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {myItems.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={`/items/${item.id}`}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#0A1020] border border-[#2A3656] hover:border-[#5B93FF]/60 transition-colors"
                      >
                        <span className="text-[14px] font-medium text-[#EAF0FB] truncate">
                          {item.name}
                        </span>
                        <StatusBadge status={item.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
