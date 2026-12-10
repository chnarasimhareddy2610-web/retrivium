import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useAppData } from "../context/AppDataContext";
import { fetchSecurityItems, normalizeDbItem } from "../lib/itemService";
import {
  fetchAllClaimsForSecurity,
  normalizeDbClaim,
  approveClaim,
  rejectClaim,
} from "../lib/claimService";
import { completeHandover } from "../lib/handoverService";
import { formatApiErrorMessage, getFieldErrors } from "../lib/apiClient";
import ItemImage from "../components/common/ItemImage";
import { CLAIM_FEEDBACK_MAX_LENGTH } from "../lib/claimEvidence";
import { CATEGORIES } from "../data/dummyData";
import { isSecurityOrAdminRole } from "../lib/roleUtils";
import { useRealtimeRefresh } from "../hooks/useRealtimeRefresh";
import {
  Button,
  ClaimTimeline,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  ItemCard,
  MetricTile,
  Modal,
  SearchBar,
  Skeleton,
  StatusBadge,
  fieldControlClassName,
  useToast,
} from "../components/ui";

const SECURITY_REALTIME_TABLES = [{ table: "claims" }, { table: "items" }];

const RECOVERY_STAGE_LABELS = {
  at_security: "Held by Security",
  claim_approved: "Ready for Handover",
  handed_over: "Handed Over",
};

