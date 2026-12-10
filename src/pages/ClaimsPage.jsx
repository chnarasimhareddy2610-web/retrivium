import { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useAppData } from "../context/AppDataContext";
import { isSecurityOrAdminRole } from "../lib/roleUtils";
import {
  fetchMyClaims,
  fetchAllClaimsForSecurity,
  createClaim,
  approveClaim,
  rejectClaim,
  normalizeDbClaim,
  getActiveClaimedItemIds,
  getItemClaimEligibility,
  isActiveClaim,
} from "../lib/claimService";
import {
  CLAIM_EVIDENCE_MAX_LENGTH,
  CLAIM_EVIDENCE_MIN_LENGTH,
  CLAIM_FEEDBACK_MAX_LENGTH,
  claimEvidenceLength,
  claimEvidenceLengthError,
} from "../lib/claimEvidence";
import { formatApiErrorMessage, getFieldErrors } from "../lib/apiClient";
import ItemImage from "../components/common/ItemImage";
import { useRealtimeRefresh } from "../hooks/useRealtimeRefresh";
import {
  Button,
  ClaimTimeline,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  Skeleton,
  StatusBadge,
  fieldControlClassName,
  useToast,
} from "../components/ui";

const CLAIMS_REALTIME_TABLES = [{ table: "claims" }];

async function loadClaimsData(
  user,
  { setDbClaims, setError, setLoading, isActive, silent = false },
) {
  if (!user?.id) {
    if (isActive()) {
      setDbClaims([]);
      setLoading(false);
    }
    return;
  }
  if (!silent) setLoading(true);
  setError("");
  try {
    const isSecurityOrAdmin = isSecurityOrAdminRole(user.role);
    const rows = isSecurityOrAdmin
      ? await fetchAllClaimsForSecurity()
      : await fetchMyClaims(user.id);
    if (isActive()) setDbClaims(rows.map(normalizeDbClaim));
  } catch (err) {
    console.warn("Error fetching claims:", err.message);
    if (isActive()) {
      setError(formatApiErrorMessage(err, "Failed to load claims from server."));
    }
  } finally {
    if (isActive() && !silent) setLoading(false);
  }
}

