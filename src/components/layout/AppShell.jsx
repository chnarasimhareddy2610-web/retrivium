import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAuth } from "../../context/AuthContext";
import { isSecurityOrAdminRole } from "../../lib/roleUtils";
import RoleNav from "./RoleNav";
import Drawer from "../ui/Drawer";
import RetriviumLogo from "../brand/RetriviumLogo";

const DEMO_ROLE_OPTIONS = [
  { id: "student", label: "Student" },
  { id: "security", label: "Security" },
  { id: "admin", label: "Admin" },
];

function MobileNavLink({ to, label, icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-[8px] text-[11px] font-medium transition-colors min-w-[52px] min-h-[44px] ${
          isActive ? "text-[#3FD8E8] font-semibold" : "text-[#9AA8C3] hover:text-[#EAF0FB]"
        }`
      }
    >
      <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
        {icon}
      </span>
      <span>{label}</span>
    </NavLink>
  );
}

function SidebarContent({
  isSecurity,
  reportMenuOpen,
  setReportMenuOpen,
  onNavigateRoute,
  onCloseDrawer,
  renderAvatar,
  displayName,
  displayRole,
  isDemoMode,
  demoRole,
  onSwitchDemoRole,
  onSignOut,
}) {
  return (
    <>
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between gap-2.5 border-b border-[#2A3656] flex-shrink-0">
        <RetriviumLogo variant="lockup" size="md" subtitle="Campus Recovery" />
        {onCloseDrawer && (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close navigation menu"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:bg-[#1A2440] hover:text-[#EAF0FB] transition-colors cursor-pointer flex-shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        )}
      </div>

      {/* Role-aware Navigation */}
      <RoleNav isSecurity={isSecurity} onNavigate={onCloseDrawer} />

      {/* Quick Report Action */}
      <div className="px-3 pb-3 relative flex-shrink-0">
        <button
          type="button"
          onClick={() => setReportMenuOpen((prev) => !prev)}
          aria-expanded={reportMenuOpen}
          className="w-full min-h-[44px] bg-[#2563EB] text-white rounded-[8px] text-[15px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] active:scale-[0.98] motion-reduce:active:scale-100 transition-all duration-150 shadow-sm shadow-[#2563EB]/25 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add_circle
          </span>
          <span>Report Item</span>
        </button>

        {reportMenuOpen && (
          <div
            role="menu"
            className="absolute bottom-14 left-3 right-3 rounded-[14px] bg-[#121A2E]/95 backdrop-blur-xl shadow-2xl border border-[#2A3656] overflow-hidden z-50"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => onNavigateRoute("/reports/lost")}
              className="w-full min-h-[44px] px-4 py-3 text-left text-[15px] text-[#EAF0FB] hover:bg-[#1A2440] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px] text-[#F2A93B]" aria-hidden="true">
                search_off
              </span>
              <span>Report Lost Item</span>
            </button>
            <div className="h-px bg-[#2A3656]" />
            <button
              type="button"
              role="menuitem"
              onClick={() => onNavigateRoute("/reports/found")}
              className="w-full min-h-[44px] px-4 py-3 text-left text-[15px] text-[#EAF0FB] hover:bg-[#1A2440] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px] text-[#3FD8E8]" aria-hidden="true">
                where_to_vote
              </span>
              <span>Report Found Item</span>
            </button>
          </div>
        )}
      </div>

      {/* User Card + Demo Mode Role Switcher */}
      <div className="px-3 pb-4 pt-3 border-t border-[#2A3656] flex flex-col gap-2.5 flex-shrink-0">
        {isDemoMode && (
          <div className="rounded-[10px] bg-[#0A1020] border border-[#2A3656] p-2">
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA8C3]">
                Demo Role
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#3FD8E8]/15 border border-[#3FD8E8]/35 text-[#3FD8E8] text-[10px] font-semibold uppercase">
                Demo
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1" role="group" aria-label="Demo persona switcher">
              {DEMO_ROLE_OPTIONS.map((option) => {
                const active = demoRole === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onSwitchDemoRole?.(option.id)}
                    aria-pressed={active}
                    className={`min-h-[36px] px-1.5 py-1 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#2563EB] text-white shadow-xs"
                        : "bg-[#121A2E] text-[#9AA8C3] hover:text-[#EAF0FB] hover:bg-[#1A2440]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5 px-2 py-1 rounded-[8px]">
          {renderAvatar("w-9 h-9 text-xs")}
          <div className="flex-1 min-w-0">
            <p className="text-[15px] text-[#EAF0FB] font-medium truncate">{displayName}</p>
            <p className="text-[13px] text-[#9AA8C3] truncate capitalize">{displayRole}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-[8px] text-[14px] font-medium text-[#E5484D] hover:bg-[#3D1620]/70 transition-colors w-full cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            logout
          </span>
          <span>Sign Out</span>
        </button>
      </div>
    </>
  );
}

export default function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const { user, profile, signOut, isDemoMode, demoRole, switchDemoRole } = useAuth();
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email || "User";
  const displayRole = profile?.role || "Student / Staff";
  const avatarUrl = profile?.avatar_url || null;

  const userRole = profile?.role || user?.role || user?.user_metadata?.role;
  const isSecurity = isSecurityOrAdminRole(userRole);

  const userInitials = (() => {
    const parts = displayName.trim().split(" ");
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return displayName.slice(0, 2).toUpperCase();
  })();

  const renderAvatar = (sizeClass = "w-8 h-8 text-xs") => {
    if (avatarUrl) {
      return (
        <img
          src={avatarUrl}
          alt=""
          className={`${sizeClass} rounded-full object-cover bg-[#1A2440] border border-[#2A3656] flex-shrink-0`}
        />
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-full bg-[#2563EB] text-white font-semibold flex items-center justify-center flex-shrink-0`}
      >
        {userInitials}
      </div>
    );
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setReportMenuOpen(false);
  };

  const handleNavigateRoute = (path) => {
    navigate(path);
    setReportMenuOpen(false);
    setDrawerOpen(false);
  };

  const handleSignOut = async () => {
    try {
      closeDrawer();
      await signOut();
      navigate("/login", { replace: true });
    } catch (err) {
      console.error("Logout error:", err);
    }
  };

  const handleSwitchDemoRole = (nextRole) => {
    if (!isDemoMode || !switchDemoRole) return;
    const nextUser = switchDemoRole(nextRole);
    if (!nextUser) return;
    closeDrawer();
    navigate(isSecurityOrAdminRole(nextUser.role) ? "/security" : "/dashboard");
  };

  return (
    <div className="flex min-h-screen w-full max-w-full bg-[#0A1020] text-[#EAF0FB]">
      {/* Keyboard Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-[8px] focus:bg-[#2563EB] focus:text-white focus:font-semibold"
      >
        Skip to content
      </a>

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex flex-col w-[248px] border-r border-[#2A3656] bg-[#121A2E]/95 backdrop-blur-xl fixed top-0 left-0 h-full z-40">
        <SidebarContent
          isSecurity={isSecurity}
          reportMenuOpen={reportMenuOpen}
          setReportMenuOpen={setReportMenuOpen}
          onNavigateRoute={handleNavigateRoute}
          renderAvatar={renderAvatar}
          displayName={displayName}
          displayRole={displayRole}
          isDemoMode={isDemoMode}
          demoRole={demoRole}
          onSwitchDemoRole={handleSwitchDemoRole}
          onSignOut={handleSignOut}
        />
      </aside>

      {/* Mobile / Tablet Slide-Out Navigation Drawer with Focus Trap */}
      <div className="lg:hidden">
        <Drawer
          open={drawerOpen}
          onClose={closeDrawer}
          title="Navigation menu"
          side="left"
          widthClass="w-[272px] max-w-[85vw]"
          headerExtra={null}
        >
          <SidebarContent
            isSecurity={isSecurity}
            reportMenuOpen={reportMenuOpen}
            setReportMenuOpen={setReportMenuOpen}
            onNavigateRoute={handleNavigateRoute}
            onCloseDrawer={closeDrawer}
            renderAvatar={renderAvatar}
            displayName={displayName}
            displayRole={displayRole}
            isDemoMode={isDemoMode}
            demoRole={demoRole}
            onSwitchDemoRole={handleSwitchDemoRole}
            onSignOut={handleSignOut}
          />
        </Drawer>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 lg:ml-[248px] flex flex-col min-h-screen">
        {/* Mobile / Tablet Glass Top Header */}
        <header className="lg:hidden fixed top-0 inset-x-0 z-50 bg-[#121A2E]/88 backdrop-blur-xl border-b border-[#2A3656] h-14 px-2 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setReportMenuOpen(false);
                setDrawerOpen(true);
              }}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[8px] text-[#EAF0FB] hover:bg-[#1A2440] transition-colors cursor-pointer flex-shrink-0"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                menu
              </span>
            </button>
            <RetriviumLogo variant="lockup" size="sm" />
            {isDemoMode && (
              <select
                aria-label="Switch demo role"
                value={demoRole || "student"}
                onChange={(e) => handleSwitchDemoRole(e.target.value)}
                className="min-h-[32px] px-1.5 py-0.5 rounded-[6px] bg-[#1A2440] text-[#3FD8E8] text-[11px] font-semibold uppercase border border-[#3FD8E8]/40 cursor-pointer flex-shrink-0 focus:outline-none"
              >
                <option value="student">Demo: Student</option>
                <option value="security">Demo: Security</option>
                <option value="admin">Demo: Admin</option>
              </select>
            )}
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 flex-shrink-0">
            <NavLink
              to="/notifications"
              aria-label="Notifications"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#9AA8C3] hover:text-[#EAF0FB] rounded-[8px] hover:bg-[#1A2440] transition-colors"
            >
              <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                notifications
              </span>
            </NavLink>
            <NavLink
              to="/profile"
              aria-label="Profile"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[8px] hover:bg-[#1A2440] transition-colors flex-shrink-0"
            >
              {renderAvatar("w-8 h-8 text-xs")}
            </NavLink>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#E5484D] rounded-[8px] hover:bg-[#3D1620]/70 cursor-pointer transition-colors"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                logout
              </span>
            </button>
          </div>
        </header>

        {/* Page Content with non-blocking route presence transition */}
        <main id="main-content" className="flex-1 min-w-0 w-full pt-14 lg:pt-0 pb-20 md:pb-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${user?.id || "anon"}:${location.pathname}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: "easeOut" }}
              className="w-full min-w-0 min-h-full"
            >
              <Outlet key={user?.id || "anon"} />
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Nav */}
        <nav
          aria-label="Mobile quick navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#121A2E]/92 backdrop-blur-xl border-t border-[#2A3656] flex items-center justify-around px-1 py-1 pb-safe"
        >
          <MobileNavLink to="/dashboard" label="Home" icon="dashboard" />
          <MobileNavLink to="/browse" label="Browse" icon="explore" />
          {isSecurity && <MobileNavLink to="/security" label="Security" icon="security" />}
          <button
            type="button"
            onClick={() => setReportMenuOpen((prev) => !prev)}
            aria-label="Open report menu"
            aria-expanded={reportMenuOpen}
            className="flex flex-col items-center justify-center px-2 py-1 min-w-[52px] min-h-[44px] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-[#2563EB] flex items-center justify-center shadow-md shadow-[#2563EB]/35">
              <span className="material-symbols-outlined text-[22px] text-white" aria-hidden="true">
                add
              </span>
            </div>
          </button>
          <MobileNavLink to="/reports" label="Reports" icon="description" />
          <MobileNavLink to="/claims" label="Claims" icon="verified" />
        </nav>

        {/* Mobile Bottom Report Action Overlay */}
        {reportMenuOpen && !drawerOpen && (
          <>
            <div
              className="md:hidden fixed inset-0 bg-[#050814]/70 backdrop-blur-xs z-[55]"
              onClick={() => setReportMenuOpen(false)}
            />
            <div
              role="menu"
              className="md:hidden fixed bottom-20 left-4 right-4 rounded-[22px] bg-[#121A2E]/95 backdrop-blur-xl shadow-2xl border border-[#2A3656] z-[60] overflow-hidden"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavigateRoute("/reports/lost")}
                className="w-full min-h-[52px] px-5 py-3.5 text-left text-[16px] text-[#EAF0FB] hover:bg-[#1A2440] flex items-center gap-3 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] text-[#F2A93B]" aria-hidden="true">
                  search_off
                </span>
                <span>Report Lost Item</span>
              </button>
              <div className="h-px bg-[#2A3656]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavigateRoute("/reports/found")}
                className="w-full min-h-[52px] px-5 py-3.5 text-left text-[16px] text-[#EAF0FB] hover:bg-[#1A2440] flex items-center gap-3 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] text-[#3FD8E8]" aria-hidden="true">
                  where_to_vote
                </span>
                <span>Report Found Item</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
