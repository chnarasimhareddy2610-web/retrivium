import { forwardRef } from "react";

const VARIANT_CLASSES = {
  primary:
    "bg-[#2563EB] text-white border border-transparent hover:bg-[#1D4ED8] shadow-sm shadow-[#2563EB]/25",
  secondary:
    "bg-[#1A2440] text-[#EAF0FB] border border-[#2A3656] hover:bg-[#223055] hover:border-[#5B93FF]/60",
  ghost:
    "bg-transparent text-[#9AA8C3] border border-transparent hover:bg-[#1A2440] hover:text-[#EAF0FB]",
  cyan:
    "bg-[#3FD8E8]/15 text-[#3FD8E8] border border-[#3FD8E8]/40 hover:bg-[#3FD8E8]/25",
  danger:
    "bg-[#E5484D] text-white border border-transparent hover:bg-[#CC393E]",
};

const SIZE_CLASSES = {
  sm: "min-h-[44px] px-3.5 py-2 text-[14px]",
  md: "min-h-[44px] px-4 py-2.5 text-[15px]",
  lg: "min-h-[48px] px-5 py-3 text-[16px]",
};

/**
 * Way Home primary interactive button with default, hover, focus, pressed,
 * disabled, and loading states and 44px minimum touch targets.
 */
const Button = forwardRef(function Button(
  {
    variant = "primary",
    size = "md",
    loading = false,
    disabled = false,
    icon = null,
    children,
    className = "",
    type = "button",
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-[8px] font-semibold transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B93FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A1020] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin flex-shrink-0"
        />
      ) : (
        icon && <span className="inline-flex items-center flex-shrink-0">{icon}</span>
      )}
      <span>{children}</span>
    </button>
  );
});

export default Button;
