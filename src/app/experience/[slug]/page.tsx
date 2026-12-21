import type { EventDTO } from "~/lib/api";
import { isEventEnded } from "~/lib/eventEnded";
import {
  fetchPublicList,
  getBookingFee,
  getPublicEvent,
} from "~/lib/server-api";
import ExperienceDetailClient from "./ExperienceDetailClient";

export const revalidate = 300;

export default async function ExperienceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [initialEvent, bookingFee] = await Promise.all([
    getPublicEvent(slug),
    getBookingFee(),
  ]);
  // Past pages stay live and point visitors to what they can still book.
  const similar =
    initialEvent && isEventEnded(initialEvent)
      ? (await fetchPublicList<EventDTO>("/events/"))
          .filter((e) => e.id !== initialEvent.id && !isEventEnded(e))
          // Same mood first.
          .sort(
            (a, b) =>
              Number(b.mood === initialEvent.mood) -
              Number(a.mood === initialEvent.mood),
          )
          .slice(0, 3)
      : [];
  return (
    <ExperienceDetailClient
      params={params}
      initialEvent={initialEvent}
      initialBookingFee={bookingFee}
      similar={similar}
    />
  );
}
