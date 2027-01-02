"use client";

import { usePathname } from "next/navigation";
import { useStoredAuth } from "~/hooks/useStoredAuth";
import HomeSidebar from "./HomeSidebar";
import { useHydrated } from "~/hooks/useHydrated";

/**
 * Mounted once in the root layout, so the rail stays put (no remount, no
 * flash) while the user moves between pages. Shows only on the dark,
 * redesigned routes; everything else keeps its own navbar.
 */
export default function AppSidebar() {
  const path = usePathname() ?? "";
  const { userId } = useStoredAuth();
  const mounted = useHydrated();

  // Logged-out visitors get the public website at "/", which has its own nav.
  if (path === "/")
    return mounted && userId ? (
      <HomeSidebar active="home" />
    ) : (
      // Same height as HomeSidebar's header, so the feed doesn't jump.
      <div className="msm-authed-only sticky top-0 z-[210] h-[69px] border-b border-white/[0.06] bg-[#080914]" />
    );
  if (path === "/explore") return <HomeSidebar active="explore" />;
  if (path === "/activities") return <HomeSidebar active="journey" />;
  if (path === "/profile") return <HomeSidebar active="profile" />;
  if (path === "/notifications") return <HomeSidebar active="notifications" />;
  if (path === "/become-host") return <HomeSidebar active="profile" />;
  if (/^\/host\/[^/]+$/.test(path)) return <HomeSidebar active="explore" />;
  if (/^\/experience\/[^/]+\/confirmation$/.test(path))
    return <HomeSidebar active="explore" />;
  // Event pages are public: visitors get the website header instead.
  if (/^\/experience\/[^/]+(\/tickets)?$/.test(path))
    return mounted && userId ? (
      <HomeSidebar active="explore" tabBar={false} />
    ) : null;
  // Public website pages (About, Stories, Host with us): signed-in people
  // keep the app's navigation instead of seeing a "Log in" bar.
  if (path === "/about" || path === "/host-with-us")
    return mounted && userId ? <HomeSidebar active="profile" /> : null;
  if (path === "/blogs" || path.startsWith("/blogs/"))
    return mounted && userId ? <HomeSidebar active="explore" /> : null;
  // Help, legal and account pages: signed-in people keep the app's
  // navigation; visitors get the website header from the page itself.
  if (
    path === "/wallet" ||
    path === "/saved-experiences" ||
    path === "/privacy" ||
    path === "/delete-account" ||
    path === "/host-guide" ||
    path === "/support" ||
    path.startsWith("/support/")
  )
    return mounted && userId ? <HomeSidebar active="profile" /> : null;
  // Booking has its own bottom action bar on mobile.
  if (/^\/(experience\/[^/]+\/book|bookings\/[^/]+\/pay)$/.test(path))
    return <HomeSidebar active="explore" tabBar={false} />;
  return null;
}
