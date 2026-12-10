/**
 * Shared dark-campus input/select/textarea class string for Field controls.
 */
export function fieldControlClassName(hasError = false) {
  return `w-full min-h-[44px] px-3.5 py-2.5 rounded-[8px] bg-[#0A1020] text-[#EAF0FB] placeholder:text-[#7D8CA8] text-[16px] leading-6 border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B93FF] disabled:opacity-50 disabled:cursor-not-allowed ${
    hasError
      ? "border-[#E5484D] focus:border-[#E5484D]"
      : "border-[#2A3656] focus:border-[#5B93FF]"
  }`;
}
