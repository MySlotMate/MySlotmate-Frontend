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
import { LANDING_PAGE_ENABLED } from "~/lib/features";
import ProductHome from "./SignedInHome";

// With the landing page on, the feed is for signed-in users only (needs
// localStorage auth), so it is never server-rendered there.
const SignedInHome = dynamic(() => import("./SignedInHome"), { ssr: false });

/**
 * Client half of the home page. The server half (`page.tsx`) fetches the
 * events/hosts/marketing config so the first paint is real content — without
 * that, `ShowcaseSections` renders its hardcoded marketing fallbacks and they
 * end up in the shipped HTML.
 */
export default function HomeClient(props: HomeClientProps) {
  // Landing page off (the default): "/" is the product homepage for everyone,
  // server-rendered, so a visitor browses without signing in.
  if (!LANDING_PAGE_ENABLED) {
    return <OpenHome {...props} />;
  }
  return <LandingOrFeed {...props} />;
}

type HomeClientProps = {
  initialEvents: EventDTO[];
  initialHosts: PublicHostProfileDTO[];
  initialMarketingConfig: HomepageMarketingConfig | null;
  initialBookingFee: BookingFee | null;
  featuredIds: string[] | null;
};

/**
 * The pre-paint flag (layout.tsx) hides the visitor header for signed-in
 * users. Drop it only for a visitor who turns out to be signed out.
 */
function useClearAuthedFlag() {
  const { userId } = useStoredAuth();
  const hydrated = useHydrated();
  useEffect(() => {
    if (hydrated && !userId) delete document.documentElement.dataset.authed;
  }, [hydrated, userId]);
}

function OpenHome({
  initialEvents,
  initialHosts,
  initialMarketingConfig,
  initialBookingFee,
  featuredIds,
}: HomeClientProps) {
  useBookingFee(initialBookingFee);
  useClearAuthedFlag();
  return (
    <ProductHome
      initialEvents={initialEvents}
      initialHosts={initialHosts}
      initialMarketingConfig={initialMarketingConfig}
      featuredIds={featuredIds}
    />
  );
}

/** The old split: landing page for signed-out visitors, feed for signed-in. */
function LandingOrFeed({
  initialEvents,
  initialHosts,
  initialMarketingConfig,
  initialBookingFee,
  featuredIds,
}: HomeClientProps) {
  // Seeds the query cache with the guest fee for the payment step.
  useBookingFee(initialBookingFee);
  const { userId } = useStoredAuth();
  // Auth lives in localStorage, so the server can't know it. Only the first
  // render after a full page load has to match the server's (public) HTML;
  // on in-app navigation `hydrated` is already true, so a signed-in user
  // goes straight to the feed instead of flashing the public site.
  const hydrated = useHydrated();
  const showFeed = hydrated && Boolean(userId);
  useClearAuthedFlag();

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
