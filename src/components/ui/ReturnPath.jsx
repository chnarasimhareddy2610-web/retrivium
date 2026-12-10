import { useId } from "react";

/**
 * Luminous Return Path arc motif connecting a Lost origin node to a Found/Home
 * destination node. Respects `prefers-reduced-motion` via CSS classes.
 */
export default function ReturnPath({
  progress = 1,
  completed = false,
  compact = false,
  className = "",
}) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
  const height = compact ? 36 : 54;
  const viewWidth = 280;
  const startX = 18;
  const endX = 262;
  const baselineY = compact ? 28 : 42;
  const peakY = compact ? 6 : 6;
  const pathD = `M ${startX} ${baselineY} Q ${viewWidth * 0.5} ${peakY} ${endX} ${baselineY}`;

  return (
    <div
      aria-hidden="true"
      className={`w-full flex items-center justify-center select-none ${className}`}
    >
      <svg
        viewBox={`0 0 ${viewWidth} ${height}`}
        className="w-full h-auto overflow-visible"
        fill="none"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F2A93B" />
            <stop offset="50%" stopColor="#3FD8E8" />
            <stop offset="100%" stopColor={completed ? "#2FBF8A" : "#3FD8E8"} />
          </linearGradient>
        </defs>

        {/* Subtle guide track */}
        <path
          d={pathD}
          stroke="#2A3656"
          strokeWidth="2"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />

        {/* Luminous Return Path arc */}
        <path
          d={pathD}
          stroke={`url(#${gradId})`}
          strokeWidth="2.5"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - clamped * 100}
          className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
        />

        {/* Lost origin marker */}
        <circle cx={startX} cy={baselineY} r="5" fill="#F2A93B" />
        <circle cx={startX} cy={baselineY} r="9" stroke="#F2A93B" strokeOpacity="0.3" strokeWidth="1.5" />

        {/* Found / Home destination marker */}
        <circle
          cx={endX}
          cy={baselineY}
          r="5"
          fill={completed ? "#2FBF8A" : "#3FD8E8"}
        />
        <circle
          cx={endX}
          cy={baselineY}
          r="9"
          stroke={completed ? "#2FBF8A" : "#3FD8E8"}
          strokeOpacity="0.32"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}
