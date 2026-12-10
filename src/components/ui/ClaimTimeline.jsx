import ReturnPath from "./ReturnPath";

/**
 * Claim progress tracker along the Return Path using only real backend
 * claim statuses (`pending`, `under_review`, `approved`, `rejected`) and
 * item recoveryStage (`handed_over`).
 */
export default function ClaimTimeline({
  rawStatus = "pending",
  recoveryState = null,
  rejectionFeedback = null,
  reviewedAt = null,
  className = "",
}) {
  const status = String(rawStatus || "pending").toLowerCase().trim();
  const isRejected = status === "rejected";
  const isApproved = status === "approved";
  const isHandedOver = recoveryState === "handed_over";

  const progress = isHandedOver ? 1 : isApproved ? 0.75 : status === "under_review" ? 0.45 : isRejected ? 0.5 : 0.2;

  const steps = [
    {
      id: "submitted",
      label: "Claim submitted",
      detail: "Evidence recorded for review",
      state: "done",
    },
    {
      id: "review",
      label: "Security review",
      detail: isRejected
        ? "Additional verification needed"
        : isApproved
        ? "Evidence verified"
        : status === "under_review"
        ? "Currently under review"
        : "Waiting for Security Desk",
      state: isRejected ? "error" : isApproved ? "done" : status === "under_review" ? "active" : "upcoming",
      feedback: isRejected ? rejectionFeedback : null,
      timestamp: reviewedAt,
    },
    {
      id: "decision",
      label: isRejected ? "Not approved" : "Claim approved",
      detail: isRejected
        ? "You may submit a new claim with stronger proof"
        : isApproved
        ? "Ready for handover at Security Desk"
        : "Pending decision",
      state: isRejected ? "error" : isApproved ? "done" : "upcoming",
    },
    {
      id: "handover",
      label: "Returned home",
      detail: isHandedOver ? "Handed over and resolved" : "Awaiting handover",
      state: isHandedOver ? "done" : isApproved ? "active" : "upcoming",
    },
  ];

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <ReturnPath compact progress={progress} completed={isHandedOver} />

      <ol className="flex flex-col gap-2.5">
        {steps.map((step) => {
          const icon =
            step.state === "done"
              ? "check_circle"
              : step.state === "error"
              ? "cancel"
              : step.state === "active"
              ? "radio_button_checked"
              : "radio_button_unchecked";

          const colorClass =
            step.state === "done"
              ? "text-[#2FBF8A]"
              : step.state === "error"
              ? "text-[#E5484D]"
              : step.state === "active"
              ? "text-[#3FD8E8]"
              : "text-[#7D8CA8]";

          return (
            <li
              key={step.id}
              className="flex items-start gap-2.5 rounded-[8px] bg-[#0A1020] border border-[#2A3656] px-3 py-2.5"
            >
              <span className={`material-symbols-outlined text-[18px] mt-0.5 flex-shrink-0 ${colorClass}`} aria-hidden="true">
                {icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[14px] font-semibold text-[#EAF0FB]">{step.label}</p>
                  {step.timestamp && (
                    <span className="text-[12px] font-mono text-[#9AA8C3]">
                      {new Date(step.timestamp).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#9AA8C3]">{step.detail}</p>
                {step.feedback && (
                  <p
                    role="note"
                    className="mt-1.5 text-[13px] text-[#FECACA] bg-[#3D1620] border border-[#E5484D]/40 rounded-[8px] px-2.5 py-1.5"
                  >
                    Security Desk feedback: {step.feedback}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
