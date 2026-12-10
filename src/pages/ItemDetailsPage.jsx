import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MapContainer, CircleMarker, Popup, TileLayer } from "react-leaflet";
import { useAuth } from "../context/AuthContext";
import { useAppData } from "../context/AppDataContext";
import {
  attachItemImage,
  fetchItemById,
  normalizeDbItem,
  removeItemImage,
  updateItem,
} from "../lib/itemService";
import { formatApiErrorMessage, getFieldErrors } from "../lib/apiClient";
import { recoveryLabel } from "../lib/handoverService";
import { isSecurityOrAdminRole } from "../lib/roleUtils";
import { hasValidCoords } from "../lib/geo";
import { ZONE_CENTROIDS } from "../lib/locationIntelligenceService";
import { CATEGORIES, ZONES } from "../data/dummyData";
import { getProfanityError } from "../data/profanity";
import ItemImage from "../components/common/ItemImage";
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  MapPanel,
  Modal,
  Skeleton,
  StatusBadge,
  fieldControlClassName,
  useToast,
} from "../components/ui";

const CAMPUS_ZONES = [...ZONES.filter((z) => z !== "All Campus"), "Other"];
const NAME_MAX_LENGTH = 120;
const LOCATION_MAX_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 2000;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
const TILE_URL = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const TILE_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

