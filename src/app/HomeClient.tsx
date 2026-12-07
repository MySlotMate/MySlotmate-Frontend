"use client";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { useStoredAuth } from "~/hooks/useStoredAuth";
import WebsiteHome from "~/components/website/WebsiteHome";
import type { EventDTO, PublicHostProfileDTO } from "~/lib/api";
import type { HomepageMarketingConfig } from "~/components/home/ShowcaseSections";
import { useHydrated } from "~/hooks/useHydrated";
import { useBookingFee } from "~/hooks/useApi";
import type { BookingFee } from "~/lib/price";

// Signed-in only (needs localStorage auth), so never server-rendered, and
// logged-out visitors never download it.
const SignedInHome = dynamic(() => import("./SignedInHome"), { ssr: false });

/**
 * Client half of the home page. The server half (`page.tsx`) fetches the
 * events/hosts/marketing config so the first paint is real content — without
 * that, `ShowcaseSections` renders its hardcoded marketing fallbacks and they
 * end up in the shipped HTML.
 */
export default function HomeClient({
  initialEvents,
  initialHosts,
  initialMarketingConfig,
  initialBookingFee,
  featuredIds,
}: {
  initialEvents: EventDTO[];
  initialHosts: PublicHostProfileDTO[];
  initialMarketingConfig: HomepageMarketingConfig | null;
  initialBookingFee: BookingFee | null;
  featuredIds: string[] | null;
}) {
  // Seeds the query cache so every card's price includes the fee on first paint.
  useBookingFee(initialBookingFee);
  const { userId } = useStoredAuth();
  // Auth lives in localStorage, so the server can't know it. Only the first
  // render after a full page load has to match the server's (public) HTML;
  // on in-app navigation `hydrated` is already true, so a signed-in user
  // goes straight to the feed instead of flashing the public site.
  const hydrated = useHydrated();
  const showFeed = hydrated && Boolean(userId);
  // The pre-paint flag (layout.tsx) hides the public site for signed-in
  // users. Drop it only for a visitor who turns out to be signed out.
  useEffect(() => {
    if (hydrated && !userId) delete document.documentElement.dataset.authed;
  }, [hydrated, userId]);

  if (!showFeed) {
    return (
      <div className="msm-visitor-only">
        <WebsiteHome
          initialEvents={initialEvents}
          initialHosts={initialHosts}
        />
      </div>
    );
  }

  return (
    <SignedInHome
      initialEvents={initialEvents}
      initialHosts={initialHosts}
      initialMarketingConfig={initialMarketingConfig}
      featuredIds={featuredIds}
    />
  );
}
