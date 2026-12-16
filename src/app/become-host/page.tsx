"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth } from "~/utils/firebase";
import { Navbar } from "~/components";
import { Home } from "~/components";
import { SharedEventsCard } from "~/components/host-dashboard";
import HostApplyFlow from "~/components/become-host/HostApplyFlow";
import { FiCheck, FiShield, FiUsers } from "react-icons/fi";
import { BadgeCheck, Hourglass, SearchCheck } from "lucide-react";
import { useApplicationStatus } from "~/hooks/useApi";

/**
 * Become a host. People who have already applied see where their
 * application stands; everyone else gets the two-path application
 * (community host or verified professional).
 */
export default function BecomeHostPage() {
  const router = useRouter();
  const [, loadingAuth] = useAuthState(auth);
  const [mounted, setMounted] = useState(false);
  const [storedUserId, setStoredUserId] = useState<string | null>(null);
  // A turned-down applicant can apply again; that replaces every answer.
  const [reapplying, setReapplying] = useState(false);
  useEffect(() => {
    setMounted(true);
    setStoredUserId(localStorage.getItem("msm_user_id"));
  }, []);
  const validUserId =
    storedUserId && storedUserId !== "existing" ? storedUserId : null;

  const { data: applicationStatus, isLoading: statusLoading } =
    useApplicationStatus(validUserId);

  if (!mounted || loadingAuth || (validUserId && statusLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080914]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#B57BFF] border-t-transparent" />
      </div>
    );
  }

  /* ---- guard: show status if user has already applied (not in draft) ---- */
  const hasExistingApplication =
    applicationStatus?.status?.application_status &&
    applicationStatus.status.application_status !== "draft";

  if (
    !statusLoading &&
    hasExistingApplication &&
    applicationStatus.status!.application_status === "rejected" &&
    !reapplying
  ) {
    const reason = applicationStatus.status!.rejection_reason?.trim();
    return (
      <>
        <Navbar dark />
        <main className="relative flex min-h-screen flex-col items-center justify-start overflow-hidden bg-[#080914] pt-10 pb-16">
          <div className="pointer-events-none absolute top-[-10%] left-[-10%] h-[600px] w-[600px] rounded-full bg-[#7038F5]/15 blur-[120px]" />
          <div className="relative z-10 w-full max-w-lg px-4">
            <div className="mb-8 text-center">
              <h1 className="font-outfit text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Your application wasn&apos;t approved
              </h1>
              <p className="mt-2.5 text-sm font-medium text-white/55">
                {reason
                  ? "Here's what our team said. You can fix it and apply again."
                  : "Our team couldn't approve it this time. You can update your answers and apply again."}
              </p>
            </div>

            {reason && (
              <div className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-5">
                <p className="text-xs font-bold tracking-wide text-red-300 uppercase">
                  Reason
                </p>
                <p className="mt-2 text-sm whitespace-pre-line text-white/85">
                  {reason}
                </p>
              </div>
            )}

            <div className="mb-6">
              <SharedEventsCard />
            </div>

            <button
              onClick={() => {
                setReapplying(true);
                window.scrollTo({ top: 0 });
              }}
              className="w-full rounded-2xl bg-gradient-to-r from-[#7038F5] to-[#B724EA] px-8 py-4 text-sm font-bold text-white transition-all hover:brightness-110 active:scale-95"
            >
              Apply again
            </button>
            <p className="mt-4 text-center text-xs text-white/45">
              Questions?{" "}
              <a
                href="mailto:support@myslotmate.com"
                className="font-semibold text-[#D8B4FE] hover:text-white"
              >
                Email support@myslotmate.com
              </a>
            </p>
          </div>
        </main>
        <Home.Footer dark />
      </>
    );
  }

  if (!statusLoading && hasExistingApplication && !reapplying) {
    const status = applicationStatus.status!.application_status;
    const statusConfig = {
      pending: {
        title: "Your application is under review",
        description:
          "We've received your host application and our team is reviewing your profile. This usually takes 24 to 48 hours. You can already host free events meanwhile.",
        icon: <Hourglass className="h-7 w-7 text-amber-300" />,
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
        badgeColor: "bg-amber-500/15 text-amber-300",
      },
      under_review: {
        title: "Your application is under review",
        description:
          "We're checking your profile so guests get the best experience. We'll let you know as soon as there's a decision.",
        icon: <SearchCheck className="h-7 w-7 text-[#D8B4FE]" />,
        bgColor: "bg-[#9B30FF]/10",
        borderColor: "border-[#9B30FF]/30",
        badgeColor: "bg-[#9B30FF]/20 text-[#D8B4FE]",
      },
      approved: {
        title: "You're approved",
        description:
          "You're a verified host now. Sell tickets, get paid to your bank and run everything from your host dashboard.",
        icon: <BadgeCheck className="h-7 w-7 text-emerald-300" />,
        bgColor: "bg-emerald-500/10",
        borderColor: "border-emerald-500/30",
        badgeColor: "bg-emerald-500/15 text-emerald-300",
      },
    };

    const config =
      statusConfig[status as keyof typeof statusConfig] || statusConfig.pending;

    return (
      <>
        <Navbar dark />
        <main className="relative flex min-h-screen flex-col items-center justify-start overflow-hidden bg-[#080914] pt-10 pb-16">
          {/* Ambient Background */}
          <div className="pointer-events-none absolute top-[-10%] left-[-10%] h-[600px] w-[600px] rounded-full bg-[#7038F5]/15 blur-[120px]" />

          <div className="relative z-10 w-full max-w-lg px-4">
            <div className="animate-in fade-in duration-500">
              {/* Header Section */}
              <div className="mb-8 text-center">
                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-[#131328] ring-1 ring-white/10">
                  {config.icon}
                </div>
                <h1 className="font-outfit text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {config.title}
                </h1>
                <p className="mt-2.5 text-sm font-medium text-white/55">
                  {config.description}
                </p>
              </div>

              {/* Co-host invitations — these do not wait on host approval, so a
                  half-onboarded host can still accept one from here. */}
              <div className="mb-6">
                <SharedEventsCard />
              </div>

              {/* Refined Glassmorphic Card */}
              <div className="overflow-hidden rounded-[2rem] border border-white/[0.06] bg-[#131328] p-8 sm:p-10">
                <div className="space-y-8">
                  {/* Step 1: Submitted */}
                  <div className="relative flex gap-6">
                    <div className="absolute top-10 bottom-[-32px] left-[15px] w-[1px] bg-gradient-to-b from-green-500/40 to-white/10" />
                    <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/100 text-white ">
                      <FiCheck className="h-4 w-4" />
                    </div>
                    <div className="pt-0.5">
                      <h4 className="text-sm font-bold text-white">
                        Application received
                      </h4>
                      <p className="mt-1 text-xs font-medium text-white/45">
                        We have your answers.
                      </p>
                    </div>
                  </div>

                  {/* Step 2: Review */}
                  <div className="relative flex gap-6">
                    <div className="absolute top-10 bottom-[-32px] left-[15px] w-[1px] bg-white/10" />
                    <div
                      className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-500 ${
                        status === "approved"
                          ? "bg-emerald-500/100 text-white"
                          : "bg-[#9B30FF] text-white shadow-lg ring-4 shadow-[#9B30FF]/30 ring-[#9B30FF]/10"
                      }`}
                    >
                      {status === "approved" ? (
                        <FiCheck className="h-4 w-4" />
                      ) : (
                        <div className="h-2 w-2 animate-pulse rounded-full bg-white" />
                      )}
                    </div>
                    <div className="pt-0.5">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-white">
                          Team review
                        </h4>
                        {status !== "approved" && (
                          <span className="rounded-full bg-[#9B30FF]/15 px-2 py-0.5 text-[11px] font-semibold text-[#D8B4FE] ring-1 ring-[#9B30FF]/20">
                            In progress
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-medium text-white/45">
                        {status === "approved"
                          ? "Checked and approved by our team."
                          : "Checking your identity and details."}
                      </p>
                    </div>
                  </div>

                  {/* Step 3: Access */}
                  <div className="relative flex gap-6">
                    <div
                      className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-500 ${
                        status === "approved"
                          ? "bg-emerald-500/100 text-white"
                          : "border-2 border-white/10 bg-[#131328] text-white/25"
                      }`}
                    >
                      {status === "approved" ? (
                        <FiCheck className="h-4 w-4" />
                      ) : (
                        <FiShield className="h-4 w-4 opacity-30" />
                      )}
                    </div>
                    <div className="pt-0.5">
                      <h4
                        className={`text-sm font-bold ${status === "approved" ? "text-white" : "text-white/30"}`}
                      >
                        Verified host
                      </h4>
                      <p
                        className={`mt-1 text-xs font-medium ${status === "approved" ? "text-white/45" : "text-white/25"}`}
                      >
                        {status === "approved"
                          ? "Ticket sales and payouts are unlocked."
                          : "Unlocks ticket sales and payouts."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Refined CTA / Footer Section */}
                <div className="mt-10 border-t border-white/10 pt-8">
                  {status === "approved" ? (
                    <div className="space-y-3">
                      <button
                        onClick={() => router.push("/host-dashboard")}
                        className="w-full rounded-2xl bg-gradient-to-r from-[#7038F5] to-[#B724EA] px-8 py-4 text-sm font-semibold text-white transition-all hover:brightness-110 active:scale-95"
                      >
                        Go to host dashboard
                      </button>
                      <button
                        onClick={() =>
                          router.push("/host-dashboard/experiences/new")
                        }
                        className="w-full rounded-2xl border border-white/10 px-8 py-3.5 text-sm font-semibold text-white/85 transition hover:bg-white/[0.05]"
                      >
                        Create an event
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-2xl bg-[#121426] p-4 ring-1 ring-white/10">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1B1C33]">
                          <FiUsers className="h-5 w-5 text-[#D8B4FE]" />
                        </div>
                        <div>
                          <p className="text-xs leading-none text-white/45">
                            Usually takes
                          </p>
                          <p className="mt-1 text-sm font-semibold text-white/80">
                            24 to 48 hours
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          window.open("mailto:support@myslotmate.com")
                        }
                        className="text-sm font-semibold text-white/55 hover:text-white"
                      >
                        Need help?
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Minimalist Return Link */}
              <div className="mt-12 text-center">
                <button
                  onClick={() => router.push("/")}
                  className="text-sm font-medium text-white/50 transition hover:text-white"
                >
                  Back to home
                </button>
              </div>
            </div>
          </div>
        </main>
        <Home.Footer dark />
      </>
    );
  }

  return (
    <>
      <Navbar dark />
      <main className="min-h-screen bg-[#080914] font-[family-name:var(--font-inter)] text-white">
        {validUserId && (
          <div className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-6">
            <SharedEventsCard />
          </div>
        )}
        <HostApplyFlow />
        <Home.Footer dark />
      </main>
    </>
  );
}
