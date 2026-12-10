import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getProfanityError } from "../data/profanity";
import { hasValidCoords } from "../lib/geo";
import { ZONES } from "../data/dummyData";
import { useAppData } from "../context/AppDataContext";
import { findDuplicateReports } from "../lib/duplicateDetectionService";
import { formatApiErrorMessage, getFieldErrors } from "../lib/apiClient";
import ItemImage from "./common/ItemImage";
import {
  Button,
  Field,
  Modal,
  ReturnPath,
  SegmentedControl,
  StatusBadge,
  fieldControlClassName,
  useToast,
} from "./ui";

// Campus zones a reporter can pick manually as a fallback when they
// decline/omit GPS. Mirrors the DB campus_zone enum (minus the UI-only
// "All Campus" filter value, plus the enum's "Other").
const CAMPUS_ZONES = [...ZONES.filter((z) => z !== "All Campus"), "Other"];
const NAME_MAX_LENGTH = 120;
const LOCATION_MAX_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 2000;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
const CATEGORY_OPTIONS = [
  "Electronics",
  "Documents",
  "Wallet",
  "Keys",
  "Clothing",
  "Accessories",
  "Other",
];

function ReportForm({ onSubmit, addItem, defaultStatus = "Lost" }) {
  const { items } = useAppData();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [zone, setZone] = useState("");
  const [coords, setCoords] = useState(null);
  const [geoStatus, setGeoStatus] = useState("idle"); // idle | loading | success | error
  const [geoError, setGeoError] = useState("");
  const [status, setStatus] = useState(defaultStatus);
  const [prevDefaultStatus, setPrevDefaultStatus] = useState(defaultStatus);

  if (prevDefaultStatus !== defaultStatus) {
    setPrevDefaultStatus(defaultStatus);
    setStatus(defaultStatus);
  }

  const [category, setCategory] = useState("Other");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdReport, setCreatedReport] = useState(null);

  const [nameError, setNameError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [zoneError, setZoneError] = useState("");
  const [categoryStatusError, setCategoryStatusError] = useState("");
  const [imageError, setImageError] = useState("");
  const [dragActive, setDragActive] = useState(false);

  // Duplicate report detection warning modal state
  const [duplicateWarningOpen, setDuplicateWarningOpen] = useState(false);
  const [duplicateCandidates, setDuplicateCandidates] = useState([]);
  const [pendingSubmissionPayload, setPendingSubmissionPayload] = useState(null);

  const imageFileRef = useRef(null);
  const [imageFileName, setImageFileName] = useState("");
  const [imagePreview, setImagePreview] = useState(null);
  const previewRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewRef.current && previewRef.current.startsWith("blob:")) {
        URL.revokeObjectURL(previewRef.current);
      }
    };
  }, []);

  const validateName = (val) => {
    const trimmed = val.trim();
    if (!trimmed) return "Item name is required.";
    if (trimmed.length < 2) return "Item name must be at least 2 characters.";
    if (trimmed.length > NAME_MAX_LENGTH) {
      return `Item name is too long (max ${NAME_MAX_LENGTH} characters).`;
    }
    const profanity = getProfanityError(trimmed);
    if (profanity) return profanity;
    return "";
  };

  const validateDescription = (val) => {
    const trimmed = val.trim();
    if (trimmed.length > DESCRIPTION_MAX_LENGTH) {
      return `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters.`;
    }
    return "";
  };

  const validateLocation = (val) => {
    const trimmed = val.trim();
    if (!trimmed) return "Location is required.";
    if (trimmed.length < 2) return "Location must be at least 2 characters.";
    if (trimmed.length > LOCATION_MAX_LENGTH) {
      return `Location is too long (max ${LOCATION_MAX_LENGTH} characters).`;
    }
    const profanity = getProfanityError(trimmed);
    if (profanity) return profanity;
    return "";
  };

  const handleNameChange = (e) => {
    setName(e.target.value);
    if (nameError) setNameError(validateName(e.target.value));
  };

  const handleDescriptionChange = (e) => {
    setDescription(e.target.value);
    if (descriptionError) setDescriptionError(validateDescription(e.target.value));
  };

  const handleLocationChange = (e) => {
    setLocation(e.target.value);
    if (locationError) setLocationError(validateLocation(e.target.value));
  };

  const handleUseLocation = () => {
    setGeoError("");

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoStatus("error");
      setGeoError("Location is not supported by this browser. Choose a campus zone instead.");
      return;
    }

    setGeoStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos?.coords?.latitude ?? null;
        const lng = pos?.coords?.longitude ?? null;
        const accuracy = pos?.coords?.accuracy ?? null;

        if (!hasValidCoords(lat, lng)) {
          setCoords(null);
          setGeoStatus("error");
          setGeoError("Received invalid coordinates. Try again or choose a campus zone instead.");
          return;
        }

        setCoords({ latitude: lat, longitude: lng, accuracy });
        setGeoStatus("success");
      },
      (err) => {
        setCoords(null);
        setGeoStatus("error");
        const code = err?.code;
        if (code === 1) {
          setGeoError("Location permission denied. You can still submit by choosing a campus zone manually.");
        } else if (code === 2) {
          setGeoError("Your position is unavailable right now. Choose a campus zone instead.");
        } else if (code === 3) {
          setGeoError("Location request timed out. Try again or choose a campus zone instead.");
        } else {
          setGeoError("Could not get your location. You can still submit by choosing a campus zone.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleClearLocation = () => {
    setCoords(null);
    setGeoStatus("idle");
    setGeoError("");
  };

  const acceptImageFile = (file) => {
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setImageError("Please select a valid image file (JPEG, PNG, WebP, GIF).");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setImageError("File size exceeds 5MB limit. Please select a smaller image.");
      return;
    }

    setImageError("");
    if (previewRef.current && previewRef.current.startsWith("blob:")) {
      URL.revokeObjectURL(previewRef.current);
    }

    imageFileRef.current = file;
    setImageFileName(file.name || "");
    const objectUrl = URL.createObjectURL(file);
    previewRef.current = objectUrl;
    setImagePreview(objectUrl);
  };

  const handleImageChange = (e) => {
    acceptImageFile(e.target.files?.[0]);
  };

  const handleRemoveImage = () => {
    if (previewRef.current && previewRef.current.startsWith("blob:")) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
    imageFileRef.current = null;
    setImageFileName("");
    setImagePreview(null);
    setImageError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const resetForm = () => {
    setName("");
    setDescription("");
    setLocation("");
    setZone("");
    setCoords(null);
    setGeoStatus("idle");
    setGeoError("");
    setCategory("Other");
    setStatus(defaultStatus);
    setNameError("");
    setDescriptionError("");
    setLocationError("");
    setZoneError("");
    setCategoryStatusError("");
    setImageError("");
    setSubmitError("");
    if (previewRef.current && previewRef.current.startsWith("blob:")) {
      URL.revokeObjectURL(previewRef.current);
    }
    imageFileRef.current = null;
    previewRef.current = null;
    setImageFileName("");
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const proceedWithSubmission = async (payload) => {
    setSubmitting(true);
    setSubmitError("");
    setDescriptionError("");
    setZoneError("");
    setCategoryStatusError("");
    setDuplicateWarningOpen(false);
    setPendingSubmissionPayload(null);

    try {
      const handler = onSubmit || addItem;
      const saved = await handler(payload);
      const summary = saved || {
        id: null,
        name: payload.name,
        status: payload.status,
        location: payload.location,
        zone: payload.zone,
        category: payload.category,
      };
      resetForm();
      setCreatedReport(summary);
      addToast({
        title: `${summary.status} report published`,
        description: `${summary.name} is now visible across the campus network.`,
        variant: "success",
      });
    } catch (err) {
      const apiFields = getFieldErrors(err);
      if (apiFields.name) setNameError(apiFields.name);
      if (apiFields.description) setDescriptionError(apiFields.description);
      if (apiFields.location) setLocationError(apiFields.location);
      if (apiFields.zone) setZoneError(apiFields.zone);
      if (apiFields.latitude || apiFields.longitude) {
        setGeoError(apiFields.latitude || apiFields.longitude);
      }
      if (apiFields.category || apiFields.status) {
        setCategoryStatusError(apiFields.category || apiFields.status);
      }
      if (apiFields.imagePublicId) setImageError(apiFields.imagePublicId);

      setSubmitError(formatApiErrorMessage(err, "Failed to submit report. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const nErr = validateName(name);
    const dErr = validateDescription(description);
    const lErr = validateLocation(location);
    setNameError(nErr);
    setDescriptionError(dErr);
    setLocationError(lErr);
    if (nErr || dErr || lErr || imageError) return;

    const payload = {
      name: name.trim(),
      location: location.trim(),
      description: description.trim(),
      status,
      category,
      imageFile: imageFileRef.current || null,
      latitude: coords ? coords.latitude : null,
      longitude: coords ? coords.longitude : null,
      zone: zone || null,
    };

    const duplicates = findDuplicateReports(payload, items);
    if (duplicates.length > 0) {
      setDuplicateCandidates(duplicates);
      setPendingSubmissionPayload(payload);
      setDuplicateWarningOpen(true);
      return;
    }

    await proceedWithSubmission(payload);
  };

  const topDuplicate = duplicateCandidates[0]?.existingItem;

  return (
    <div id="reports" className="flex flex-col gap-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#2A3656] pb-5">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#3FD8E8] mb-1">
            Report Intake
          </p>
          <h1 className="font-heading text-[28px] sm:text-[32px] font-bold text-[#EAF0FB] leading-tight">
            Report {status} Item
          </h1>
          <p className="text-[15px] text-[#9AA8C3] mt-1">
            Provide clear details so matching reports and campus staff can connect it back to its owner.
          </p>
        </div>

        <SegmentedControl
          label="Report type"
          value={status}
          onChange={(nextStatus) => {
            setStatus(nextStatus);
            setCreatedReport(null);
            if (categoryStatusError) setCategoryStatusError("");
          }}
          options={[
            { id: "Lost", label: "Lost item", icon: "search_off" },
            { id: "Found", label: "Found item", icon: "where_to_vote" },
          ]}
        />
      </div>

      {/* Confirmation State After Submission */}
      {createdReport && (
        <div
          role="status"
          className="rounded-[14px] bg-[#121A2E] border border-[#2FBF8A]/50 p-5 flex flex-col gap-4 shadow-lg shadow-[#2FBF8A]/5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[10px] bg-[#2FBF8A]/15 border border-[#2FBF8A]/40 flex items-center justify-center text-[#2FBF8A] flex-shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  check_circle
                </span>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                    Report published to campus feed
                  </h2>
                  <StatusBadge status={createdReport.status} />
                </div>
                <p className="text-[14px] text-[#9AA8C3] mt-0.5">
                  <strong className="text-[#EAF0FB]">{createdReport.name}</strong> ·{" "}
                  {createdReport.zone ? `${createdReport.zone} (${createdReport.location})` : createdReport.location}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {createdReport.id && (
                <Link to={`/items/${createdReport.id}`}>
                  <Button variant="primary" size="sm" icon={<span className="material-symbols-outlined text-[16px]">visibility</span>}>
                    View Report
                  </Button>
                </Link>
              )}
              <Link to="/dashboard">
                <Button variant="cyan" size="sm" icon={<span className="material-symbols-outlined text-[16px]">auto_awesome</span>}>
                  Check Smart Matches
                </Button>
              </Link>
              <Link to="/browse">
                <Button variant="secondary" size="sm">
                  Browse Campus
                </Button>
              </Link>
              <Button variant="ghost" size="sm" onClick={() => setCreatedReport(null)}>
                Dismiss
              </Button>
            </div>
          </div>

          <ReturnPath progress={0.45} compact />
        </div>
      )}

      {/* Split Workspace: Form Left + Live Card Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 xl:col-span-8 flex flex-col gap-5"
        >
          {submitError && (
            <div
              role="alert"
              className="p-4 rounded-[14px] bg-[#3D1620]/70 border border-[#E5484D]/50 text-[#FECACA] text-[14px] flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-[20px] text-[#E5484D] flex-shrink-0" aria-hidden="true">
                error
              </span>
              <span>{submitError}</span>
            </div>
          )}

          {/* Section 1: Item Basics */}
          <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2.5 border-b border-[#2A3656] pb-3">
              <span className="w-7 h-7 rounded-[8px] bg-[#2563EB]/20 border border-[#5B93FF]/40 text-[#5B93FF] text-[13px] font-mono font-bold flex items-center justify-center">
                1
              </span>
              <div>
                <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                  Item Basics
                </h2>
                <p className="text-[13px] text-[#9AA8C3]">
                  Clear titles and distinguishing details improve automatic matching.
                </p>
              </div>
            </div>

            <Field
              id="report-item-name"
              label="Item Name"
              required
              error={nameError}
              counter={`${name.length}/${NAME_MAX_LENGTH}`}
            >
              <input
                id="report-item-name"
                className={fieldControlClassName(Boolean(nameError))}
                type="text"
                placeholder="e.g. Matte Black Sony Headphones"
                value={name}
                maxLength={NAME_MAX_LENGTH}
                onChange={handleNameChange}
                onBlur={() => setNameError(validateName(name))}
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="report-item-category" label="Category" error={categoryStatusError}>
                <select
                  id="report-item-category"
                  className={`${fieldControlClassName(false)} cursor-pointer`}
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    if (categoryStatusError) setCategoryStatusError("");
                  }}
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>

              <Field id="report-item-status" label="Report Status">
                <select
                  id="report-item-status"
                  className={`${fieldControlClassName(false)} cursor-pointer`}
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    if (categoryStatusError) setCategoryStatusError("");
                  }}
                >
                  <option value="Lost">Lost</option>
                  <option value="Found">Found</option>
                </select>
              </Field>
            </div>

            <Field
              id="report-item-description"
              label="Description (Optional)"
              hint="Color, stickers, brand, or non-sensitive identifying marks."
              error={descriptionError}
              counter={`${description.length}/${DESCRIPTION_MAX_LENGTH}`}
            >
              <textarea
                id="report-item-description"
                className={`${fieldControlClassName(Boolean(descriptionError))} min-h-[100px] resize-y`}
                placeholder="Provide extra details to help identify the item…"
                value={description}
                maxLength={DESCRIPTION_MAX_LENGTH}
                onChange={handleDescriptionChange}
                onBlur={() => setDescriptionError(validateDescription(description))}
              />
            </Field>
          </section>

          {/* Section 2: Location & GPS */}
          <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2.5 border-b border-[#2A3656] pb-3">
              <span className="w-7 h-7 rounded-[8px] bg-[#3FD8E8]/15 border border-[#3FD8E8]/40 text-[#3FD8E8] text-[13px] font-mono font-bold flex items-center justify-center">
                2
              </span>
              <div>
                <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                  Location &amp; Campus Zone
                </h2>
                <p className="text-[13px] text-[#9AA8C3]">
                  Pin the spot with optional GPS or choose a campus zone fallback.
                </p>
              </div>
            </div>

            <Field
              id="report-item-location"
              label={status === "Found" ? "Found Location" : "Last Seen Location"}
              required
              error={locationError}
              counter={`${location.length}/${LOCATION_MAX_LENGTH}`}
            >
              <input
                id="report-item-location"
                className={fieldControlClassName(Boolean(locationError))}
                type="text"
                placeholder="e.g. Library 2nd Floor Study Tables"
                value={location}
                maxLength={LOCATION_MAX_LENGTH}
                onChange={handleLocationChange}
                onBlur={() => setLocationError(validateLocation(location))}
              />
            </Field>

            <div className="rounded-[12px] bg-[#0A1020] border border-[#2A3656] p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-[14px] font-semibold text-[#EAF0FB]">
                    Campus GPS Pin (Optional)
                  </p>
                  <p className="text-[13px] text-[#9AA8C3]">
                    Captures exact coordinates on the campus map only when you click below.
                  </p>
                </div>

                {geoStatus !== "success" && (
                  <Button
                    variant="cyan"
                    size="sm"
                    loading={geoStatus === "loading"}
                    onClick={handleUseLocation}
                    icon={<span className="material-symbols-outlined text-[18px]">my_location</span>}
                  >
                    {geoStatus === "loading"
                      ? "Locating…"
                      : geoStatus === "error"
                      ? "Retry GPS"
                      : "Use my current location"}
                  </Button>
                )}
              </div>

              {geoStatus === "success" && coords && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-[8px] bg-[#2FBF8A]/10 border border-[#2FBF8A]/40">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-[20px] text-[#2FBF8A]" aria-hidden="true">
                      location_on
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#2FBF8A]">
                        GPS coordinates captured
                      </p>
                      <p className="font-mono text-[12px] text-[#EAF0FB] tabular-nums">
                        {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                        {typeof coords.accuracy === "number" ? ` · ±${Math.round(coords.accuracy)}m` : ""}
                      </p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={handleClearLocation}>
                    Clear GPS
                  </Button>
                </div>
              )}

              {geoError && (
                <p role="alert" className="text-[13px] text-[#E5484D] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    error
                  </span>
                  <span>{geoError}</span>
                </p>
              )}

              <Field
                id="report-item-zone"
                label="Campus Zone (Optional)"
                error={zoneError}
              >
                <select
                  id="report-item-zone"
                  className={`${fieldControlClassName(Boolean(zoneError))} cursor-pointer`}
                  value={zone}
                  onChange={(e) => {
                    setZone(e.target.value);
                    if (zoneError) setZoneError("");
                  }}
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
          </section>

          {/* Section 3: Photo & Submit */}
          <section className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2.5 border-b border-[#2A3656] pb-3">
              <span className="w-7 h-7 rounded-[8px] bg-[#2FBF8A]/15 border border-[#2FBF8A]/40 text-[#2FBF8A] text-[13px] font-mono font-bold flex items-center justify-center">
                3
              </span>
              <div>
                <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                  Photo Attachment (Optional)
                </h2>
                <p className="text-[13px] text-[#9AA8C3]">
                  Drag and drop an image or browse your device (JPG, PNG, WebP, GIF · max 5MB).
                </p>
              </div>
            </div>

            <Field id="report-item-image" label="Item Photo" error={imageError}>
              {!imagePreview ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    acceptImageFile(e.dataTransfer?.files?.[0]);
                  }}
                  className={`rounded-[12px] border-2 border-dashed p-6 text-center transition-colors ${
                    dragActive
                      ? "border-[#3FD8E8] bg-[#3FD8E8]/10"
                      : "border-[#2A3656] bg-[#0A1020] hover:border-[#5B93FF]/70"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[44px] flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[30px] text-[#5B93FF]" aria-hidden="true">
                      add_a_photo
                    </span>
                    <span className="text-[15px] font-semibold text-[#EAF0FB]">
                      Drop an image here or click to browse
                    </span>
                    <span className="text-[13px] text-[#9AA8C3]">
                      Up to 5MB · Stored securely for signed retrieval
                    </span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-[12px] bg-[#0A1020] border border-[#2A3656]">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={imagePreview}
                      alt="Selected preview"
                      className="w-16 h-16 object-cover rounded-[8px] border border-[#2A3656] flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-[#EAF0FB]">Photo attached</p>
                      <p className="text-[13px] text-[#9AA8C3] truncate">
                        {imageFileName || "Preview ready for upload"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Change
                    </Button>
                    <Button variant="danger" size="sm" onClick={handleRemoveImage}>
                      Remove
                    </Button>
                  </div>
                </div>
              )}

              <input
                id="report-item-image"
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />
            </Field>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#2A3656]">
              <p className="text-[13px] text-[#9AA8C3]">
                Offensive language or spam is blocked automatically.
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={submitting}
                icon={<span className="material-symbols-outlined text-[18px]">send</span>}
              >
                {submitting ? "Publishing…" : `Submit ${status} Report`}
              </Button>
            </div>
          </section>
        </form>

        {/* Live Feed Preview Sidebar */}
        <aside className="lg:col-span-5 xl:col-span-4 flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#2A3656] pb-3">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-widest text-[#3FD8E8]">
                  Live Feed Preview
                </p>
                <h2 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                  How it appears on campus
                </h2>
              </div>
              <StatusBadge status={status} />
            </div>

            <div className="rounded-[12px] bg-[#0A1020] border border-[#2A3656] p-4 flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <div className="w-16 h-16 rounded-[10px] bg-[#121A2E] border border-[#2A3656] overflow-hidden flex items-center justify-center flex-shrink-0">
                  {imagePreview ? (
                    <img
                      src={imagePreview}
                      alt="Live report preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[24px] text-[#7D8CA8]" aria-hidden="true">
                      inventory_2
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <StatusBadge status={status} />
                    <span className="px-2 py-0.5 rounded-full bg-[#1A2440] text-[#9AA8C3] text-[12px]">
                      {category}
                    </span>
                  </div>
                  <p className="font-heading text-[16px] font-semibold text-[#EAF0FB] break-words">
                    {name.trim() || "Untitled Item Report"}
                  </p>
                  <p className="text-[13px] text-[#9AA8C3] mt-0.5 break-words">
                    {location.trim() || "Location pending"}
                    {zone ? ` · ${zone}` : ""}
                  </p>
                </div>
              </div>

              {description.trim() && (
                <p className="text-[13px] text-[#9AA8C3] border-t border-[#2A3656] pt-2.5 line-clamp-3">
                  {description.trim()}
                </p>
              )}

              <div className="flex items-center justify-between text-[12px] font-mono text-[#9AA8C3] border-t border-[#2A3656] pt-2.5">
                <span>
                  {coords ? "GPS Pin Attached" : zone ? `Zone: ${zone}` : "Text location only"}
                </span>
                <span>{status === "Found" ? "Ready for claims" : "Open for matches"}</span>
              </div>
            </div>

            <div className="rounded-[12px] bg-[#1A2440]/60 border border-[#2A3656] p-3.5 text-[13px] text-[#9AA8C3] space-y-1.5">
              <p className="font-semibold text-[#EAF0FB]">Next after submitting</p>
              <p>
                {status === "Found"
                  ? "Students who lost a matching item can submit an ownership claim for Security review."
                  : "Retrivium compares your report with found items across campus zones using Smart Matches."}
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Duplicate Report Detection Warning Modal */}
      <Modal
        open={Boolean(duplicateWarningOpen && topDuplicate)}
        onClose={() => setDuplicateWarningOpen(false)}
        title="Possible Duplicate Report"
        subtitle="An existing active report closely resembles your submission."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDuplicateWarningOpen(false);
                if (topDuplicate?.name) {
                  navigate(`/browse?search=${encodeURIComponent(topDuplicate.name)}`);
                } else {
                  navigate("/browse");
                }
              }}
              icon={<span className="material-symbols-outlined text-[18px]">search</span>}
            >
              View Existing Report
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              onClick={() => {
                if (pendingSubmissionPayload) {
                  proceedWithSubmission(pendingSubmissionPayload);
                }
              }}
              icon={<span className="material-symbols-outlined text-[18px]">send</span>}
            >
              Submit Anyway
            </Button>
          </>
        }
      >
        {topDuplicate && (
          <div className="flex flex-col gap-4">
            <div className="rounded-[12px] bg-[#0A1020] border border-[#F2A93B]/40 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-[#F2A93B]/15 text-[#F2A93B] border border-[#F2A93B]/35">
                  {duplicateCandidates[0].score}% Similarity ({duplicateCandidates[0].confidence} Match)
                </span>
                <span className="text-[12px] font-mono text-[#9AA8C3]">
                  {topDuplicate.tag || topDuplicate.id} · {topDuplicate.date || "Active"}
                </span>
              </div>

              <div className="flex gap-3 items-start">
                {topDuplicate.image_path && (
                  <div className="w-16 h-16 rounded-[8px] overflow-hidden flex-shrink-0 bg-[#121A2E] border border-[#2A3656]">
                    <ItemImage imagePath={topDuplicate.image_path} alt={topDuplicate.name} />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <h3 className="font-heading text-[16px] font-semibold text-[#EAF0FB] truncate">
                    {topDuplicate.name}
                  </h3>
                  <p className="text-[14px] text-[#9AA8C3] mt-0.5">
                    {topDuplicate.status} · {topDuplicate.category} ·{" "}
                    {topDuplicate.zone ? `${topDuplicate.zone} (${topDuplicate.location})` : topDuplicate.location}
                  </p>
                  {topDuplicate.description && (
                    <p className="text-[13px] text-[#9AA8C3] mt-1 line-clamp-2 italic">
                      &ldquo;{topDuplicate.description}&rdquo;
                    </p>
                  )}
                </div>
              </div>

              {duplicateCandidates[0].reasons?.length > 0 && (
                <div className="pt-2 border-t border-[#2A3656]">
                  <p className="text-[11px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-1.5">
                    Why this was flagged
                  </p>
                  <ul className="space-y-1">
                    {duplicateCandidates[0].reasons.map((r, i) => (
                      <li key={i} className="flex items-center gap-1.5 text-[13px] text-[#EAF0FB]">
                        <span className="material-symbols-outlined text-[15px] text-[#F2A93B]" aria-hidden="true">
                          check_circle
                        </span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <p className="text-[14px] text-[#9AA8C3]">
              If this report already represents your item, view it directly. Otherwise, proceed to publish your report.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default ReportForm;
