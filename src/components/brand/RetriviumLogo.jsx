import fullLogoSrc from "../../assets/brand/retrivium-logo.png";
import emblemSrc from "../../assets/brand/retrivium-emblem.png";

const FULL_SIZE_CLASSES = {
  sm: "w-11 h-11",
  md: "w-14 h-14",
  lg: "w-16 h-16 sm:w-[72px] sm:h-[72px]",
  xl: "w-20 h-20 sm:w-24 sm:h-24",
};

const EMBLEM_SIZE_CLASSES = {
  xs: "w-7 h-7 rounded-[7px]",
  sm: "w-8 h-8 rounded-[8px]",
  md: "w-10 h-10 rounded-[10px]",
  lg: "w-12 h-12 rounded-[12px]",
};

/**
 * Official Retrivium brand logo using the uploaded circular badge and derived
 * compact emblem without alteration or stretching.
 */
export default function RetriviumLogo({
  variant = "lockup", // "full" | "lockup" | "emblem"
  size = "md",
  subtitle = "",
  className = "",
}) {
  if (variant === "full") {
    return (
      <img
        src={fullLogoSrc}
        alt="Retrivium — Find, Report, Reclaim"
        draggable={false}
        className={`${FULL_SIZE_CLASSES[size] || FULL_SIZE_CLASSES.md} aspect-square object-contain flex-shrink-0 select-none ${className}`}
      />
    );
  }

  if (variant === "emblem") {
    return (
      <img
        src={emblemSrc}
        alt="Retrivium"
        draggable={false}
        className={`${EMBLEM_SIZE_CLASSES[size] || EMBLEM_SIZE_CLASSES.md} aspect-square object-contain flex-shrink-0 select-none ${className}`}
      />
    );
  }

  const textSizeClass =
    size === "sm"
      ? "text-[16px]"
      : size === "lg"
      ? "text-[20px]"
      : "text-[18px]";

  return (
    <span className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      <img
        src={emblemSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${EMBLEM_SIZE_CLASSES[size] || EMBLEM_SIZE_CLASSES.md} aspect-square object-contain flex-shrink-0 select-none`}
      />
      <span className="min-w-0 flex flex-col leading-tight">
        <span
          className={`font-heading ${textSizeClass} font-semibold text-[#EAF0FB] tracking-tight truncate`}
        >
          Retrivium
        </span>
        {subtitle && (
          <span className="text-[11px] text-[#3FD8E8] tracking-wide truncate">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
