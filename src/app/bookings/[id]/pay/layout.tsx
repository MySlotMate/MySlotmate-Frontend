import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pay the host",
  robots: { index: false, follow: false },
};

export default function PayHostLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
