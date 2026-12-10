import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { isSecurityOrAdminRole } from "../lib/roleUtils";
import CampusHeroFallback from "../components/landing/CampusHeroFallback";
import RetriviumLogo from "../components/brand/RetriviumLogo";
import {
  Button,
  MatchPair,
  ReturnPath,
  SegmentedControl,
  StatusBadge,
} from "../components/ui";

const LazyCampusHero3D = lazy(() => import("../components/landing/CampusHero3D"));

const JOURNEY_STEPS = [
  {
    id: "report",
    step: "01",
    label: "1. Report",
    title: "Log a lost or found item quickly",
    summary:
      "Record the item name, category, campus location or zone, optional photo, and optional GPS coordinates so campus security and peers can spot it.",
    progress: 0.28,
    completed: false,
    badge: "lost",
  },
  {
    id: "match",
    step: "02",
    label: "2. Match",
    title: "Spot likely pairs with transparent reasons",
    summary:
      "Retrivium compares category, item title similarity, campus zone, report timing, and GPS distance when available — showing why two reports align.",
    progress: 0.64,
    completed: false,
    badge: "found",
  },
  {
    id: "recover",
    step: "03",
    label: "3. Recover",
    title: "Verify ownership and complete handover",
    summary:
      "Submit structured proof of ownership for Security Desk review. Once approved, pick up the item at Security Desk and close the Return Path home.",
    progress: 1,
    completed: true,
    badge: "resolved",
  },
];

const ILLUSTRATIVE_MATCH_SAMPLES = [
  {
    id: "headphones",
    label: "Headphones",
    lostItem: {
      name: "Sony WH-1000XM5 Wireless Headphones",
      location: "CS Block Lab 3",
      image_path: null,
    },
    foundItem: {
      name: "Black Over-Ear Sony Headphones",
      location: "CS Block 2nd Floor Corridor",
      image_path: null,
    },
    matchScore: 86,
    strength: "Strong",
    reasons: [
      "Matching category: Electronics",
      "Same campus zone: CS Block",
      "Reported on the same day",
      "GPS proximity (<500m away)",
    ],
  },
  {
    id: "wallet",
    label: "Leather Wallet",
    lostItem: {
      name: "Brown Leather Bifold Wallet",
      location: "Auditorium Seating Row C",
      image_path: null,
    },
    foundItem: {
      name: "Brown Bifold Wallet (Turned In)",
      location: "Auditorium Main Lobby",
      image_path: null,
    },
    matchScore: 82,
    strength: "Strong",
    reasons: [
      "Matching category: Wallet",
      "Same campus zone: Auditorium",
      "Similar item titles",
    ],
  },
  {
    id: "calculator",
    label: "Calculator",
    lostItem: {
      name: "Casio fx-991EX Scientific Calculator",
      location: "Hostel Block B Study Room",
      image_path: null,
    },
    foundItem: {
      name: "Casio Scientific Calculator",
      location: "Hostel Block B Desk",
      image_path: null,
    },
    matchScore: 78,
    strength: "Strong",
    reasons: [
      "Matching category: Accessories",
      "Same campus zone: Hostels",
      "Reported within 3 days",
    ],
  },
];

function detect3DCapability() {
  if (typeof window === "undefined") return false;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (reduced) return false;
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 2) return false;

  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

