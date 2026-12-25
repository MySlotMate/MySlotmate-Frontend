import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BOOST_AVAILABLE } from "~/lib/boostSwitch";

export const metadata: Metadata = {
  title: "Boost access · Host",
  robots: { index: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  // Old links and bookmarks go to the dashboard while Boost is off.
  if (!BOOST_AVAILABLE) redirect("/host-dashboard");
  return children;
}