export default function ClaimsPage() {
  const { user, profile } = useAuth();
  const { dbItems, dbLoaded, refreshItems } = useAppData();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToast } = useToast();

  const userRole = profile?.role || user?.role || user?.user_metadata?.role;
  const isSecurity = isSecurityOrAdminRole(userRole);
  const requestedItemId = searchParams.get("itemId")?.trim() || "";

  const [dbClaims, setDbClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSelectedItemId, setManualSelectedItemId] = useState("");
  const [dismissedItemId, setDismissedItemId] = useState("");
  const [claimNotes, setClaimNotes] = useState("");
  const [distinguishingFeatures, setDistinguishingFeatures] = useState("");
  const [knownContents, setKnownContents] = useState("");
  const [contextDetails, setContextDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [claimFieldErrors, setClaimFieldErrors] = useState({});
  const [successMsg, setSuccessMsg] = useState("");

  // Security detail/review modal
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewClaim, setReviewClaim] = useState(null);
  const [reviewActionLoading, setReviewActionLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccessMsg, setReviewSuccessMsg] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionReasonError, setRejectionReasonError] = useState("");
  const [showRejectionInput, setShowRejectionInput] = useState(false);

  // Student view detail modal
  const [viewClaimModalOpen, setViewClaimModalOpen] = useState(false);
  const [viewClaim, setViewClaim] = useState(null);

  const activeClaimedItemIds = useMemo(
    () => getActiveClaimedItemIds(dbClaims),
    [dbClaims],
  );

  const claimableFoundItems = useMemo(
    () =>
      dbItems.filter(
        (item) =>
          getItemClaimEligibility(item, {
            userId: user?.id,
            isSecurity,
            activeClaimedItemIds,
          }).eligible,
      ),
    [dbItems, user?.id, isSecurity, activeClaimedItemIds],
  );

  const itemRecoveryById = useMemo(() => {
    const map = new Map();
    dbItems.forEach((it) => {
      if (it?.id) map.set(String(it.id), it.recoveryState || null);
    });
    return map;
  }, [dbItems]);

  const clearItemIdParam = useCallback(() => {
    setSearchParams(
      (prev) => {
        if (!prev.has("itemId")) return prev;
        const next = new URLSearchParams(prev);
        next.delete("itemId");
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const deepLinkState = useMemo(() => {
    if (!requestedItemId || dismissedItemId === requestedItemId) {
      return { status: "none", item: null, message: "" };
    }
    if (!dbLoaded || loading) {
      return { status: "loading", item: null, message: "" };
    }

    const targetItem = dbItems.find((item) => String(item.id) === requestedItemId) || null;
    const eligibility = getItemClaimEligibility(targetItem, {
      userId: user?.id,
      isSecurity,
      activeClaimedItemIds,
    });

    if (eligibility.status === "already_claimed") {
      const existingClaim = dbClaims.find(
        (claim) => String(claim?.itemId) === String(targetItem?.id) && isActiveClaim(claim),
      );
      const statusSuffix = existingClaim?.status ? ` (${existingClaim.status})` : "";
      return {
        status: eligibility.status,
        item: targetItem,
        message: `You already have an active claim${statusSuffix} for this item.`,
      };
    }

    return {
      status: eligibility.status,
      item: eligibility.status === "invalid" ? null : targetItem,
      message: eligibility.message,
    };
  }, [
    requestedItemId,
    dismissedItemId,
    dbLoaded,
    loading,
    isSecurity,
    dbItems,
    dbClaims,
    user?.id,
    activeClaimedItemIds,
  ]);

  const modalOpen =
    !isSecurity && (manualModalOpen || deepLinkState.status === "eligible");

  const isValidManualSelection = Boolean(
    manualSelectedItemId &&
      claimableFoundItems.some((item) => item.id === manualSelectedItemId),
  );
  const selectedItemId = successMsg
    ? manualSelectedItemId
    : isValidManualSelection
    ? manualSelectedItemId
    : deepLinkState.status === "eligible"
    ? requestedItemId
    : claimableFoundItems[0]?.id || "";

  const evidenceLength = claimEvidenceLength({
    notes: claimNotes,
    distinguishingFeatures,
    knownContents,
    contextDetails,
  });

  useEffect(() => {
    let active = true;
    const isActive = () => active;

    loadClaimsData(
      { id: user?.id, role: userRole },
      { setDbClaims, setError, setLoading, isActive },
    );

    return () => {
      active = false;
    };
  }, [user?.id, userRole]);

  const refreshClaimsLive = useCallback(() => {
    let active = true;
    loadClaimsData(
      { id: user?.id, role: userRole },
      { setDbClaims, setError, setLoading, isActive: () => active, silent: true },
    );
    return () => {
      active = false;
    };
  }, [user?.id, userRole]);

  useRealtimeRefresh({
    userId: user?.id,
    channelKey: "claims-page-sync",
    tables: CLAIMS_REALTIME_TABLES,
    onRefresh: refreshClaimsLive,
  });

  const handleDismissDeepLink = () => {
    if (requestedItemId) {
      setDismissedItemId(requestedItemId);
      clearItemIdParam();
    }
  };

  const handleCloseModal = () => {
    setManualModalOpen(false);
    setManualSelectedItemId("");
    setFormError("");
    setClaimFieldErrors({});
    setSuccessMsg("");
    if (requestedItemId) {
      setDismissedItemId(requestedItemId);
      clearItemIdParam();
    }
  };

  const handleOpenModal = () => {
    if (loading || !dbLoaded) return;
    if (requestedItemId) {
      setDismissedItemId("");
      clearItemIdParam();
    }
    setManualModalOpen(true);
    setFormError("");
    setClaimFieldErrors({});
    setSuccessMsg("");
    setClaimNotes("");
    setDistinguishingFeatures("");
    setKnownContents("");
    setContextDetails("");
    if (claimableFoundItems.length > 0) {
      setManualSelectedItemId(claimableFoundItems[0].id);
    } else {
      setManualSelectedItemId("");
    }
  };

  const handleSubmitClaim = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedItemId) {
      setFormError("Please select a found item to claim.");
      return;
    }

    const selectedItem = dbItems.find((item) => String(item.id) === String(selectedItemId)) || null;
    const eligibility = getItemClaimEligibility(selectedItem, {
      userId: user?.id,
      isSecurity,
      activeClaimedItemIds,
    });
    if (!eligibility.eligible) {
      setFormError(eligibility.message || "This item is not eligible for a new claim.");
      return;
    }
    if (!claimNotes.trim() || claimNotes.trim().length < CLAIM_EVIDENCE_MIN_LENGTH) {
      setFormError(
        `Please describe how you can prove ownership (at least ${CLAIM_EVIDENCE_MIN_LENGTH} characters).`,
      );
      return;
    }
    const evidenceError = claimEvidenceLengthError({
      notes: claimNotes,
      distinguishingFeatures,
      knownContents,
      contextDetails,
    });
    if (evidenceError) {
      setFormError(evidenceError);
      return;
    }

    setSubmitting(true);
    setFormError("");
    setClaimFieldErrors({});

    try {
      const newClaimRow = await createClaim({
        itemId: selectedItemId,
        userId: user.id,
        notes: claimNotes,
        distinguishingFeatures,
        knownContents,
        contextDetails,
      });

      const normalized = normalizeDbClaim(newClaimRow);
      setManualModalOpen(true);
      setManualSelectedItemId(selectedItemId);
      if (requestedItemId) {
        setDismissedItemId(requestedItemId);
        clearItemIdParam();
      }
      setDbClaims((prev) => [normalized, ...prev]);
      setSuccessMsg("Claim submitted successfully! Security Desk will review your request.");
      addToast({
        title: "Claim submitted",
        description: `Security Desk will review your ownership proof for ${normalized.itemName}.`,
        variant: "success",
      });
      setClaimNotes("");
      setDistinguishingFeatures("");
      setKnownContents("");
      setContextDetails("");
      window.setTimeout(() => {
        setManualModalOpen(false);
        setManualSelectedItemId("");
        setSuccessMsg("");
      }, 1800);
    } catch (err) {
      setClaimFieldErrors(getFieldErrors(err));
      setFormError(formatApiErrorMessage(err, "Failed to submit claim. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenReview = (claim) => {
    if (!isSecurity || !claim?._fromDb) return;
    setReviewClaim(claim);
    setReviewError("");
    setReviewSuccessMsg("");
    setRejectionReason("");
    setRejectionReasonError("");
    setShowRejectionInput(false);
    setReviewModalOpen(true);
  };

  const handleApproveClaim = async () => {
    if (!isSecurity || !reviewClaim || reviewActionLoading) return;
    setReviewActionLoading(true);
    setReviewError("");
    setRejectionReasonError("");
    try {
      const updatedRow = await approveClaim({
        claimId: reviewClaim.id,
        itemId: reviewClaim.itemId,
        reviewerId: user.id,
      });
      const normalized = normalizeDbClaim(updatedRow);
      setDbClaims((prev) =>
        prev.map((c) => (c.id === reviewClaim.id ? normalized : c)),
      );
      refreshItems();
      setReviewSuccessMsg("Claim APPROVED. Item is ready for handover at the Security Desk.");
      addToast({
        title: "Claim approved",
        description: `${reviewClaim.itemName} is now ready for handover.`,
        variant: "success",
      });
      window.setTimeout(() => {
        setReviewModalOpen(false);
        setReviewClaim(null);
      }, 1400);
    } catch (err) {
      setReviewError(formatApiErrorMessage(err, "Failed to approve claim."));
    } finally {
      setReviewActionLoading(false);
    }
  };

  const handleRejectClaim = async () => {
    if (!isSecurity || !reviewClaim || reviewActionLoading) return;
    if (!showRejectionInput) {
      setShowRejectionInput(true);
      return;
    }
    setReviewActionLoading(true);
    setReviewError("");
    setRejectionReasonError("");
    try {
      const updatedRow = await rejectClaim({
        claimId: reviewClaim.id,
        reviewerId: user.id,
        rejectionReason: rejectionReason.trim(),
      });
      const normalized = normalizeDbClaim(updatedRow);
      setDbClaims((prev) =>
        prev.map((c) => (c.id === reviewClaim.id ? normalized : c)),
      );
      refreshItems();
      setReviewSuccessMsg(
        rejectionReason.trim()
          ? "Claim REJECTED with feedback provided to claimant."
          : "Claim REJECTED. No feedback was provided.",
      );
      addToast({ title: "Claim rejected", variant: "info" });
      window.setTimeout(() => {
        setReviewModalOpen(false);
        setReviewClaim(null);
      }, 1400);
    } catch (err) {
      const fieldErrs = getFieldErrors(err);
      if (fieldErrs.rejectionReason) setRejectionReasonError(fieldErrs.rejectionReason);
      setReviewError(formatApiErrorMessage(err, "Failed to reject claim."));
    } finally {
      setReviewActionLoading(false);
    }
  };

  const displayClaims = dbClaims;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-6 pb-24 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-[#2A3656] pb-5">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#3FD8E8] mb-1">
            {isSecurity ? "Security Verification" : "Ownership Recovery"}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-[28px] sm:text-[32px] font-bold text-[#EAF0FB] leading-tight">
              {isSecurity ? "Security Desk — Claim Reviews" : "My Claims"}
            </h1>
            {isSecurity && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#3FD8E8]/15 border border-[#3FD8E8]/40 text-[#3FD8E8] text-[12px] font-semibold uppercase tracking-wide">
                Staff Mode
              </span>
            )}
          </div>
          <p className="text-[15px] text-[#9AA8C3] mt-1">
            {isSecurity
              ? "Review submitted ownership evidence and advance approved claims for handover."
              : "Track claim verification progress along the Return Path and submit new ownership proof."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSecurity ? (
            <Link to="/security-desk">
              <Button
                variant="cyan"
                size="sm"
                icon={<span className="material-symbols-outlined text-[18px]">shield</span>}
              >
                Open Security Console
              </Button>
            </Link>
          ) : (
            <Button
              variant="primary"
              onClick={handleOpenModal}
              disabled={loading || !dbLoaded}
              icon={<span className="material-symbols-outlined text-[18px]">verified</span>}
            >
              File a Claim
            </Button>
          )}
        </div>
      </div>

      {error && (
        <ErrorState
          title="Unable to load claims"
          message={error}
          onRetry={() => {
            let active = true;
            loadClaimsData(
              { id: user?.id, role: userRole },
              { setDbClaims, setError, setLoading, isActive: () => active },
            );
          }}
        />
      )}

      {deepLinkState.status === "loading" && (
        <div className="p-3.5 rounded-[12px] bg-[#121A2E] border border-[#2A3656] text-[#9AA8C3] text-[14px] flex items-center gap-2.5">
          <div className="w-4 h-4 border-2 border-[#3FD8E8] border-t-transparent rounded-full animate-spin flex-shrink-0" />
          <span>Checking selected item availability…</span>
        </div>
      )}

      {deepLinkState.message && (
        <div
          role="alert"
          className="p-4 rounded-[12px] bg-[#3D1620]/70 border border-[#E5484D]/50 text-[#FECACA] text-[14px] flex items-start justify-between gap-3"
        >
          <div>
            {deepLinkState.item?.name && (
              <p className="font-semibold text-[#EAF0FB] mb-0.5">{deepLinkState.item.name}</p>
            )}
            <p>{deepLinkState.message}</p>
          </div>
          <button
            type="button"
            onClick={handleDismissDeepLink}
            className="min-w-[44px] min-h-[44px] -my-2 -mr-2 flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:text-[#EAF0FB] hover:bg-[#1A2440] flex-shrink-0 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* Claims Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <Skeleton key={k} className="h-56 rounded-[14px]" />
          ))}
        </div>
      ) : displayClaims.length === 0 ? (
        <EmptyState
          icon={isSecurity ? "inbox" : "assignment"}
          title={isSecurity ? "No claims awaiting review" : "You have not filed any claims yet"}
          description={
            isSecurity
              ? "New student claims will appear here for Security verification."
              : "Browse found campus items and click Claim Item if something belongs to you."
          }
          action={
            !isSecurity && (
              <Link to="/browse?status=found">
                <Button variant="primary" size="sm">
                  Browse Found Items
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayClaims.map((claim) => {
            const linkedRecovery = itemRecoveryById.get(String(claim.itemId)) || null;
            return (
              <article
                key={claim.id}
                className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] hover:border-[#5B93FF]/60 p-5 flex flex-col gap-3.5 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <StatusBadge status={claim.rawStatus || claim.status} label={claim.status} />
                    <span className="font-mono text-[12px] text-[#9AA8C3] truncate max-w-[140px] tabular-nums">
                      {claim.id}
                    </span>
                  </div>
                  <span className="text-[12px] font-mono text-[#9AA8C3] flex-shrink-0 tabular-nums">
                    {claim.date}
                  </span>
                </div>

                <div className="flex items-start gap-3">
                  {claim.itemImagePath && (
                    <div className="w-12 h-12 rounded-[8px] bg-[#0A1020] border border-[#2A3656] overflow-hidden flex-shrink-0">
                      <ItemImage
                        imagePath={claim.itemImagePath}
                        alt={claim.itemName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB] truncate">
                      {claim.itemName}
                    </h2>
                    <p className="text-[13px] text-[#9AA8C3] truncate">
                      {claim.itemCategory} · {claim.itemLocation}
                    </p>
                    {isSecurity && claim.claimantName && (
                      <p className="text-[13px] text-[#3FD8E8] font-medium mt-1 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          person
                        </span>
                        Claimant: {claim.claimantName}
                      </p>
                    )}
                  </div>
                </div>

                <p className="text-[14px] text-[#EAF0FB]/90 bg-[#0A1020] border border-[#2A3656] p-3 rounded-[10px] italic line-clamp-2">
                  &ldquo;{claim.notes}&rdquo;
                </p>

                {/* Inline Security feedback next to review status for claimants */}
                {!isSecurity && claim.rawStatus === "rejected" && claim.rejectionFeedback && (
                  <div className="p-3 rounded-[10px] bg-[#3D1620]/60 border border-[#E5484D]/45 flex items-start gap-2">
                    <span className="material-symbols-outlined text-[#E5484D] text-[18px] mt-0.5 flex-shrink-0" aria-hidden="true">
                      feedback
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#E5484D] uppercase tracking-wider">
                        Security Review Feedback
                      </p>
                      <p className="text-[13px] text-[#FECACA] mt-0.5">
                        {claim.rejectionFeedback}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-between items-center gap-2 border-t border-[#2A3656] pt-3.5 mt-auto">
                  <span className="text-[13px] text-[#9AA8C3]">
                    {linkedRecovery === "handed_over"
                      ? "Handed over & resolved"
                      : isSecurity
                      ? claim.status === "Pending"
                        ? "Action required"
                        : `Reviewed${claim.reviewedBy ? " by Security" : ""}`
                      : claim.status === "Approved"
                      ? "Visit Security Desk for handover"
                      : "Security Desk review"}
                  </span>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (isSecurity) {
                        handleOpenReview(claim);
                      } else {
                        setViewClaim(claim);
                        setViewClaimModalOpen(true);
                      }
                    }}
                  >
                    {isSecurity ? "Review Claim" : "Track & Evidence"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Claimant View Claim Details + Return Path Timeline Modal */}
      <Modal
        open={Boolean(viewClaimModalOpen && viewClaim)}
        onClose={() => {
          setViewClaimModalOpen(false);
          setViewClaim(null);
        }}
        title="Claim Verification Details"
        subtitle={viewClaim ? `Claim ID: ${viewClaim.id}` : ""}
        maxWidthClass="max-w-xl"
        footer={
          <Button
            variant="primary"
            onClick={() => {
              setViewClaimModalOpen(false);
              setViewClaim(null);
            }}
          >
            Close
          </Button>
        }
      >
        {viewClaim && (
          <div className="flex flex-col gap-5">
            <div className="flex gap-4 p-3.5 rounded-[12px] bg-[#0A1020] border border-[#2A3656] items-start">
              {viewClaim.itemImagePath && (
                <div className="w-20 h-20 rounded-[10px] overflow-hidden flex-shrink-0 bg-[#121A2E] border border-[#2A3656]">
                  <ItemImage imagePath={viewClaim.itemImagePath} alt={viewClaim.itemName} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB] truncate">
                  {viewClaim.itemName}
                </h3>
                <p className="text-[13px] text-[#9AA8C3] mt-0.5">
                  {viewClaim.itemCategory} · {viewClaim.itemLocation}
                </p>
                <div className="mt-2">
                  <StatusBadge status={viewClaim.rawStatus || viewClaim.status} label={viewClaim.status} />
                </div>
              </div>
            </div>

            <ClaimTimeline
              rawStatus={viewClaim.rawStatus}
              recoveryState={itemRecoveryById.get(String(viewClaim.itemId)) || null}
              rejectionFeedback={viewClaim.rejectionFeedback}
              reviewedAt={viewClaim.reviewedAt}
            />

            <div className="flex flex-col gap-3">
              <h4 className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                Your Submitted Evidence
              </h4>

              <div>
                <p className="text-[12px] text-[#9AA8C3] mb-1">Primary Proof of Ownership</p>
                <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[14px] text-[#EAF0FB] italic">
                  &ldquo;{viewClaim.notes}&rdquo;
                </div>
              </div>

              {viewClaim.distinguishingFeatures && (
                <div>
                  <p className="text-[12px] text-[#9AA8C3] mb-1">Distinguishing Features</p>
                  <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[14px] text-[#EAF0FB]">
                    {viewClaim.distinguishingFeatures}
                  </div>
                </div>
              )}

              {viewClaim.knownContents && (
                <div>
                  <p className="text-[12px] text-[#9AA8C3] mb-1">Known Contents</p>
                  <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[14px] text-[#EAF0FB]">
                    {viewClaim.knownContents}
                  </div>
                </div>
              )}

              {viewClaim.contextDetails && (
                <div>
                  <p className="text-[12px] text-[#9AA8C3] mb-1">When &amp; Where You Last Had It</p>
                  <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[14px] text-[#EAF0FB]">
                    {viewClaim.contextDetails}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Student Claim Submission Modal */}
      <Modal
        open={modalOpen}
        onClose={handleCloseModal}
        title="File Ownership Claim"
        subtitle="Provide specific details so Security Desk can verify ownership."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitClaim} className="flex flex-col gap-4">
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-[10px] bg-[#3D1620]/70 border border-[#E5484D]/50 text-[#FECACA] text-[14px]"
            >
              {formError}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3 rounded-[10px] bg-[#2FBF8A]/15 border border-[#2FBF8A]/45 text-[#2FBF8A] text-[14px]"
            >
              {successMsg}
            </div>
          )}

          <Field id="claim-item-select" label="Select Found Item" error={claimFieldErrors.itemId}>
            {claimableFoundItems.length > 0 ? (
              <select
                id="claim-item-select"
                value={selectedItemId}
                onChange={(e) => {
                  setManualSelectedItemId(e.target.value);
                  setClaimFieldErrors((prev) => (prev.itemId ? { ...prev, itemId: "" } : prev));
                }}
                className={fieldControlClassName(Boolean(claimFieldErrors.itemId))}
              >
                {claimableFoundItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.location})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[14px] text-[#9AA8C3] p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656]">
                No eligible found items available to claim right now. Items you reported, handed-over items, and items you already have an active claim for are excluded.
              </p>
            )}
          </Field>

          <Field
            id="claim-notes"
            label="Proof of Ownership"
            required
            hint="Serial numbers, lock-screen hint, registered account, or verifiable proof."
            error={claimFieldErrors.notes}
            counter={`${claimNotes.trim().length}/${CLAIM_EVIDENCE_MIN_LENGTH} min · ${evidenceLength}/${CLAIM_EVIDENCE_MAX_LENGTH}`}
          >
            <textarea
              id="claim-notes"
              rows="3"
              value={claimNotes}
              onChange={(e) => {
                setClaimNotes(e.target.value);
                setClaimFieldErrors((prev) => (prev.notes ? { ...prev, notes: "" } : prev));
              }}
              placeholder="e.g. Serial number SN-8471-XX, registered account email…"
              className={fieldControlClassName(Boolean(claimFieldErrors.notes))}
              required
              minLength={20}
            />
          </Field>

          <Field
            id="claim-features"
            label="Distinguishing Features"
            hint="Scratches, stickers, colour, case type, or unique marks."
            error={claimFieldErrors.distinguishingFeatures}
          >
            <textarea
              id="claim-features"
              rows="2"
              value={distinguishingFeatures}
              onChange={(e) => {
                setDistinguishingFeatures(e.target.value);
                setClaimFieldErrors((prev) =>
                  prev.distinguishingFeatures ? { ...prev, distinguishingFeatures: "" } : prev,
                );
              }}
              placeholder="e.g. Blue protective sleeve with a worn corner…"
              className={fieldControlClassName(Boolean(claimFieldErrors.distinguishingFeatures))}
            />
          </Field>

          <Field
            id="claim-contents"
            label="Known Contents"
            hint="For bags, wallets, or pouches — list what was inside."
            error={claimFieldErrors.knownContents}
          >
            <textarea
              id="claim-contents"
              rows="2"
              value={knownContents}
              onChange={(e) => {
                setKnownContents(e.target.value);
                setClaimFieldErrors((prev) =>
                  prev.knownContents ? { ...prev, knownContents: "" } : prev,
                );
              }}
              placeholder="e.g. Campus library card, USB drive…"
              className={fieldControlClassName(Boolean(claimFieldErrors.knownContents))}
            />
          </Field>

          <Field
            id="claim-context"
            label="When & Where You Last Had It"
            error={claimFieldErrors.contextDetails}
          >
            <textarea
              id="claim-context"
              rows="2"
              value={contextDetails}
              onChange={(e) => {
                setContextDetails(e.target.value);
                setClaimFieldErrors((prev) =>
                  prev.contextDetails ? { ...prev, contextDetails: "" } : prev,
                );
              }}
              placeholder="e.g. Library 2nd floor study desk around 2 PM…"
              className={fieldControlClassName(Boolean(claimFieldErrors.contextDetails))}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#2A3656]">
            <Button variant="secondary" onClick={handleCloseModal}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={claimableFoundItems.length === 0}
            >
              {submitting ? "Submitting…" : "Submit Claim"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Security Desk Review Modal */}
      <Modal
        open={Boolean(reviewModalOpen && reviewClaim)}
        onClose={() => setReviewModalOpen(false)}
        title="Security Desk — Claim Review"
        subtitle={reviewClaim ? `Claim ID: ${reviewClaim.id}` : ""}
        maxWidthClass="max-w-xl"
      >
        {reviewClaim && (
          <div className="flex flex-col gap-4">
            {reviewError && (
              <div
                role="alert"
                className="p-3 rounded-[10px] bg-[#3D1620]/70 border border-[#E5484D]/50 text-[#FECACA] text-[14px]"
              >
                {reviewError}
              </div>
            )}

            {reviewSuccessMsg && (
              <div
                role="status"
                className="p-3 rounded-[10px] bg-[#2FBF8A]/15 border border-[#2FBF8A]/45 text-[#2FBF8A] text-[14px]"
              >
                {reviewSuccessMsg}
              </div>
            )}

            <div className="flex gap-4 p-3.5 rounded-[12px] bg-[#0A1020] border border-[#2A3656] items-start">
              {reviewClaim.itemImagePath && (
                <div className="w-20 h-20 rounded-[10px] overflow-hidden flex-shrink-0 bg-[#121A2E] border border-[#2A3656]">
                  <ItemImage imagePath={reviewClaim.itemImagePath} alt={reviewClaim.itemName} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                  {reviewClaim.itemName}
                </h3>
                <p className="text-[13px] text-[#9AA8C3] mt-0.5">
                  {reviewClaim.itemCategory} · {reviewClaim.itemLocation}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <StatusBadge status={reviewClaim.itemStatus || "Found"} />
                  <StatusBadge status={reviewClaim.rawStatus || reviewClaim.status} label={reviewClaim.status} />
                </div>
              </div>
            </div>

            <div className="rounded-[12px] bg-[#0A1020] border border-[#2A3656] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                Claimant Profile
              </p>
              <p className="text-[15px] font-semibold text-[#EAF0FB]">{reviewClaim.claimantName}</p>
              {reviewClaim.claimantEmail && (
                <p className="text-[13px] text-[#9AA8C3]">{reviewClaim.claimantEmail}</p>
              )}
              {reviewClaim.claimantPhone && (
                <p className="text-[13px] text-[#9AA8C3]">Phone: {reviewClaim.claimantPhone}</p>
              )}
              {reviewClaim.claimantDept && (
                <p className="text-[13px] text-[#9AA8C3]">Department: {reviewClaim.claimantDept}</p>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                Ownership Evidence
              </p>
              <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[14px] text-[#EAF0FB] italic">
                &ldquo;{reviewClaim.notes}&rdquo;
              </div>

              {reviewClaim.distinguishingFeatures && (
                <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[13px] text-[#EAF0FB]">
                  <span className="text-[#9AA8C3] block text-[11px] uppercase mb-0.5">
                    Distinguishing Features
                  </span>
                  {reviewClaim.distinguishingFeatures}
                </div>
              )}

              {reviewClaim.knownContents && (
                <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[13px] text-[#EAF0FB]">
                  <span className="text-[#9AA8C3] block text-[11px] uppercase mb-0.5">
                    Known Contents
                  </span>
                  {reviewClaim.knownContents}
                </div>
              )}

              {reviewClaim.contextDetails && (
                <div className="p-3 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[13px] text-[#EAF0FB]">
                  <span className="text-[#9AA8C3] block text-[11px] uppercase mb-0.5">
                    Context / Last Seen
                  </span>
                  {reviewClaim.contextDetails}
                </div>
              )}
            </div>

            {showRejectionInput && (
              <Field
                id="claims-rejection-reason"
                label="Rejection Reason / Guidance (Optional)"
                error={rejectionReasonError}
              >
                <textarea
                  id="claims-rejection-reason"
                  rows="2"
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

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#2A3656]">
              <Button variant="secondary" onClick={() => setReviewModalOpen(false)}>
                Close
              </Button>

              {reviewClaim.status !== "Approved" && reviewClaim.status !== "Rejected" ? (
                <>
                  <Button
                    variant="danger"
                    loading={reviewActionLoading && showRejectionInput}
                    disabled={reviewActionLoading}
                    onClick={handleRejectClaim}
                    icon={<span className="material-symbols-outlined text-[18px]">cancel</span>}
                  >
                    {showRejectionInput ? "Confirm Rejection" : "Reject Claim"}
                  </Button>
                  {!showRejectionInput && (
                    <Button
                      variant="primary"
                      loading={reviewActionLoading}
                      onClick={handleApproveClaim}
                      icon={<span className="material-symbols-outlined text-[18px]">check_circle</span>}
                    >
                      Approve &amp; Prepare Handover
                    </Button>
                  )}
                </>
              ) : (
                <span className="text-[13px] text-[#9AA8C3] inline-flex items-center gap-1.5 px-2">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    lock
                  </span>
                  Already {reviewClaim.status.toLowerCase()}
                </span>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
