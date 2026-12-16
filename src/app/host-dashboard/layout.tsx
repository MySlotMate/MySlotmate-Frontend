import type { Metadata } from "next";
import HostShell from "~/components/host-dashboard/HostShell";

export const metadata: Metadata = {
  title: "Host dashboard",
  robots: { index: false },
};

/** Every host page shares one shell, so the navigation never remounts. */
export default function HostDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <HostShell>{children}</HostShell>;
}
