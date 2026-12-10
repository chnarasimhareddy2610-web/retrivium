/**
 * Styled glass-framed map container wrapping Leaflet views cleanly.
 */
export default function MapPanel({
  title = "",
  subtitle = "",
  overlayTopRight = null,
  children,
  className = "",
}) {
  return (
    <section
      className={`rounded-[14px] bg-[#121A2E] border border-[#2A3656] overflow-hidden flex flex-col min-w-0 ${className}`}
    >
      {(title || overlayTopRight) && (
        <div className="px-4 py-3 border-b border-[#2A3656] bg-[#121A2E]/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {title && (
              <h3 className="font-heading text-[16px] font-semibold text-[#EAF0FB]">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-[13px] text-[#9AA8C3]">{subtitle}</p>
            )}
          </div>
          {overlayTopRight && (
            <div className="flex items-center gap-2 flex-shrink-0">{overlayTopRight}</div>
          )}
        </div>
      )}
      <div className="relative flex-1 min-h-[320px] w-full">{children}</div>
    </section>
  );
}
