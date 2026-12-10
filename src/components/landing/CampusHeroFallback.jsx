/**
 * Static night-time campus SVG illustration used as:
 * 1. Suspense fallback while the lazy 3D scene loads
 * 2. Accessible fallback for `prefers-reduced-motion` or unavailable WebGL
 * 3. Calm still campus view on Login / Registration split screen
 */
export default function CampusHeroFallback({
  stage = "recovered",
  still = false,
  className = "",
}) {
  const showPath = stage === "matched" || stage === "recovered";
  const showFound = stage === "recovered";

  return (
    <div
      className={`relative w-full h-full min-h-[300px] rounded-[22px] bg-[#0A1020] border border-[#2A3656] overflow-hidden flex items-center justify-center ${className}`}
    >
      {/* Subtle radial night sky glow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 55% 38%, rgba(63, 216, 232, 0.14) 0%, rgba(37, 99, 235, 0.12) 38%, rgba(10, 16, 32, 0) 75%)",
        }}
      />

      <svg
        viewBox="0 0 640 420"
        className="w-full h-full max-h-[420px] relative z-10 select-none"
        role="img"
        aria-label="Campus recovery map showing Library, Classrooms, Cafeteria, Hostels, and Common Area connected by the Return Path"
      >
        <defs>
          <linearGradient id="whReturnPathGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F2A93B" />
            <stop offset="52%" stopColor="#3FD8E8" />
            <stop offset="100%" stopColor="#2FBF8A" />
          </linearGradient>
          <filter id="whCyanGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Isometric night campus base */}
        <polygon
          points="320,66 568,200 320,348 72,200"
          fill="#121A2E"
          stroke="#2A3656"
          strokeWidth="2"
        />
        {/* Subtle campus grid pathways */}
        <line x1="196" y1="133" x2="444" y2="274" stroke="#1E2B4A" strokeWidth="1.5" />
        <line x1="444" y1="133" x2="196" y2="274" stroke="#1E2B4A" strokeWidth="1.5" />

        {/* Central Library */}
        <g transform="translate(175, 118)">
          <polygon points="0,24 44,4 88,24 44,44" fill="#233258" stroke="#384D7E" />
          <polygon points="0,24 44,44 44,82 0,62" fill="#17223F" stroke="#2A3656" />
          <polygon points="44,44 88,24 88,62 44,82" fill="#1D2B4E" stroke="#2A3656" />
          <text x="44" y="98" textAnchor="middle" fill="#9AA8C3" fontSize="11" fontFamily="Source Sans 3, sans-serif">
            Library
          </text>
        </g>

        {/* Classrooms */}
        <g transform="translate(382, 108)">
          <polygon points="0,22 46,2 92,22 46,42" fill="#263862" stroke="#3D568E" />
          <polygon points="0,22 46,42 46,74 0,54" fill="#17223F" stroke="#2A3656" />
          <polygon points="46,42 92,22 92,54 46,74" fill="#1E2D52" stroke="#2A3656" />
          <text x="46" y="90" textAnchor="middle" fill="#9AA8C3" fontSize="11" fontFamily="Source Sans 3, sans-serif">
            Classrooms
          </text>
        </g>

        {/* Hostels */}
        <g transform="translate(154, 212)">
          <polygon points="0,20 38,4 76,20 38,36" fill="#223154" stroke="#354A7A" />
          <polygon points="0,20 38,36 38,68 0,52" fill="#16203B" stroke="#2A3656" />
          <polygon points="38,36 76,20 76,52 38,68" fill="#1C294A" stroke="#2A3656" />
          <text x="38" y="84" textAnchor="middle" fill="#9AA8C3" fontSize="11" fontFamily="Source Sans 3, sans-serif">
            Hostels
          </text>
        </g>

        {/* Cafeteria */}
        <g transform="translate(278, 232)">
          <polygon points="0,18 44,2 88,18 44,34" fill="#223257" stroke="#374C7D" />
          <polygon points="0,18 44,34 44,58 0,42" fill="#17223F" stroke="#2A3656" />
          <polygon points="44,34 88,18 88,42 44,58" fill="#1D2B4E" stroke="#2A3656" />
          <text x="44" y="74" textAnchor="middle" fill="#9AA8C3" fontSize="11" fontFamily="Source Sans 3, sans-serif">
            Cafeteria
          </text>
        </g>

        {/* Common Area / Security Desk */}
        <g transform="translate(388, 206)">
          <polygon points="0,20 42,4 84,20 42,36" fill="#1A3B48" stroke="#3FD8E8" strokeOpacity="0.45" />
          <polygon points="0,20 42,36 42,64 0,48" fill="#13293A" stroke="#2A3656" />
          <polygon points="42,36 84,20 84,48 42,64" fill="#183346" stroke="#2A3656" />
          <text x="42" y="80" textAnchor="middle" fill="#3FD8E8" fontSize="11" fontWeight="600" fontFamily="Source Sans 3, sans-serif">
            Common Area
          </text>
        </g>

        {/* Return Path Luminous Arc (Classrooms -> Common Area) */}
        <path
          d="M 426 120 Q 315 36 220 132"
          fill="none"
          stroke="#2A3656"
          strokeWidth="2"
          strokeDasharray="5 5"
        />
        {(showPath || still) && (
          <path
            d="M 220 132 Q 332 42 430 218"
            fill="none"
            stroke="url(#whReturnPathGrad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            filter="url(#whCyanGlow)"
          />
        )}

        {/* Lost Pin */}
        <g transform="translate(220, 132)">
          <circle r="14" fill="#F2A93B" fillOpacity="0.22" />
          <circle r="7" fill="#F2A93B" />
          <text x="0" y="-18" textAnchor="middle" fill="#F2A93B" fontSize="11" fontWeight="700" fontFamily="Sora, sans-serif">
            LOST
          </text>
        </g>

        {/* Found / Home Pin */}
        {(showFound || still) && (
          <g transform="translate(430, 218)">
            <circle r="16" fill="#2FBF8A" fillOpacity="0.24" />
            <circle r="7.5" fill="#2FBF8A" />
            <text x="0" y="-20" textAnchor="middle" fill="#2FBF8A" fontSize="11" fontWeight="700" fontFamily="Sora, sans-serif">
              RECOVERED
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