export default function SecurityDeskPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const { refreshItems } = useAppData();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const userRole = profile?.role || user?.role || user?.user_metadata?.role;
  const isAuthorized = authLoading ? false : isSecurityOrAdminRole(userRole);

  const [items, setItems] = useState([]);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeTable, setActiveTable] = useState("at_security");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest"); // newest | oldest | name | zone
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedClaimOverride, setSelectedClaimOverride] = useState(null);

  const loadData = useCallback(() => {
    if (!user?.id) return () => {};
    let active = true;
    Promise.all([fetchAllClaimsForSecurity(), fetchSecurityItems()])
      .then(([claimRows, itemRows]) => {
        if (!active) return;
        const mapped = (itemRows || []).map((item) => normalizeDbItem(item));
        setItems(mapped);
        setClaims(claimRows.map(normalizeDbClaim));
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        console.warn("SecurityDesk load error:", err.message);
        setError(formatApiErrorMessage(err, "Unable to load recovery console data. Please refresh."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (authLoading || !user?.id) return;
    return loadData();
  }, [authLoading, user?.id, loadData]);

  useRealtimeRefresh({
    userId: isAuthorized ? user?.id : null,
    channelKey: "security-desk-sync",
    tables: SECURITY_REALTIME_TABLES,
    onRefresh: loadData,
  });

  const findApprovedClaimForItem = useCallback(
    (itemId) => {
      if (!itemId || !Array.isArray(claims)) return null;
      return claims.find((c) => c.itemId === itemId && c.rawStatus === "approved") || null;
    },
    [claims],
  );

  const findActiveClaimForItem = useCallback(
    (itemId) => {
      if (!itemId || !Array.isArray(claims)) return null;
      return (
        claims.find((c) => c.itemId === itemId && c.rawStatus === "approved") ||
        claims.find((c) => c.itemId === itemId && c.rawStatus === "under_review") ||
        claims.find((c) => c.itemId === itemId && c.rawStatus === "pending") ||
        claims.find((c) => c.itemId === itemId) ||
        null
      );
    },
    [claims],
  );

  const claimableForHandover = useCallback(
    (item) => {
      if (!item || item.recoveryState !== "claim_approved") return null;
      return findApprovedClaimForItem(item.id);
    },
    [findApprovedClaimForItem],
  );

  const atSecurityCount = useMemo(
    () => items.filter((i) => i.recoveryState === "at_security").length,
    [items],
  );
  const readyCount = useMemo(
    () => items.filter((item) => item.recoveryState === "claim_approved").length,
    [items],
  );
  const handedOverCount = useMemo(
    () => items.filter((i) => i.recoveryState === "handed_over").length,
    [items],
  );
  const pendingClaimCount = useMemo(
    () => claims.filter((c) => c.rawStatus === "pending").length,
    [claims],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list =
      activeTable === "pending_claims"
        ? claims
            .filter((c) => c.rawStatus === "pending")
            .map((c) => {
              const matchedItem = items.find((i) => i.id === c.itemId) || {
                id: c.itemId,
                name: c.itemName,
                location: c.itemLocation,
                status: c.itemStatus || "Found",
                category: c.itemCategory,
                recoveryState: "at_security",
                image_path: c.itemImagePath,
                date: c.date,
              };
              return { item: matchedItem, claim: c };
            })
        : items
            .filter((item) => {
              if (activeTable === "at_security") return item.recoveryState === "at_security";
              if (activeTable === "claim_approved") return item.recoveryState === "claim_approved";
              if (activeTable === "handed_over") return item.recoveryState === "handed_over";
              return true;
            })
            .map((item) => ({
              item,
              claim: findActiveClaimForItem(item.id),
            }));

    const searched = list.filter(({ item, claim }) => {
      if (categoryFilter !== "All" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name?.toLowerCase().includes(q) ||
        item.location?.toLowerCase().includes(q) ||
        item.tag?.toLowerCase().includes(q) ||
        item.zone?.toLowerCase().includes(q) ||
        claim?.claimantName?.toLowerCase().includes(q)
      );
    });

    const sorted = [...searched];
    sorted.sort((a, b) => {
      if (sortBy === "name") {
        return String(a.item.name || "").localeCompare(String(b.item.name || ""));
      }
      if (sortBy === "zone") {
        return String(a.item.zone || a.item.location || "").localeCompare(
          String(b.item.zone || b.item.location || ""),
        );
      }
      const dateA = new Date(a.item.created_at || a.claim?.createdAt || 0).getTime();
      const dateB = new Date(b.item.created_at || b.claim?.createdAt || 0).getTime();
      return sortBy === "oldest" ? dateA - dateB : dateB - dateA;
    });

    return sorted;
  }, [activeTable, claims, items, searchQuery, categoryFilter, sortBy, findActiveClaimForItem]);

  if (authLoading) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-8 flex flex-col gap-4">
        <Skeleton className="h-12 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((k) => (
            <Skeleton key={k} className="h-24 rounded-[14px]" />
          ))}
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="w-full max-w-4xl mx-auto px-4 md:px-6 py-8 pb-24">
        <EmptyState
          icon="lock"
          title="Access restricted"
          description="The Security Desk is only available to authorized Security Staff and Admin accounts."
          action={
            <Button variant="primary" onClick={() => navigate("/dashboard")}>
              Return to dashboard
            </Button>
          }
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full max-w-4xl mx-auto px-4 md:px-6 py-8 pb-24">
        <ErrorState
          title="Unable to load recovery console"
          message={error}
          onRetry={loadData}
        />
      </div>
    );
  }

  const activeSelectedItem = selectedItem
    ? items.find((i) => i.id === selectedItem.id) || selectedItem
    : null;
  const activeClaim = activeSelectedItem
    ? selectedClaimOverride && selectedClaimOverride.itemId === activeSelectedItem.id
      ? claims.find((c) => c.id === selectedClaimOverride.id) || selectedClaimOverride
      : findActiveClaimForItem(activeSelectedItem.id)
    : null;

  const tabs = [
    { id: "at_security", label: "Held Items", count: atSecurityCount, icon: "shield" },
    { id: "pending_claims", label: "Pending Claims", count: pendingClaimCount, icon: "pending_actions" },
    { id: "claim_approved", label: "Ready for Handover", count: readyCount, icon: "handshake" },
    { id: "handed_over", label: "Handed Over", count: handedOverCount, icon: "check_circle" },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 md:px-6 py-6 pb-24 flex flex-col gap-6">
      {/* Staff Console Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#2A3656] pb-5">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#3FD8E8] mb-1">
            Staff Verification &amp; Handover Console
          </p>
          <h1 className="font-heading text-[28px] sm:text-[32px] font-bold text-[#EAF0FB] leading-tight">
            Security Desk
          </h1>
          <p className="text-[15px] text-[#9AA8C3] mt-1">
            Verify ownership evidence side by side, issue decisions, and confirm physical handovers.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={loadData}
          icon={<span className="material-symbols-outlined text-[18px]">refresh</span>}
        >
          Refresh Queue
        </Button>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricTile
          icon="shield"
          label="Held by Security"
          value={atSecurityCount}
          tone="cyan"
          onClick={() => setActiveTable("at_security")}
        />
        <MetricTile
          icon="pending_actions"
          label="Pending Claims"
          value={pendingClaimCount}
          tone="warning"
          onClick={() => setActiveTable("pending_claims")}
        />
        <MetricTile
          icon="handshake"
          label="Ready for Handover"
          value={readyCount}
          tone="success"
          onClick={() => setActiveTable("claim_approved")}
        />
        <MetricTile
          icon="home_pin"
          label="Handed Over"
          value={handedOverCount}
          tone="blue"
          onClick={() => setActiveTable("handed_over")}
        />
      </div>

      {/* Tabs + Search + Sort + Category Filter */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((tab) => {
            const active = activeTable === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTable(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-[10px] text-[14px] font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#2563EB] text-white border-[#5B93FF]"
                    : "bg-[#121A2E] text-[#9AA8C3] border-[#2A3656] hover:text-[#EAF0FB] hover:bg-[#1A2440]"
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[12px] font-mono tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-[#0A1020] text-[#EAF0FB]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-6">
            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search item, claimant, tag, zone, or location…"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={fieldControlClassName(false)}
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Sort queue"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className={fieldControlClassName(false)}
            >
              <option value="newest">Sort: Newest first</option>
              <option value="oldest">Sort: Oldest first</option>
              <option value="name">Sort: Item name (A–Z)</option>
              <option value="zone">Sort: Campus zone</option>
            </select>
          </div>
        </div>
      </div>

      {/* Queue List (Mobile Cards + Desktop Table) */}
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((k) => (
            <Skeleton key={k} className="h-20 rounded-[14px]" />
          ))}
        </div>
      ) : filteredRows.length === 0 ? (
        <EmptyState
          icon="done_all"
          title="No matching records in this queue"
          description="Try clearing your search filter or switching tabs above."
        />
      ) : (
        <>
          {/* Mobile & Tablet Card Stack */}
          <div className="lg:hidden flex flex-col gap-3">
            {filteredRows.map(({ item, claim }) => (
              <ItemCard
                key={`${item.id}-${claim?.id || "none"}`}
                item={item}
                selected={activeSelectedItem?.id === item.id}
                actions={
                  <div className="flex items-center gap-2">
                    {claim && <StatusBadge status={claim.rawStatus || claim.status} label={claim.status} />}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setSelectedItem(item);
                        setSelectedClaimOverride(claim || null);
                      }}
                    >
                      Inspect
                    </Button>
                  </div>
                }
              />
            ))}
          </div>

          {/* Desktop Sortable Table */}
          <div className="hidden lg:block rounded-[14px] bg-[#121A2E] border border-[#2A3656] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2A3656] bg-[#0A1020]/75">
                    <th className="px-4 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Item
                    </th>
                    <th className="px-4 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Category &amp; Zone
                    </th>
                    <th className="px-4 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Custody Stage
                    </th>
                    <th className="px-4 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Claim / Claimant
                    </th>
                    <th className="px-4 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-4 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A3656]/70">
                  {filteredRows.map(({ item, claim }) => {
                    const isSelected = activeSelectedItem?.id === item.id;
                    return (
                      <tr
                        key={`${item.id}-${claim?.id || "none"}`}
                        className={`transition-colors ${
                          isSelected ? "bg-[#1A2440]" : "hover:bg-[#1A2440]/50"
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-[8px] bg-[#0A1020] border border-[#2A3656] overflow-hidden flex-shrink-0">
                              <ItemImage
                                imagePath={item.image_path}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-heading text-[15px] font-semibold text-[#EAF0FB] truncate max-w-[240px]">
                                {item.name}
                              </p>
                              <p className="text-[12px] font-mono text-[#9AA8C3] truncate max-w-[240px] tabular-nums">
                                {item.tag || item.location}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-[14px] text-[#EAF0FB]">{item.category || "Other"}</p>
                          <p className="text-[12px] text-[#9AA8C3]">{item.zone || item.location}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            status={item.recoveryState || item.status}
                            label={RECOVERY_STAGE_LABELS[item.recoveryState] || item.status}
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          {claim ? (
                            <div className="flex flex-col items-start gap-1">
                              <StatusBadge status={claim.rawStatus || claim.status} label={claim.status} />
                              <span className="text-[13px] text-[#EAF0FB] truncate max-w-[180px]">
                                {claim.claimantName}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[13px] text-[#7D8CA8]">No active claim</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-[13px] text-[#9AA8C3] tabular-nums whitespace-nowrap">
                          {item.date || "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button
                            variant={isSelected ? "cyan" : "secondary"}
                            size="sm"
                            onClick={() => {
                              setSelectedItem(item);
                              setSelectedClaimOverride(claim || null);
                            }}
                          >
                            Review &amp; Act
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Side-by-Side Comparison Review Drawer */}
      <Drawer
        open={Boolean(activeSelectedItem)}
        onClose={() => {
          setSelectedItem(null);
          setSelectedClaimOverride(null);
        }}
        side="right"
        title="Security Verification Drawer"
        widthClass="w-full sm:w-[580px] lg:w-[700px] max-w-[96vw]"
        headerExtra={
          <div className="px-5 py-4 flex items-center justify-between border-b border-[#2A3656] flex-shrink-0">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#3FD8E8]">
                Side-by-Side Verification
              </p>
              <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB] truncate">
                {activeSelectedItem?.name || "Inspect Item"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedItem(null);
                setSelectedClaimOverride(null);
              }}
              aria-label="Close Security Verification Drawer"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:bg-[#1A2440] hover:text-[#EAF0FB] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        }
      >
        {activeSelectedItem && (
          <SecurityReviewDrawerBody
            key={`${activeSelectedItem.id}-${activeClaim?.id || "none"}`}
            item={activeSelectedItem}
            claim={activeClaim}
            handoverClaim={claimableForHandover(activeSelectedItem)}
            reviewerUserId={user?.id}
            onActionSuccess={(title, description) => {
              addToast({ title, description, variant: "success" });
              refreshItems();
              loadData();
            }}
            onSubmitHandover={async (approvedClaim) => {
              await completeHandover({
                itemId: activeSelectedItem.id,
                claimId: approvedClaim.id,
                receiverId: approvedClaim.claimantId,
              });
            }}
          />
        )}
      </Drawer>
    </div>
  );
}

function SecurityReviewDrawerBody({
  item,
  claim,
  handoverClaim,
  reviewerUserId,
  onActionSuccess,
  onSubmitHandover,
}) {
  const [confirmKind, setConfirmKind] = useState(null); // "approve" | "reject" | "handover" | null
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionReasonError, setRejectionReasonError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const activeClaimForHandover =
    handoverClaim || (claim?.rawStatus === "approved" ? claim : null);
  const canReviewClaim =
    claim && (claim.rawStatus === "pending" || claim.rawStatus === "under_review");
  const canCompleteHandover =
    Boolean(activeClaimForHandover?.claimantId) && item.recoveryState !== "handed_over";

  const handleConfirmAction = async () => {
    if (submitting || !confirmKind) return;
    setSubmitting(true);
    setActionError("");
    setRejectionReasonError("");

    try {
      if (confirmKind === "approve") {
        await approveClaim({
          claimId: claim.id,
          itemId: claim.itemId,
          reviewerId: reviewerUserId,
        });
        setActionSuccess("Claim approved. Item is now ready for physical handover.");
        onActionSuccess(
          "Claim approved",
          `${item.name} approved for ${claim.claimantName || "claimant"}.`,
        );
      } else if (confirmKind === "reject") {
        await rejectClaim({
          claimId: claim.id,
          reviewerId: reviewerUserId,
          rejectionReason: rejectionReason.trim(),
        });
        setActionSuccess(
          rejectionReason.trim()
            ? "Claim rejected with feedback sent to claimant."
            : "Claim rejected.",
        );
        setRejectionReason("");
        onActionSuccess(
          "Claim rejected",
          `Decision recorded for ${item.name}.`,
        );
      } else if (confirmKind === "handover") {
        await onSubmitHandover(activeClaimForHandover);
        setActionSuccess("Handover complete. Item marked resolved and handed over.");
        onActionSuccess(
          "Handover completed",
          `${item.name} handed over to ${activeClaimForHandover.claimantName || "claimant"}.`,
        );
      }
      setConfirmKind(null);
    } catch (err) {
      const fieldErrs = getFieldErrors(err);
      if (fieldErrs.rejectionReason) setRejectionReasonError(fieldErrs.rejectionReason);
      setActionError(formatApiErrorMessage(err, "Action failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmTitle =
    confirmKind === "approve"
      ? "Confirm Claim Approval"
      : confirmKind === "reject"
      ? "Confirm Claim Rejection"
      : "Confirm Physical Handover";

  const claimantDisplay =
    activeClaimForHandover?.claimantName || claim?.claimantName || "Claimant";

  return (
    <div className="p-5 flex flex-col gap-5 pb-12">
      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-[10px] bg-[#3D1620]/70 border border-[#E5484D]/50 text-[#FECACA] text-[14px]"
        >
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="p-3.5 rounded-[10px] bg-[#2FBF8A]/15 border border-[#2FBF8A]/45 text-[#2FBF8A] text-[14px]"
        >
          {actionSuccess}
        </div>
      )}

      {/* Side-by-Side Comparison Grid: Item Record vs Claim Evidence */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left: Item Record */}
        <section className="rounded-[12px] bg-[#0A1020] border border-[#2A3656] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#2A3656] pb-2.5">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#9AA8C3]">
              Held Item Record
            </h3>
            <StatusBadge
              status={item.recoveryState || item.status}
              label={RECOVERY_STAGE_LABELS[item.recoveryState] || item.status}
            />
          </div>

          {item.image_path && (
            <div className="w-full h-40 rounded-[10px] overflow-hidden bg-[#121A2E] border border-[#2A3656]">
              <ItemImage
                imagePath={item.image_path}
                alt={item.name}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="space-y-2 text-[13px]">
            <div>
              <p className="text-[#9AA8C3] text-[11px] uppercase">Item Name</p>
              <p className="text-[#EAF0FB] font-semibold text-[15px]">{item.name}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[#9AA8C3] text-[11px] uppercase">Category</p>
                <p className="text-[#EAF0FB]">{item.category || "Other"}</p>
              </div>
              <div>
                <p className="text-[#9AA8C3] text-[11px] uppercase">Report Tag</p>
                <p className="font-mono text-[#EAF0FB] tabular-nums">{item.tag || "—"}</p>
              </div>
            </div>
            <div>
              <p className="text-[#9AA8C3] text-[11px] uppercase">Location &amp; Zone</p>
              <p className="text-[#EAF0FB]">
                {item.location}
                {item.zone ? ` · ${item.zone}` : ""}
              </p>
            </div>
            {item.description && (
              <div>
                <p className="text-[#9AA8C3] text-[11px] uppercase">Report Description</p>
                <p className="text-[#9AA8C3] whitespace-pre-line">{item.description}</p>
              </div>
            )}
          </div>
        </section>

        {/* Right: Claim Evidence & Claimant Profile */}
        <section className="rounded-[12px] bg-[#0A1020] border border-[#2A3656] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#2A3656] pb-2.5">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#9AA8C3]">
              Claimant &amp; Evidence
            </h3>
            {claim && (
              <StatusBadge status={claim.rawStatus || claim.status} label={claim.status} />
            )}
          </div>

          {claim ? (
            <div className="flex flex-col gap-3 text-[13px]">
              <div className="rounded-[8px] bg-[#121A2E] border border-[#2A3656] p-3 space-y-1">
                <p className="font-semibold text-[#EAF0FB] text-[14px]">{claim.claimantName}</p>
                {claim.claimantEmail && <p className="text-[#9AA8C3]">{claim.claimantEmail}</p>}
                {claim.claimantPhone && <p className="text-[#9AA8C3]">Phone: {claim.claimantPhone}</p>}
                {claim.claimantDept && <p className="text-[#9AA8C3]">Dept: {claim.claimantDept}</p>}
              </div>

              <div>
                <p className="text-[#9AA8C3] text-[11px] uppercase mb-1">Primary Proof</p>
                <p className="p-2.5 rounded-[8px] bg-[#121A2E] border border-[#2A3656] text-[#EAF0FB] italic">
                  &ldquo;{claim.notes || "—"}&rdquo;
                </p>
              </div>

              {claim.distinguishingFeatures && (
                <div>
                  <p className="text-[#9AA8C3] text-[11px] uppercase mb-1">Distinguishing Features</p>
                  <p className="p-2.5 rounded-[8px] bg-[#121A2E] border border-[#2A3656] text-[#EAF0FB]">
                    {claim.distinguishingFeatures}
                  </p>
                </div>
              )}

              {claim.knownContents && (
                <div>
                  <p className="text-[#9AA8C3] text-[11px] uppercase mb-1">Known Contents</p>
                  <p className="p-2.5 rounded-[8px] bg-[#121A2E] border border-[#2A3656] text-[#EAF0FB]">
                    {claim.knownContents}
                  </p>
                </div>
              )}

              {claim.contextDetails && (
                <div>
                  <p className="text-[#9AA8C3] text-[11px] uppercase mb-1">Context / Last Seen</p>
                  <p className="p-2.5 rounded-[8px] bg-[#121A2E] border border-[#2A3656] text-[#EAF0FB]">
                    {claim.contextDetails}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-[14px] text-[#9AA8C3] py-6 text-center">
              No ownership claim has been filed for this item yet.
            </p>
          )}
        </section>
      </div>

      {/* Claim Timeline Progress */}
      {claim && (
        <ClaimTimeline
          rawStatus={claim.rawStatus}
          recoveryState={item.recoveryState}
          rejectionFeedback={claim.rejectionFeedback}
          reviewedAt={claim.reviewedAt}
        />
      )}

      {/* Always-visible Action Bar with Explicit Confirmation */}
      {(canReviewClaim || canCompleteHandover) && (
        <div className="rounded-[12px] bg-[#0A1020] border border-[#2A3656] p-4 flex flex-col gap-3">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-[#9AA8C3]">
            Security Desk Actions
          </p>

          <div className="flex flex-wrap gap-2.5">
            {canReviewClaim && (
              <>
                <Button
                  variant="primary"
                  disabled={submitting}
                  onClick={() => {
                    setActionError("");
                    setConfirmKind("approve");
                  }}
                  icon={<span className="material-symbols-outlined text-[18px]">check_circle</span>}
                >
                  Approve Claim
                </Button>
                <Button
                  variant="danger"
                  disabled={submitting}
                  onClick={() => {
                    setActionError("");
                    setConfirmKind("reject");
                  }}
                  icon={<span className="material-symbols-outlined text-[18px]">cancel</span>}
                >
                  Reject Claim
                </Button>
              </>
            )}

            {canCompleteHandover && (
              <Button
                variant="cyan"
                disabled={submitting}
                onClick={() => {
                  setActionError("");
                  setConfirmKind("handover");
                }}
                icon={<span className="material-symbols-outlined text-[18px]">handshake</span>}
              >
                Complete Handover
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal naming item and claimant */}
      <Modal
        open={Boolean(confirmKind)}
        onClose={() => {
          if (!submitting) setConfirmKind(null);
        }}
        title={confirmTitle}
        subtitle={`Item: ${item.name} · Claimant: ${claimantDisplay}`}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() => setConfirmKind(null)}
            >
              Cancel
            </Button>
            <Button
              variant={confirmKind === "reject" ? "danger" : "primary"}
              loading={submitting}
              onClick={handleConfirmAction}
            >
              {confirmKind === "approve"
                ? "Confirm Approval"
                : confirmKind === "reject"
                ? "Confirm Rejection"
                : "Confirm Handover"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {actionError && (
            <div
              role="alert"
              className="p-3 rounded-[10px] bg-[#3D1620]/70 border border-[#E5484D]/50 text-[#FECACA] text-[14px]"
            >
              {actionError}
            </div>
          )}

          <p className="text-[15px] text-[#EAF0FB]">
            {confirmKind === "approve" && (
              <>
                Approve the ownership claim by <strong>{claimantDisplay}</strong> for{" "}
                <strong>{item.name}</strong>? This marks the item as ready for handover.
              </>
            )}
            {confirmKind === "reject" && (
              <>
                Reject the ownership claim by <strong>{claimantDisplay}</strong> for{" "}
                <strong>{item.name}</strong>? Optionally explain why so the claimant understands.
              </>
            )}
            {confirmKind === "handover" && (
              <>
                Confirm that <strong>{item.name}</strong> has been physically handed over to{" "}
                <strong>{claimantDisplay}</strong>? This marks the report resolved and handed over.
              </>
            )}
          </p>

          {confirmKind === "reject" && (
            <Field
              id="drawer-rejection-reason"
              label="Rejection Reason / Guidance (Optional)"
              error={rejectionReasonError}
            >
              <textarea
                id="drawer-rejection-reason"
                rows="3"
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                  if (rejectionReasonError) setRejectionReasonError("");
                }}
                maxLength={CLAIM_FEEDBACK_MAX_LENGTH}
                placeholder="Explain why evidence was insufficient…"
                className={fieldControlClassName(Boolean(rejectionReasonError))}
              />
            </Field>
          )}
        </div>
      </Modal>
    </div>
  );
}