function formatDateTime(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ItemDetailsPage() {
  const { id } = useParams();
  const { user, profile } = useAuth();
  const { refreshItems } = useAppData();
  const { addToast } = useToast();

  const userRole = profile?.role || user?.role || user?.user_metadata?.role;
  const isSecurity = isSecurityOrAdminRole(userRole);

  const [reloadNonce, setReloadNonce] = useState(0);
  const [requestState, setRequestState] = useState({
    key: null,
    item: null,
    notFound: false,
    error: "",
  });

  const requestKey = `${id || ""}:${reloadNonce}`;
  const isCurrentRequest = Boolean(id) && requestState.key === requestKey;
  const loading = Boolean(id) && !isCurrentRequest;
  const item = isCurrentRequest ? requestState.item : null;
  const notFound = !id || (isCurrentRequest && requestState.notFound);
  const loadError = isCurrentRequest ? requestState.error : "";

  // Zoom modal + subtle desktop-only tilt (max 4deg)
  const [zoomOpen, setZoomOpen] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  // Edit form state (supported PATCH /api/items/:id fields)
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] = useState("Other");
  const [editLocation, setEditLocation] = useState("");
  const [editZone, setEditZone] = useState("");
  const [clearCoords, setClearCoords] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [editFieldErrors, setEditFieldErrors] = useState({});
  const [editSuccess, setEditSuccess] = useState("");

  // Photo update state (owner-only supported flow)
  const fileInputRef = useRef(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoSuccess, setPhotoSuccess] = useState("");

  const syncFormFromItem = useCallback((normalized) => {
    if (!normalized) return;
    setEditName(normalized.name || "");
    setEditDescription(normalized.description || "");
    setEditCategory(normalized.category || "Other");
    setEditLocation(normalized.location || "");
    setEditZone(normalized.zone || "");
    setClearCoords(false);
  }, []);

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    const key = `${id}:${reloadNonce}`;

    (async () => {
      try {
        const raw = await fetchItemById(id);
        if (!active) return;
        if (!raw) {
          setRequestState({ key, item: null, notFound: true, error: "" });
          return;
        }
        setRequestState({ key, item: normalizeDbItem(raw), notFound: false, error: "" });
      } catch (err) {
        if (!active) return;
        if (err?.status === 404 || err?.code === "INVALID_IDENTIFIER") {
          setRequestState({ key, item: null, notFound: true, error: "" });
        } else {
          setRequestState({
            key,
            item: null,
            notFound: false,
            error: formatApiErrorMessage(err, "Failed to load item details."),
          });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [id, reloadNonce]);

  const isOwner = Boolean(user?.id && item?.reportedBy && item.reportedBy === user.id);
  const canEditDetails = Boolean(item && (isOwner || isSecurity));
  const hasCoords = hasValidCoords(item?.latitude, item?.longitude);
  const zoneCentroid = item?.zone && ZONE_CENTROIDS[item.zone] ? ZONE_CENTROIDS[item.zone] : null;
  const mapCoords = hasCoords
    ? [Number(item.latitude), Number(item.longitude)]
    : zoneCentroid
    ? [zoneCentroid.lat, zoneCentroid.lng]
    : null;

  const handleOpenEdit = () => {
    if (!item) return;
    syncFormFromItem(item);
    setEditError("");
    setEditFieldErrors({});
    setEditSuccess("");
    setEditing(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!item || savingEdit) return;

    const trimmedName = editName.trim();
    const trimmedLocation = editLocation.trim();
    const trimmedDescription = editDescription.trim();
    const localErrors = {};

    if (!trimmedName || trimmedName.length < 2) {
      localErrors.name = "Item name must be at least 2 characters.";
    } else if (trimmedName.length > NAME_MAX_LENGTH) {
      localErrors.name = `Item name must be at most ${NAME_MAX_LENGTH} characters.`;
    } else {
      const prof = getProfanityError(trimmedName);
      if (prof) localErrors.name = prof;
    }

    if (!trimmedLocation || trimmedLocation.length < 2) {
      localErrors.location = "Location must be at least 2 characters.";
    } else if (trimmedLocation.length > LOCATION_MAX_LENGTH) {
      localErrors.location = `Location must be at most ${LOCATION_MAX_LENGTH} characters.`;
    } else {
      const prof = getProfanityError(trimmedLocation);
      if (prof) localErrors.location = prof;
    }

    if (trimmedDescription.length > DESCRIPTION_MAX_LENGTH) {
      localErrors.description = `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters.`;
    }

    if (Object.keys(localErrors).length > 0) {
      setEditFieldErrors(localErrors);
      setEditError("Please fix the highlighted fields.");
      return;
    }

    setSavingEdit(true);
    setEditError("");
    setEditFieldErrors({});
    setEditSuccess("");

    try {
      const updates = {
        name: trimmedName,
        description: trimmedDescription || null,
        category: editCategory,
        location: trimmedLocation,
        zone: editZone || null,
      };

      if (clearCoords && hasCoords) {
        updates.latitude = null;
        updates.longitude = null;
      }

      const updatedRaw = await updateItem(item.id, updates);
      const updatedNormalized = normalizeDbItem({
        ...updatedRaw,
        reporterId: updatedRaw?.reporterId ?? item.reportedBy,
      });
      setRequestState((prev) => ({ ...prev, item: updatedNormalized }));
      syncFormFromItem(updatedNormalized);
      setEditing(false);
      setEditSuccess("Report details updated.");
      addToast({ title: "Report updated", variant: "success" });
      refreshItems();
    } catch (err) {
      setEditFieldErrors(getFieldErrors(err));
      setEditError(formatApiErrorMessage(err, "Failed to update report details."));
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePhotoFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file || !item || !user?.id || photoBusy) return;

    setPhotoError("");
    setPhotoSuccess("");

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setPhotoError("Please select a valid image file (JPEG, PNG, WebP, GIF).");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setPhotoError("File size exceeds 5MB limit. Please select a smaller image.");
      return;
    }

    setPhotoBusy(true);
    try {
      const updatedRaw = await attachItemImage(item.id, file, user.id);
      const updatedNormalized = normalizeDbItem({
        ...updatedRaw,
        reporterId: updatedRaw?.reporterId ?? item.reportedBy,
      });
      setRequestState((prev) => ({ ...prev, item: updatedNormalized }));
      setPhotoSuccess("Item photo updated.");
      addToast({ title: "Photo updated", variant: "success" });
      refreshItems();
    } catch (err) {
      setPhotoError(formatApiErrorMessage(err, "Could not update item photo."));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!item?.imagePublicId || !isOwner || photoBusy) return;

    setPhotoError("");
    setPhotoSuccess("");
    setPhotoBusy(true);

    try {
      await removeItemImage(item.imagePublicId);
      setRequestState((prev) => ({
        ...prev,
        item: prev.item ? { ...prev.item, imagePublicId: null, image_path: null } : prev.item,
      }));
      setPhotoSuccess("Item photo removed.");
      addToast({ title: "Photo removed", variant: "info" });
      refreshItems();
    } catch (err) {
      setPhotoError(formatApiErrorMessage(err, "Could not remove item photo."));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePointerMove = (e) => {
    if (typeof window !== "undefined") {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
      if (window.matchMedia?.("(hover: none)")?.matches) return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-y * 4).toFixed(2)),
      ry: Number((x * 4).toFixed(2)),
    });
  };

  if (loading) {
    return (
      <div className="w-full max-w-5xl mx-auto px-4 md:px-6 py-8 pb-24 flex flex-col gap-5">
        <Skeleton className="h-6 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Skeleton className="h-72 rounded-[14px]" />
          <Skeleton className="h-72 md:col-span-2 rounded-[14px]" />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="w-full max-w-3xl mx-auto px-4 md:px-6 py-8 pb-24">
        <EmptyState
          icon="search_off"
          title="Item not found"
          description="This report does not exist or its identifier is invalid."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/reports">
                <Button variant="secondary" size="sm">My Reports</Button>
              </Link>
              <Link to="/browse">
                <Button variant="primary" size="sm">Browse Campus Reports</Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full max-w-3xl mx-auto px-4 md:px-6 py-8 pb-24">
        <ErrorState
          title="Unable to load item"
          message={loadError}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      </div>
    );
  }

  const stageLabel = recoveryLabel(item.recoveryState);
  const createdFormatted = formatDateTime(item.created_at) || item.date || "—";
  const updatedFormatted = formatDateTime(item.updatedAt);
  const resolvedFormatted = formatDateTime(item.resolvedAt);
  const hasPhoto = Boolean(item.image || item.image_path);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 md:px-6 py-6 pb-24 flex flex-col gap-6">
      {/* Top Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] text-[#5B93FF] hover:text-[#3FD8E8] font-semibold transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            My Reports
          </Link>
          <span className="text-[#2A3656]">/</span>
          <Link
            to="/browse"
            className="inline-flex items-center min-h-[44px] text-[14px] text-[#9AA8C3] hover:text-[#EAF0FB] transition-colors"
          >
            Browse Campus
          </Link>
        </div>

        <div>
          {isOwner ? (
            <span className="px-3 py-1 rounded-full bg-[#2563EB]/20 border border-[#5B93FF]/40 text-[#9FC2FF] text-[12px] font-semibold">
              Your Report
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full bg-[#1A2440] border border-[#2A3656] text-[#9AA8C3] text-[12px] font-medium">
              Reported by another user
            </span>
          )}
        </div>
      </div>

      {/* Main Details Card */}
      <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] overflow-hidden shadow-lg">
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Item Photo with Zoom + Desktop Subtle Tilt */}
          <div className="md:col-span-5 bg-[#0A1020]/70 md:border-r border-b md:border-b-0 border-[#2A3656] p-5 flex flex-col items-center justify-center gap-4">
            <div
              onMouseMove={handlePointerMove}
              onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
              style={{
                transform: `perspective(800px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
              className="relative w-full max-w-[290px] aspect-square rounded-[14px] overflow-hidden bg-[#121A2E] border border-[#2A3656] transition-transform duration-200 ease-out motion-reduce:transform-none group"
            >
              <ItemImage
                image={item.image}
                imagePath={item.image_path}
                alt={item.name}
                className="w-full h-full object-cover"
              />
              {hasPhoto && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Zoom item photo"
                  className="absolute bottom-2.5 right-2.5 min-h-[40px] px-3 py-1.5 rounded-[8px] bg-[#0A1020]/85 backdrop-blur-sm border border-[#2A3656] text-[#EAF0FB] hover:border-[#3FD8E8] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    zoom_in
                  </span>
                  Zoom
                </button>
              )}
            </div>

            {isOwner && (
              <div className="w-full max-w-[290px] flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoFileSelected}
                  className="hidden"
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1"
                    icon={<span className="material-symbols-outlined text-[16px]">add_a_photo</span>}
                  >
                    {photoBusy ? "Working…" : item.imagePublicId ? "Replace Photo" : "Add Photo"}
                  </Button>
                  {item.imagePublicId && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={photoBusy}
                      onClick={handleRemovePhoto}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                {photoError && (
                  <p role="alert" className="text-[13px] text-[#E5484D]">
                    {photoError}
                  </p>
                )}
                {photoSuccess && (
                  <p className="text-[13px] text-[#2FBF8A] font-medium">{photoSuccess}</p>
                )}
              </div>
            )}
          </div>

          {/* Item Metadata */}
          <div className="md:col-span-7 p-5 sm:p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2A3656] pb-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <StatusBadge status={item.status} />
                  <span className="font-mono text-[13px] text-[#9AA8C3] tabular-nums">
                    {item.tag || "—"}
                  </span>
                  {item.recoveryState && <StatusBadge status={item.recoveryState} label={stageLabel} />}
                </div>
                <h1 className="font-heading text-[24px] sm:text-[28px] font-bold text-[#EAF0FB] break-words leading-snug">
                  {item.name}
                </h1>
              </div>

              {canEditDetails && !editing && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleOpenEdit}
                  icon={<span className="material-symbols-outlined text-[16px]">edit</span>}
                >
                  Edit Details
                </Button>
              )}
            </div>

            {editSuccess && (
              <div className="p-3 rounded-[10px] bg-[#2FBF8A]/15 border border-[#2FBF8A]/40 text-[#2FBF8A] text-[14px]">
                {editSuccess}
              </div>
            )}

            <div>
              <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-1">
                Description
              </p>
              <p className="text-[15px] text-[#EAF0FB] whitespace-pre-line leading-relaxed">
                {item.description || "No description provided."}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#2A3656]">
              <div>
                <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                  Category
                </p>
                <p className="text-[15px] text-[#EAF0FB] font-semibold">{item.category || "Other"}</p>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                  Location
                </p>
                <p className="text-[15px] text-[#EAF0FB] font-semibold break-words">
                  {item.location || "—"}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                  Campus Zone
                </p>
                <p className="text-[15px] text-[#EAF0FB]">{item.zone || "Not specified"}</p>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                  Reported Date
                </p>
                <p className="text-[15px] text-[#EAF0FB] tabular-nums">{createdFormatted}</p>
              </div>

              {item.custody && (
                <div>
                  <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                    Custody
                  </p>
                  <p className="text-[15px] text-[#3FD8E8] font-semibold">{item.custody}</p>
                </div>
              )}

              {hasCoords && (
                <div>
                  <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                    Captured GPS
                  </p>
                  <p className="font-mono text-[13px] text-[#EAF0FB] tabular-nums">
                    {Number(item.latitude).toFixed(5)}, {Number(item.longitude).toFixed(5)}
                  </p>
                </div>
              )}

              {updatedFormatted && (
                <div>
                  <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                    Last Updated
                  </p>
                  <p className="text-[14px] text-[#9AA8C3] tabular-nums">{updatedFormatted}</p>
                </div>
              )}

              {resolvedFormatted && (
                <div>
                  <p className="text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-0.5">
                    Resolved At
                  </p>
                  <p className="text-[14px] text-[#9AA8C3] tabular-nums">{resolvedFormatted}</p>
                </div>
              )}
            </div>

            {/* Action bar for students viewing an eligible Found item */}
            {!isSecurity &&
              !isOwner &&
              item.status === "Found" &&
              item.recoveryState !== "handed_over" &&
              item.recoveryState !== "claim_approved" && (
                <div className="pt-4 border-t border-[#2A3656] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[14px] text-[#9AA8C3]">
                    Think this found item belongs to you? Submit an ownership claim for Security review.
                  </p>
                  <Link to={`/claims?itemId=${encodeURIComponent(item.id)}`}>
                    <Button
                      variant="primary"
                      icon={<span className="material-symbols-outlined text-[18px]">verified</span>}
                    >
                      Claim Item
                    </Button>
                  </Link>
                </div>
              )}
          </div>
        </div>
      </div>

      {/* Embedded Mini Location Map */}
      {mapCoords && (
        <MapPanel
          title={hasCoords ? "Captured Report Pin" : `${item.zone} Area`}
          subtitle={
            hasCoords
              ? "Exact GPS coordinates recorded when submitted"
              : "Approximate zone centroid (no exact GPS coordinates captured)"
          }
        >
          <div className="h-[220px] w-full">
            <MapContainer
              center={mapCoords}
              zoom={17}
              scrollWheelZoom={false}
              className="w-full h-full"
            >
              <TileLayer url={TILE_URL} attribution={TILE_ATTR} />
              <CircleMarker
                center={mapCoords}
                radius={hasCoords ? 10 : 14}
                pathOptions={{
                  color: "#EAF0FB",
                  weight: 2,
                  fillColor:
                    item.status === "Found"
                      ? "#3FD8E8"
                      : item.status === "Resolved"
                      ? "#2FBF8A"
                      : "#F2A93B",
                  fillOpacity: hasCoords ? 0.9 : 0.45,
                }}
              >
                <Popup>
                  <div className="text-xs font-sans">
                    <strong>{item.name}</strong>
                    <br />
                    {item.location}
                  </div>
                </Popup>
              </CircleMarker>
            </MapContainer>
          </div>
        </MapPanel>
      )}

      {/* Supported PATCH /api/items/:id Edit Form (Owner or Security/Admin) */}
      {canEditDetails && editing && (
        <form
          onSubmit={handleSaveEdit}
          noValidate
          className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 sm:p-6 shadow-lg flex flex-col gap-4"
        >
          <div className="flex items-center justify-between border-b border-[#2A3656] pb-3">
            <div>
              <h2 className="font-heading text-[20px] font-semibold text-[#EAF0FB]">
                Edit Report Details
              </h2>
              <p className="text-[14px] text-[#9AA8C3]">
                Update the descriptive details for this report.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close edit form"
              onClick={() => setEditing(false)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:text-[#EAF0FB] hover:bg-[#1A2440] cursor-pointer"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          {editError && (
            <div
              role="alert"
              className="p-3.5 rounded-[10px] bg-[#3D1620]/70 border border-[#E5484D]/50 text-[#FECACA] text-[14px]"
            >
              {editError}
            </div>
          )}

          <Field
            id="edit-item-name"
            label="Item Name"
            required
            error={editFieldErrors.name}
            counter={`${editName.length}/${NAME_MAX_LENGTH}`}
          >
            <input
              id="edit-item-name"
              type="text"
              value={editName}
              maxLength={NAME_MAX_LENGTH}
              onChange={(e) => {
                setEditName(e.target.value);
                if (editFieldErrors.name) setEditFieldErrors((prev) => ({ ...prev, name: "" }));
              }}
              className={fieldControlClassName(Boolean(editFieldErrors.name))}
            />
          </Field>

          <Field
            id="edit-item-description"
            label="Description (Optional)"
            error={editFieldErrors.description}
            counter={`${editDescription.length}/${DESCRIPTION_MAX_LENGTH}`}
          >
            <textarea
              id="edit-item-description"
              rows="3"
              value={editDescription}
              maxLength={DESCRIPTION_MAX_LENGTH}
              onChange={(e) => {
                setEditDescription(e.target.value);
                if (editFieldErrors.description) {
                  setEditFieldErrors((prev) => ({ ...prev, description: "" }));
                }
              }}
              placeholder="Leave blank to clear description"
              className={fieldControlClassName(Boolean(editFieldErrors.description))}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="edit-item-category" label="Category" error={editFieldErrors.category}>
              <select
                id="edit-item-category"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className={fieldControlClassName(Boolean(editFieldErrors.category))}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>

            <Field id="edit-item-zone" label="Campus Zone (Optional)" error={editFieldErrors.zone}>
              <select
                id="edit-item-zone"
                value={editZone}
                onChange={(e) => setEditZone(e.target.value)}
                className={fieldControlClassName(Boolean(editFieldErrors.zone))}
              >
                <option value="">No zone (free-text location only)</option>
                {CAMPUS_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            id="edit-item-location"
            label="Location"
            required
            error={editFieldErrors.location}
            counter={`${editLocation.length}/${LOCATION_MAX_LENGTH}`}
          >
            <input
              id="edit-item-location"
              type="text"
              value={editLocation}
              maxLength={LOCATION_MAX_LENGTH}
              onChange={(e) => {
                setEditLocation(e.target.value);
                if (editFieldErrors.location) {
                  setEditFieldErrors((prev) => ({ ...prev, location: "" }));
                }
              }}
              className={fieldControlClassName(Boolean(editFieldErrors.location))}
            />
          </Field>

          {hasCoords && (
            <label className="flex items-center gap-2.5 text-[14px] text-[#9AA8C3] cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={clearCoords}
                onChange={(e) => setClearCoords(e.target.checked)}
                className="w-4 h-4 rounded border-[#2A3656] accent-[#2563EB]"
              />
              Remove captured GPS coordinates ({Number(item.latitude).toFixed(5)},{" "}
              {Number(item.longitude).toFixed(5)})
            </label>
          )}

          <div className="p-3.5 rounded-[10px] bg-[#0A1020] border border-[#2A3656] text-[13px] text-[#9AA8C3]">
            Report deletion and student status or custody changes are not supported through this form. Contact Security Desk for status or handover updates.
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingEdit}>
              {savingEdit ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      )}

      {/* Zoom Modal Lightbox */}
      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={item.name}
        subtitle={`${item.status} · ${item.location}`}
        maxWidthClass="max-w-2xl"
      >
        <div className="w-full max-h-[70vh] rounded-[12px] overflow-hidden bg-[#0A1020] border border-[#2A3656] flex items-center justify-center">
          <ItemImage
            image={item.image}
            imagePath={item.image_path}
            alt={item.name}
            className="w-full max-h-[65vh] object-contain"
          />
        </div>
      </Modal>
    </div>
  );
}
