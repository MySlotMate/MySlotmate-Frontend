import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Get Verified as a Host",
  description:
    "Verify your identity once to host paid events on Myslotmate, and 1:1 sessions as a professional host. Free events don't need verification.",
  alternates: { canonical: "/become-host" },
  openGraph: {
    title: "Get Verified as a Host | Myslotmate",
    description:
      "Verify your identity once to host paid events on Myslotmate, and 1:1 sessions as a professional host.",
    url: "/become-host",
  },
};

export default function BecomeHostLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
