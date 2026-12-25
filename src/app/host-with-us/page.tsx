import { type Metadata } from "next";
import HostWithUsPage from "~/components/website/host/HostWithUsPage";

export const metadata: Metadata = {
  title: { absolute: "Host an Event for Free in Northeast India | Myslotmate" },
  description:
    "Take bookings, sell tickets and check guests in from one link. For workshops, meetups, classes and one-on-one sessions in Guwahati and across Northeast India. Free to start.",
  alternates: { canonical: "/host-with-us" },
  openGraph: {
    title: "Host an event for free | Myslotmate",
    description:
      "Take bookings and get paid, all from one link. For events and one-on-one sessions.",
    url: "/host-with-us",
  },
};

export default function Page() {
  return <HostWithUsPage />;
}
