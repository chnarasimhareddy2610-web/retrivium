import Button from "./Button";

export function Skeleton({ className = "h-5 w-full" }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[8px] bg-[#1A2440] animate-pulse motion-reduce:animate-none ${className}`}
    />
  );
}

export function EmptyState({
  icon = "inbox",
  title,
  description = "",
  action = null,
  className = "",
}) {
  return (
    <div
      className={`rounded-[14px] bg-[#121A2E] border border-[#2A3656] px-6 py-10 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div className="w-12 h-12 rounded-[14px] bg-[#1A2440] border border-[#2A3656] flex items-center justify-center text-[#9AA8C3]">
        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
          {icon}
        </span>
      </div>
      <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">{title}</h3>
      {description && (
        <p className="text-[15px] text-[#9AA8C3] max-w-md">{description}</p>
      )}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load data",
  message,
  onRetry = null,
  retryLabel = "Try again",
  className = "",
}) {
  return (
    <div
      role="alert"
      className={`rounded-[14px] bg-[#3D1620]/60 border border-[#E5484D]/45 px-6 py-8 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div className="w-12 h-12 rounded-[14px] bg-[#E5484D]/15 border border-[#E5484D]/40 flex items-center justify-center text-[#E5484D]">
        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
          error
        </span>
      </div>
      <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">{title}</h3>
      {message && <p className="text-[15px] text-[#FECACA] max-w-md">{message}</p>}
      {onRetry && (
        <Button variant="primary" onClick={onRetry} className="mt-1">
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
