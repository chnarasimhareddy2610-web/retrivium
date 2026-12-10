const STATUS_STYLES = {
  lost: {
    label: "Lost",
    icon: "search_off",
    classes: "bg-[#F2A93B]/15 text-[#F2A93B] border-[#F2A93B]/35",
  },
  found: {
    label: "Found",
    icon: "where_to_vote",
    classes: "bg-[#3FD8E8]/15 text-[#3FD8E8] border-[#3FD8E8]/35",
  },
  resolved: {
    label: "Resolved",
    icon: "home_pin",
    classes: "bg-[#2FBF8A]/15 text-[#2FBF8A] border-[#2FBF8A]/35",
  },
  at_security: {
    label: "Held by Security",
    icon: "shield",
    classes: "bg-[#1A2440] text-[#9AA8C3] border-[#2A3656]",
  },
  claim_approved: {
    label: "Ready for handover",
    icon: "verified",
    classes: "bg-[#2FBF8A]/15 text-[#2FBF8A] border-[#2FBF8A]/35",
  },
  handed_over: {
    label: "Handed over",
    icon: "handshake",
    classes: "bg-[#2FBF8A]/20 text-[#2FBF8A] border-[#2FBF8A]/45",
  },
  pending: {
    label: "Pending",
    icon: "schedule",
    classes: "bg-[#F2A93B]/15 text-[#F2A93B] border-[#F2A93B]/35",
  },
  under_review: {
    label: "Under Review",
    icon: "manage_search",
    classes: "bg-[#5B93FF]/15 text-[#5B93FF] border-[#5B93FF]/35",
  },
  approved: {
    label: "Approved",
    icon: "check_circle",
    classes: "bg-[#2FBF8A]/15 text-[#2FBF8A] border-[#2FBF8A]/35",
  },
  rejected: {
    label: "Rejected",
    icon: "cancel",
    classes: "bg-[#E5484D]/15 text-[#E5484D] border-[#E5484D]/35",
  },
};

function normalizeStatusKey(status) {
  const key = String(status || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_");
  return STATUS_STYLES[key] ? key : null;
}

/**
 * Semantic status pill that always pairs an explicit icon and label word
 * alongside color so Lost, Found, and claim stages remain distinct for all users.
 */
export default function StatusBadge({ status, label: customLabel = null, className = "" }) {
  const key = normalizeStatusKey(status);
  const config = key
    ? STATUS_STYLES[key]
    : {
        label: customLabel || String(status || "Unknown"),
        icon: "label",
        classes: "bg-[#1A2440] text-[#9AA8C3] border-[#2A3656]",
      };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[13px] leading-5 font-semibold whitespace-nowrap ${config.classes} ${className}`}
    >
      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
        {config.icon}
      </span>
      <span>{customLabel || config.label}</span>
    </span>
  );
}
