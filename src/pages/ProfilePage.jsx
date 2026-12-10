import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useAppData } from "../context/AppDataContext";
import { Button, StatusBadge } from "../components/ui";

function PreferenceSwitch({ id, label, description, checked, onToggle }) {
  const labelId = `${id}-label`;

  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-[#2A3656] last:border-b-0">
      <label htmlFor={id} className="flex flex-col cursor-pointer flex-1 min-w-0">
        <span id={labelId} className="text-[15px] font-semibold text-[#EAF0FB]">
          {label}
        </span>
        <span className="text-[13px] text-[#9AA8C3] mt-0.5">{description}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        onClick={onToggle}
        className={`w-12 h-7 rounded-full relative flex-shrink-0 cursor-pointer border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B93FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A1020] ${
          checked
            ? "bg-[#2563EB] border-[#5B93FF]"
            : "bg-[#0A1020] border-[#2A3656]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`w-5 h-5 rounded-full bg-[#EAF0FB] absolute top-0.5 left-0.5 shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const { currentUser } = useAppData();
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const name =
    profile?.full_name || user?.user_metadata?.full_name || currentUser.name || "Student User";
  const email = user?.email || currentUser.email || "";
  const role = profile?.role || user?.role || "student";
  const department =
    profile?.department || currentUser.department || "Computer Science & Engineering";
  const year = profile?.year || currentUser.year || "3rd Year";
  const studentId = profile?.student_id || currentUser.studentId || "STU-2026-0001";
  const phone = profile?.phone || currentUser.phone || "+91 98765 43210";

  const getInitials = (n) => {
    if (!n) return "U";
    const parts = n.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return n.slice(0, 2).toUpperCase();
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 md:px-6 py-6 pb-24 flex flex-col gap-6">
      <div className="border-b border-[#2A3656] pb-5">
        <p className="text-[12px] font-semibold uppercase tracking-widest text-[#3FD8E8] mb-1">
          Campus Identity
        </p>
        <h1 className="font-heading text-[28px] sm:text-[32px] font-bold text-[#EAF0FB] leading-tight">
          Profile Settings
        </h1>
        <p className="text-[15px] text-[#9AA8C3] mt-1">
          Account details and session notification preferences.
        </p>
      </div>

      <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] overflow-hidden shadow-lg">
        {/* Identity Header Banner */}
        <div className="h-24 bg-gradient-to-r from-[#1A2440] via-[#2563EB]/30 to-[#3FD8E8]/20 border-b border-[#2A3656] relative">
          <div className="absolute -bottom-9 left-6 w-20 h-20 rounded-[18px] border-2 border-[#121A2E] overflow-hidden bg-[#2563EB] text-white flex items-center justify-center font-heading font-bold text-2xl shadow-lg">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <span>{getInitials(name)}</span>
            )}
          </div>
        </div>

        <div className="pt-12 px-5 sm:px-6 pb-6 flex flex-col gap-6">
          <div className="flex flex-wrap justify-between items-start gap-3 border-b border-[#2A3656] pb-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-heading text-[22px] font-bold text-[#EAF0FB] break-words">
                  {name}
                </h2>
                <StatusBadge status={role} label={String(role).toUpperCase()} />
              </div>
              <p className="text-[14px] text-[#9AA8C3] flex items-center gap-1.5 mt-1">
                <span className="material-symbols-outlined text-[16px] flex-shrink-0" aria-hidden="true">
                  school
                </span>
                <span>
                  {department}, {year}
                </span>
              </p>
            </div>
            <span className="px-3 py-1 rounded-[8px] bg-[#0A1020] border border-[#2A3656] text-[#EAF0FB] font-mono text-[13px] tabular-nums flex-shrink-0">
              {studentId}
            </span>
          </div>

          {/* Contact Info (Read-Only) */}
          <section className="flex flex-col gap-3">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#9AA8C3]">
              Contact Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[12px] bg-[#0A1020] border border-[#2A3656] p-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-1">
                  University Email
                </p>
                <p className="text-[15px] text-[#EAF0FB] break-words">{email || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-1">
                  Phone Number
                </p>
                <p className="text-[15px] text-[#EAF0FB] tabular-nums">{phone}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#9AA8C3] uppercase tracking-wider mb-1">
                  Assigned Role
                </p>
                <p className="text-[15px] text-[#EAF0FB] capitalize">{role}</p>
              </div>
            </div>
          </section>

          {/* Notification Preferences */}
          <section className="flex flex-col gap-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#9AA8C3]">
              Notification Preferences
            </h3>
            <div className="rounded-[12px] bg-[#0A1020] border border-[#2A3656] px-4 py-1">
              <PreferenceSwitch
                id="pref-email-notifications"
                label="Email Notifications"
                description="Receive alerts for important updates and matches"
                checked={emailNotifications}
                onToggle={() => setEmailNotifications((prev) => !prev)}
              />
              <PreferenceSwitch
                id="pref-sms-alerts"
                label="SMS Alerts"
                description="Used only for urgent recovery coordination"
                checked={smsAlerts}
                onToggle={() => setSmsAlerts((prev) => !prev)}
              />
            </div>
            <p className="text-[13px] text-[#9AA8C3]">
              Preferences apply to this session only.
            </p>
          </section>

          <div className="pt-2 border-t border-[#2A3656] flex justify-end">
            <Button
              variant="danger"
              onClick={handleSignOut}
              icon={<span className="material-symbols-outlined text-[18px]">logout</span>}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
