import { NavLink } from "react-router-dom";

const CORE_NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/browse", label: "Browse", icon: "explore" },
  { to: "/reports", label: "Reports", icon: "description" },
  { to: "/claims", label: "Claims", icon: "verified" },
  { to: "/notifications", label: "Notifications", icon: "notifications" },
  { to: "/profile", label: "Profile", icon: "person" },
];

/**
 * Role-aware sidebar navigation list. Appends Security Desk only when
 * `isSecurity` (security or admin role) is true.
 */
export default function RoleNav({ isSecurity = false, onNavigate = null }) {
  const items = isSecurity
    ? [...CORE_NAV_ITEMS, { to: "/security", label: "Security Desk", icon: "security" }]
    : CORE_NAV_ITEMS;

  return (
    <nav aria-label="Main navigation" className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onNavigate || undefined}
          className={({ isActive }) =>
            `min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-[8px] text-[15px] font-medium transition-[background-color,color,border-color] duration-200 ease-out border ${
              isActive
                ? "bg-[#2563EB] text-white border-[#5B93FF]/60 shadow-sm shadow-[#2563EB]/25"
                : "text-[#9AA8C3] border-transparent hover:bg-[#1A2440] hover:text-[#EAF0FB]"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={`material-symbols-outlined text-[20px] ${
                  isActive ? "text-[#3FD8E8]" : "text-current"
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
