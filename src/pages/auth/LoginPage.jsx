import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { formatApiErrorMessage, getFieldErrors } from "../../lib/apiClient";
import { IS_DEMO_MODE } from "../../lib/demoData";
import { isSecurityOrAdminRole } from "../../lib/roleUtils";
import CampusHeroFallback from "../../components/landing/CampusHeroFallback";
import RetriviumLogo from "../../components/brand/RetriviumLogo";
import { Button, Field, ReturnPath, fieldControlClassName } from "../../components/ui";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function resolveSafeRedirect(from, role) {
  if (typeof from === "string" && from.startsWith("/") && !from.startsWith("//")) {
    return from;
  }
  return isSecurityOrAdminRole(role) ? "/security" : "/dashboard";
}

export default function LoginPage({ mode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    profile,
    signIn,
    signUp,
    switchDemoRole,
    authNotice,
    clearAuthNotice,
  } = useAuth();

  const isRegister = mode === "register" || location.pathname === "/auth/register";
  const requestedRedirect = location.state?.from;

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  if (IS_DEMO_MODE && user) {
    const activeRole = profile?.role || user?.role || user?.user_metadata?.role;
    return <Navigate to={resolveSafeRedirect(requestedRedirect, activeRole)} replace />;
  }

  const clearFieldError = (field) => {
    setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: "" } : prev));
  };

  const validateForm = () => {
    const errors = {};
    if (isRegister) {
      const trimmedName = fullName.trim();
      if (!trimmedName) errors.fullName = "Full name is required.";
      else if (trimmedName.length < 2) errors.fullName = "Full name must be at least 2 characters.";
      else if (trimmedName.length > 80) errors.fullName = "Full name must be 80 characters or fewer.";
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) errors.email = "Email address is required.";
    else if (!EMAIL_PATTERN.test(trimmedEmail)) errors.email = "Enter a valid email address.";

    if (!password) errors.password = "Password is required.";
    else if (isRegister && password.length < 8) {
      errors.password = "Password must be at least 8 characters.";
    }

    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    clearAuthNotice?.();

    const localErrors = validateForm();
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setErrorMsg("Please review the highlighted fields below.");
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const data = isRegister
        ? await signUp({ email: email.trim(), password, fullName: fullName.trim() })
        : await signIn({ email: email.trim(), password });

      const nextRole = data?.user?.role;
      navigate(resolveSafeRedirect(requestedRedirect, nextRole), { replace: true });
    } catch (err) {
      setFieldErrors(getFieldErrors(err));
      setErrorMsg(formatApiErrorMessage(err, "Authentication failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleEnterDemoPersona = (role) => {
    if (!IS_DEMO_MODE || !switchDemoRole) return;
    const demoUser = switchDemoRole(role);
    if (!demoUser) return;
    navigate(resolveSafeRedirect(requestedRedirect, demoUser.role), { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#0A1020] text-[#EAF0FB] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Split Panel — Calm Still Night-Campus View */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between p-10 bg-[#0D1528] border-r border-[#2A3656]">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3">
            <RetriviumLogo variant="full" size="lg" />
          </Link>
          <Link to="/" className="text-[14px] font-semibold text-[#5B93FF] hover:underline">
            ← Back to overview
          </Link>
        </div>

        <div className="max-w-xl my-auto flex flex-col gap-6">
          <div>
            <p className="text-[13px] font-semibold text-[#3FD8E8] uppercase tracking-wider mb-2">
              The Way Home
            </p>
            <h1 className="font-heading text-[34px] leading-[1.15] font-bold text-[#EAF0FB]">
              Every lost item deserves a way back home.
            </h1>
            <p className="text-[16px] text-[#9AA8C3] mt-2">
              Sign in to report lost or found belongings, review matches, and coordinate
              verified recovery with Campus Security.
            </p>
          </div>

          <CampusHeroFallback still className="h-[300px]" />

          <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4">
            <ReturnPath compact progress={1} completed />
            <div className="flex items-center justify-between text-[13px] text-[#9AA8C3] mt-2">
              <span>Report item</span>
              <span>Match candidates</span>
              <span className="text-[#2FBF8A] font-semibold">Security handover</span>
            </div>
          </div>
        </div>

        <p className="text-[13px] text-[#9AA8C3]">
          Retrivium Campus Recovery · Students, Security Staff &amp; Admins
        </p>
      </aside>

      {/* Right Split Panel — Auth Form */}
      <main className="flex-1 lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-4 sm:px-8 py-8">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-between mb-6 lg:hidden">
            <Link to="/" className="inline-flex items-center">
              <RetriviumLogo variant="lockup" size="sm" />
            </Link>
            <Link to="/" className="text-[14px] font-semibold text-[#5B93FF] hover:underline">
              Overview
            </Link>
          </div>

          <div className="rounded-[22px] bg-[#121A2E]/95 backdrop-blur-xl border border-[#2A3656] p-6 sm:p-7 shadow-2xl">
            {/* Mode Switch Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-[8px] bg-[#0A1020] border border-[#2A3656] mb-6">
              <Link
                to="/auth/login"
                state={location.state}
                className={`min-h-[40px] rounded-[6px] text-[14px] font-semibold flex items-center justify-center transition-colors ${
                  !isRegister
                    ? "bg-[#2563EB] text-white"
                    : "text-[#9AA8C3] hover:text-[#EAF0FB]"
                }`}
              >
                Sign In
              </Link>
              <Link
                to="/auth/register"
                state={location.state}
                className={`min-h-[40px] rounded-[6px] text-[14px] font-semibold flex items-center justify-center transition-colors ${
                  isRegister
                    ? "bg-[#2563EB] text-white"
                    : "text-[#9AA8C3] hover:text-[#EAF0FB]"
                }`}
              >
                Register
              </Link>
            </div>

            <h2 className="font-heading text-[24px] font-semibold text-[#EAF0FB]">
              {isRegister ? "Create campus account" : "Welcome back"}
            </h2>
            <p className="text-[15px] text-[#9AA8C3] mt-1 mb-5">
              {isRegister
                ? "Register as a student to report and claim lost items."
                : "Sign in to manage your reports, matches, and claims."}
            </p>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-[8px] bg-[#3D1620] border border-[#E5484D]/50 text-[#FECACA] text-[14px] flex items-start gap-2"
              >
                <span className="material-symbols-outlined text-[18px] text-[#E5484D] flex-shrink-0 mt-0.5" aria-hidden="true">
                  error
                </span>
                <span>{errorMsg}</span>
              </div>
            )}

            {!errorMsg && authNotice && (
              <div
                role="status"
                className="mb-4 p-3 rounded-[8px] bg-[#1A2440] border border-[#5B93FF]/40 text-[#EAF0FB] text-[14px]"
              >
                {authNotice}
              </div>
            )}

            {/* Demo Mode Quick Persona Selection */}
            {IS_DEMO_MODE && (
              <div className="mb-5 p-3.5 rounded-[14px] bg-[#0A1020] border border-[#3FD8E8]/40">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[13px] font-semibold text-[#3FD8E8]">
                    Demo Mode Active
                  </span>
                  <span className="text-[12px] text-[#9AA8C3]">
                    Instant local preview
                  </span>
                </div>
                <p className="text-[13px] text-[#9AA8C3] mb-3">
                  Choose a Demo persona below or submit the form to resume testing:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleEnterDemoPersona("student")}
                  >
                    Student
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleEnterDemoPersona("security")}
                  >
                    Security
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleEnterDemoPersona("admin")}
                  >
                    Admin
                  </Button>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              {isRegister && (
                <Field
                  id="auth-fullname"
                  label="Full Name"
                  required
                  error={fieldErrors.fullName}
                >
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError("fullName");
                    }}
                    placeholder="Aarav Sharma"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    aria-describedby={fieldErrors.fullName ? "auth-fullname-error" : undefined}
                    className={fieldControlClassName(Boolean(fieldErrors.fullName))}
                  />
                </Field>
              )}

              <Field
                id="auth-email"
                label="Campus Email"
                required
                error={fieldErrors.email}
              >
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                  placeholder="you@campus.edu"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
                  className={fieldControlClassName(Boolean(fieldErrors.email))}
                />
              </Field>

              <Field
                id="auth-password"
                label="Password"
                required
                hint={isRegister ? "At least 8 characters." : ""}
                error={fieldErrors.password}
              >
                <div className="relative flex items-center">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError("password");
                    }}
                    placeholder="Enter password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? "auth-password-error" : undefined}
                    className={`${fieldControlClassName(Boolean(fieldErrors.password))} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-1 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:text-[#EAF0FB] hover:bg-[#1A2440] transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {showPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </Field>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={loading}
                className="w-full mt-1"
              >
                {isRegister ? "Create Account" : "Sign In"}
              </Button>
            </form>

            <p className="text-[14px] text-[#9AA8C3] text-center mt-5">
              {isRegister ? (
                <>
                  Already have an account?{" "}
                  <Link
                    to="/auth/login"
                    state={location.state}
                    className="text-[#5B93FF] font-semibold hover:underline"
                  >
                    Sign In
                  </Link>
                </>
              ) : (
                <>
                  Need an account?{" "}
                  <Link
                    to="/auth/register"
                    state={location.state}
                    className="text-[#5B93FF] font-semibold hover:underline"
                  >
                    Register
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
