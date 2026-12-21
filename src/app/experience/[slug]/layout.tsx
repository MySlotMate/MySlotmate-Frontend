import { type Metadata } from "next";
import type { EventDTO } from "~/lib/api";
import { getPublicEvent } from "~/lib/server-api";

type Props = {
  params: Promise<{ slug: string }>;
  children: React.ReactNode;
};

function clamp(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    // Shares one request with `page.tsx` via React cache() — see getPublicEvent.
    const event = await getPublicEvent(slug);
    if (!event?.title) return {};

    const description = clamp(
      event.hook_line ??
        event.description ??
        `Book ${event.title} and other unique experiences on Myslotmate.`,
    );

    return {
      title: event.title,
      description,
      alternates: { canonical: `/experience/${slug}` },
      twitter: {
        card: "summary_large_image",
        title: event.title,
        description,
        images: event.cover_image_url
          ? [event.cover_image_url]
          : ["/og-image.jpg"],
      },
      openGraph: {
        title: `${event.title} | Myslotmate`,
        description,
        url: `/experience/${slug}`,
        images: event.cover_image_url
          ? [{ url: event.cover_image_url }]
          : undefined,
      },
    };
  } catch {
    return {};
  }
}

function eventJsonLd(e: EventDTO) {
  const url = `https://www.myslotmate.com/experience/${e.slug}`;
  const prices = e.price_tiers?.length
    ? e.price_tiers.map((t) => t.price_cents)
    : [e.price_cents ?? 0];
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    description: clamp(e.hook_line ?? e.description ?? e.title, 500),
    image: e.cover_image_url ?? undefined,
    // ponytail: next date only for recurring events; add eventSchedule if needed.
    startDate: e.next_available_date ?? e.time,
    endDate:
      !e.is_recurring && e.end_time
        ? e.end_time
        : e.duration_minutes
          ? new Date(
              Date.parse(e.next_available_date ?? e.time) +
                e.duration_minutes * 60_000,
            ).toISOString()
          : undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: `https://schema.org/${e.is_online ? "Online" : "Offline"}EventAttendanceMode`,
    location: e.is_online
      ? { "@type": "VirtualLocation", url }
      : {
          "@type": "Place",
          name: e.location ?? "Shared after booking",
          address: e.location ?? "Northeast India",
        },
    offers: {
      "@type": "Offer",
      url,
      price: e.is_free ? 0 : Math.min(...prices) / 100,
      priceCurrency: "INR",
      availability: "https://schema.org/InStock",
    },
    organizer: { "@id": "https://www.myslotmate.com/#organization" },
  };
}

/**
 * Deliberately holds NO client components.
 *
 * `loading.tsx` is a Suspense fallback rendered *inside* this layout, so the
 * router must load every client chunk this layout references before it can
 * paint the skeleton. Rendering <Navbar /> here (it calls useAuthState, which
 * pulls Firebase) pushed the skeleton's paint cost from 6 chunks / 343 KB to
 * 21 chunks / 799 KB — 146 KB of it Firebase — and the instant paint was lost.
 * The Navbar therefore stays in the pages; `loading.tsx` draws a matching
 * static header instead.
 */
export default async function ExperienceDetailLayout({
  children,
  params,
}: Props) {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  return (
    <>
      {event?.title && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            // Host-written text: escape "<" so it cannot close the script tag.
            __html: JSON.stringify(eventJsonLd(event)).replace(/</g, "\\u003c"),
          }}
        />
      )}
      {children}
    </>
  );
}
