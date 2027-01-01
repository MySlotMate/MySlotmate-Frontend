"use client";
import * as components from "../components";
import { MoodProvider } from "~/context/MoodContext";
import WebsiteNav from "~/components/website/WebsiteNav";
import { useStoredAuth } from "~/hooks/useStoredAuth";
import { useHydrated } from "~/hooks/useHydrated";
import type { EventDTO, PublicHostProfileDTO } from "~/lib/api";
import type { HomepageMarketingConfig } from "~/components/home/ShowcaseSections";

/**
 * The signed-in home feed. Its own module so HomeClient loads it (the navbar,
 * the feed) with next/dynamic only for signed-in users: the
 * logged-out homepage that ad traffic lands on never downloads it
 * (CRO report S1).
 */
export default function SignedInHome({
  initialEvents,
  initialHosts,
  initialMarketingConfig,
  featuredIds,
}: {
  initialEvents: EventDTO[];
  initialHosts: PublicHostProfileDTO[];
  initialMarketingConfig: HomepageMarketingConfig | null;
  featuredIds: string[] | null;
}) {
  // Signed-out visitors get no app sidebar (AppSidebar), so they need the
  // website header with "Log in"; same split as the event page.
  const { userId } = useStoredAuth();
  const appChrome = useHydrated() && Boolean(userId);

  return (
    <MoodProvider>
      <main
        className="flex min-h-screen flex-col items-center overflow-x-clip bg-[#080914] text-white max-md:pb-28"
      >
        {appChrome ? (
          <components.Navbar dark />
        ) : (
          <div className="msm-visitor-nav w-full">
            <WebsiteNav />
          </div>
        )}

        {/* The hero carousel uses h2s, so the page's one H1 is for screen readers and search. */}
        <h1 className="sr-only">
          Book events, treks and workshops across Northeast India
        </h1>

        <div className="w-full">
          <components.Home.HomeFeed
            initialEvents={initialEvents}
            initialHosts={initialHosts}
            initialMarketingConfig={initialMarketingConfig}
            featuredIds={featuredIds}
          />
          {/* <div ref={filterBarRef} className="w-full site-x">
            <div className="mx-auto flex w-full max-w-[1120px] justify-start">
              {mounted ? <FilterBar /> : null}
            </div>
          </div>
          <div className="w-full">
            <components.Home.Trending />
          </div>
          <div className="w-full">
            <components.Home.AllHosts currentHostId={hostId} />
          </div> */}
        </div>

        <div className="flex w-full flex-col gap-14">
          <components.Home.Footer dark />
        </div>
      </main>
    </MoodProvider>
  );
}