export default function LandingPage() {
  const { user, profile } = useAuth();
  const prefersReducedMotion = useReducedMotion();

  const [canUse3D] = useState(detect3DCapability);
  const [preferStaticHero, setPreferStaticHero] = useState(false);
  const [sequenceKey, setSequenceKey] = useState(0);
  const [sequenceStage, setSequenceStage] = useState("lost");
  const [activeStepId, setActiveStepId] = useState("report");
  const [activeSampleId, setActiveSampleId] = useState(ILLUSTRATIVE_MATCH_SAMPLES[0].id);

  const userRole = profile?.role || user?.role || user?.user_metadata?.role;
  const homeRoute = user
    ? isSecurityOrAdminRole(userRole)
      ? "/security"
      : "/dashboard"
    : "/auth/login";

  const show3DHero = canUse3D && !preferStaticHero && !prefersReducedMotion;
  const displayedStage = show3DHero ? sequenceStage : "recovered";

  const handleReplay = () => {
    setSequenceStage("lost");
    setSequenceKey((k) => k + 1);
  };

  const activeStep =
    JOURNEY_STEPS.find((s) => s.id === activeStepId) || JOURNEY_STEPS[0];
  const activeSample =
    ILLUSTRATIVE_MATCH_SAMPLES.find((s) => s.id === activeSampleId) ||
    ILLUSTRATIVE_MATCH_SAMPLES[0];

  const actionLinkProps = (targetPath) =>
    user
      ? { to: targetPath }
      : { to: "/auth/login", state: { from: targetPath } };

  return (
    <div className="min-h-screen bg-[#0A1020] text-[#EAF0FB] flex flex-col">
      {/* Sticky Glass Navigation Bar */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4 bg-[#121A2E]/85 backdrop-blur-xl border-b border-[#2A3656]">
        <Link to="/" className="flex items-center min-w-0">
          <RetriviumLogo variant="lockup" size="md" />
        </Link>

        <nav
          aria-label="Landing sections"
          className="hidden md:flex items-center gap-6 text-[15px] font-medium text-[#9AA8C3]"
        >
          <a href="#how-it-works" className="hover:text-[#EAF0FB] transition-colors">
            How it works
          </a>
          <a href="#match-preview" className="hover:text-[#EAF0FB] transition-colors">
            Match preview
          </a>
          <a href="#security-desk" className="hover:text-[#EAF0FB] transition-colors">
            Security Desk
          </a>
        </nav>

        <div className="flex items-center gap-2 flex-shrink-0">
          {user ? (
            <Link
              to={homeRoute}
              className="min-h-[44px] px-4 py-2 rounded-[8px] bg-[#2563EB] text-white text-[15px] font-semibold hover:bg-[#1D4ED8] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Open App</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          ) : (
            <>
              <Link
                to="/auth/login"
                className="min-h-[44px] px-3.5 py-2 rounded-[8px] text-[15px] font-semibold text-[#5B93FF] hover:bg-[#1A2440] inline-flex items-center transition-colors"
              >
                Log in
              </Link>
              <Link
                to="/auth/register"
                className="min-h-[44px] px-4 py-2 rounded-[8px] bg-[#2563EB] text-white text-[15px] font-semibold hover:bg-[#1D4ED8] inline-flex items-center transition-colors"
              >
                Register
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#2A3656]">
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle at 72% 30%, rgba(63, 216, 232, 0.12) 0%, rgba(37, 99, 235, 0.14) 32%, rgba(10, 16, 32, 0) 68%)",
            }}
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy & Clear Primary Actions */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: "easeOut" }}
              className="lg:col-span-6 flex flex-col items-start gap-6"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#121A2E] border border-[#2A3656]">
                <span className="w-2 h-2 rounded-full bg-[#3FD8E8]" />
                <span className="text-[13px] font-semibold text-[#3FD8E8]">
                  Campus Lost &amp; Found Network
                </span>
              </div>

              <h1 className="font-heading text-[40px] sm:text-[48px] lg:text-[60px] leading-[1.08] tracking-[-0.03em] font-bold text-[#EAF0FB]">
                Every lost item deserves a{" "}
                <span className="text-[#3FD8E8]">way back home.</span>
              </h1>

              <p className="text-[18px] leading-7 text-[#9AA8C3] max-w-xl">
                Lost something urgent on campus, or found someone else&apos;s belongings?
                Report it in under a minute, review smart matches, and track verification
                directly with Campus Security.
              </p>

              {/* Clear Stress-Ready Primary Actions */}
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <Link
                  {...actionLinkProps("/reports/lost")}
                  className="min-h-[48px] px-5 py-3 rounded-[8px] bg-[#2563EB] text-white text-[16px] font-semibold hover:bg-[#1D4ED8] inline-flex items-center justify-center gap-2 shadow-lg shadow-[#2563EB]/25 transition-colors flex-1 sm:flex-initial"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    search_off
                  </span>
                  <span>Report Lost</span>
                </Link>

                <Link
                  {...actionLinkProps("/reports/found")}
                  className="min-h-[48px] px-5 py-3 rounded-[8px] bg-[#1A2440] text-[#EAF0FB] border border-[#2A3656] hover:border-[#3FD8E8]/60 hover:bg-[#212D4F] text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors flex-1 sm:flex-initial"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#3FD8E8]" aria-hidden="true">
                    where_to_vote
                  </span>
                  <span>Report Found</span>
                </Link>

                <Link
                  {...actionLinkProps("/browse")}
                  className="min-h-[48px] px-4 py-3 rounded-[8px] text-[#5B93FF] hover:bg-[#121A2E] border border-transparent hover:border-[#2A3656] text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors w-full sm:w-auto"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    explore
                  </span>
                  <span>Browse Items</span>
                </Link>
              </div>

              {/* Journey indicator strip: Lost -> Matched -> Recovered */}
              <div className="w-full max-w-lg rounded-[14px] bg-[#121A2E]/90 border border-[#2A3656] p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status="lost"
                    className={displayedStage === "lost" ? "ring-2 ring-[#F2A93B]/60" : ""}
                  />
                  <span className="text-[#9AA8C3]" aria-hidden="true">→</span>
                  <StatusBadge
                    status="found"
                    label="Matched"
                    className={displayedStage === "matched" ? "ring-2 ring-[#3FD8E8]/60" : ""}
                  />
                  <span className="text-[#9AA8C3]" aria-hidden="true">→</span>
                  <StatusBadge
                    status="resolved"
                    label="Recovered"
                    className={displayedStage === "recovered" ? "ring-2 ring-[#2FBF8A]/60" : ""}
                  />
                </div>
                <span className="text-[13px] text-[#9AA8C3]">
                  Return Path sequence
                </span>
              </div>
            </motion.div>

            {/* Right Column: Lazy-loaded 3D Campus Hero + Static Fallback */}
            <div className="lg:col-span-6 flex flex-col gap-3">
              {show3DHero ? (
                <Suspense fallback={<CampusHeroFallback stage={displayedStage} />}>
                  <LazyCampusHero3D
                    sequenceKey={sequenceKey}
                    sequenceStage={displayedStage}
                    onStageChange={setSequenceStage}
                  />
                </Suspense>
              ) : (
                <CampusHeroFallback stage="recovered" still />
              )}

              <div
                data-shatter-ignore="true"
                className="flex flex-wrap items-center justify-between gap-2 px-1"
              >
                <p className="text-[13px] text-[#9AA8C3] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#3FD8E8]" aria-hidden="true">
                    touch_app
                  </span>
                  <span>
                    Interactive glass surface — click any open background space to shatter
                  </span>
                </p>

                <div className="flex items-center gap-2">
                  {show3DHero && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleReplay}
                      icon={
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                          replay
                        </span>
                      }
                    >
                      Replay path
                    </Button>
                  )}
                  {canUse3D && !prefersReducedMotion && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPreferStaticHero((prev) => !prev)}
                    >
                      {preferStaticHero ? "Enable 3D view" : "Static view"}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — 3 Interactive Click-Through Steps */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-[14px] font-semibold text-[#3FD8E8] uppercase tracking-wider mb-1">
                The Way Home
              </p>
              <h2 className="font-heading text-[28px] sm:text-[32px] font-semibold text-[#EAF0FB]">
                How campus recovery works
              </h2>
            </div>

            <SegmentedControl
              label="Recovery journey steps"
              value={activeStepId}
              onChange={setActiveStepId}
              options={JOURNEY_STEPS.map((s) => ({ id: s.id, label: s.label }))}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {JOURNEY_STEPS.map((step) => {
              const isSelected = step.id === activeStepId;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStepId(step.id)}
                  aria-pressed={isSelected}
                  className={`text-left rounded-[14px] border p-5 transition-all duration-200 cursor-pointer flex flex-col gap-3 ${
                    isSelected
                      ? "bg-[#1A2440] border-[#3FD8E8]/70 shadow-lg shadow-[#3FD8E8]/10"
                      : "bg-[#121A2E] border-[#2A3656] hover:border-[#5B93FF]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[14px] font-semibold text-[#3FD8E8] tabular-nums">
                      Step {step.step}
                    </span>
                    <StatusBadge status={step.badge} />
                  </div>
                  <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                    {step.title}
                  </h3>
                  <p className="text-[15px] text-[#9AA8C3] leading-6">{step.summary}</p>
                </button>
              );
            })}
          </div>

          <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4">
            <div className="sm:w-64 flex-shrink-0">
              <ReturnPath progress={activeStep.progress} completed={activeStep.completed} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-[#3FD8E8] uppercase tracking-wide">
                Active stage: {activeStep.label}
              </p>
              <p className="text-[16px] text-[#EAF0FB] mt-0.5">{activeStep.summary}</p>
            </div>
          </div>
        </section>

        {/* Interactive Matching Preview (Explicitly Labeled Illustrative Example) */}
        <section
          id="match-preview"
          className="border-y border-[#2A3656] bg-[#121A2E]/45 py-14 lg:py-20"
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#1A2440] border border-[#2A3656] text-[12px] font-semibold text-[#F2A93B] mb-2">
                  Illustrative example
                </div>
                <h2 className="font-heading text-[28px] sm:text-[32px] font-semibold text-[#EAF0FB]">
                  See how lost &amp; found items pair up
                </h2>
                <p className="text-[16px] text-[#9AA8C3] mt-1">
                  Pick a sample lost report below to preview the Return Path pairing.
                  Real matches run on live campus reports once signed in.
                </p>
              </div>

              <SegmentedControl
                label="Select sample lost item"
                value={activeSampleId}
                onChange={setActiveSampleId}
                options={ILLUSTRATIVE_MATCH_SAMPLES.map((s) => ({
                  id: s.id,
                  label: s.label,
                }))}
              />
            </div>

            <MatchPair
              lostItem={activeSample.lostItem}
              foundItem={activeSample.foundItem}
              matchScore={activeSample.matchScore}
              strength={activeSample.strength}
              reasons={activeSample.reasons}
              footer={
                <>
                  <span className="text-[13px] text-[#9AA8C3]">
                    Illustrative example using Retrivium&apos;s category, title, zone, date, and GPS scoring rules.
                  </span>
                  <Link
                    {...actionLinkProps("/browse")}
                    className="text-[14px] font-semibold text-[#5B93FF] hover:underline"
                  >
                    Explore live campus reports →
                  </Link>
                </>
              }
            />
          </div>
        </section>

        {/* Ownership Verification & Security Desk */}
        <section id="security-desk" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20">
          <div className="max-w-2xl mb-8">
            <p className="text-[14px] font-semibold text-[#3FD8E8] uppercase tracking-wider mb-1">
              Trusted Custody
            </p>
            <h2 className="font-heading text-[28px] sm:text-[32px] font-semibold text-[#EAF0FB]">
              Verified ownership before handover
            </h2>
            <p className="text-[16px] text-[#9AA8C3] mt-2">
              Found items stay protected until Security Staff verify specific claimant details.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-2.5">
              <span className="material-symbols-outlined text-[24px] text-[#3FD8E8]" aria-hidden="true">
                fact_check
              </span>
              <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                Structured proof
              </h3>
              <p className="text-[15px] text-[#9AA8C3]">
                Claimants share identifying marks, known contents, and where they last had the item.
              </p>
            </div>

            <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-2.5">
              <span className="material-symbols-outlined text-[24px] text-[#5B93FF]" aria-hidden="true">
                security
              </span>
              <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                Side-by-side Security review
              </h3>
              <p className="text-[15px] text-[#9AA8C3]">
                Authorized Security Staff compare claim evidence directly against found reports and can approve or request more detail.
              </p>
            </div>

            <div className="rounded-[14px] bg-[#121A2E] border border-[#2A3656] p-5 flex flex-col gap-2.5">
              <span className="material-symbols-outlined text-[24px] text-[#2FBF8A]" aria-hidden="true">
                handshake
              </span>
              <h3 className="font-heading text-[18px] font-semibold text-[#EAF0FB]">
                Confirmed handover
              </h3>
              <p className="text-[15px] text-[#9AA8C3]">
                When the item is picked up, Security logs the handover, resolves the report, and notifies the claimant.
              </p>
            </div>
          </div>

          {/* Final Call to Action */}
          <div className="mt-10 rounded-[22px] bg-[#1A2440] border border-[#2A3656] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <h2 className="font-heading text-[24px] sm:text-[28px] font-semibold text-[#EAF0FB]">
                Ready to report or recover an item?
              </h2>
              <p className="text-[16px] text-[#9AA8C3] mt-1">
                Sign in with your campus account to file reports, search the campus map, or track claims.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
              <Link
                {...actionLinkProps("/reports/lost")}
                className="min-h-[44px] px-4 py-2.5 rounded-[8px] bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] inline-flex items-center gap-2 transition-colors"
              >
                Report Lost
              </Link>
              <Link
                {...actionLinkProps("/reports/found")}
                className="min-h-[44px] px-4 py-2.5 rounded-[8px] bg-[#121A2E] text-[#EAF0FB] border border-[#2A3656] hover:border-[#3FD8E8]/60 font-semibold inline-flex items-center gap-2 transition-colors"
              >
                Report Found
              </Link>
              <Link
                {...actionLinkProps("/browse")}
                className="min-h-[44px] px-4 py-2.5 rounded-[8px] text-[#5B93FF] hover:bg-[#121A2E] font-semibold inline-flex items-center gap-2 transition-colors"
              >
                Browse Items
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with Real App Links Only */}
      <footer className="border-t border-[#2A3656] bg-[#121A2E]/80 py-6 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-[14px] text-[#9AA8C3]">
          <div className="flex items-center gap-3">
            <RetriviumLogo variant="full" size="md" />
            <p className="text-[14px] text-[#9AA8C3]">
              Campus Lost &amp; Found Recovery Network
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/auth/login" className="text-[#5B93FF] hover:underline">
              Sign In
            </Link>
            <Link to="/auth/register" className="text-[#5B93FF] hover:underline">
              Register
            </Link>
            <Link {...actionLinkProps("/browse")} className="text-[#5B93FF] hover:underline">
              Browse Items
            </Link>
            <Link {...actionLinkProps("/reports/lost")} className="text-[#5B93FF] hover:underline">
              Report Lost
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
