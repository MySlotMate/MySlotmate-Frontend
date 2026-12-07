import type { EventDTO } from "~/lib/api";

/** Shared styling + data helpers for the public (logged-out) website. */

export const GRADIENT =
  "bg-gradient-to-r from-[#7B2FFF] via-[#A020F0] to-[#BF00FF]";
export const SURFACE = "border border-white/[0.06] bg-[#121426]";

// Recurring events keep their first `time`, so prefer the next open date.
export const whenOf = (e: EventDTO) =>
  new Date(e.next_available_date ?? e.time);

/** The event's cover, or null: render it with <EventCover>, never a stock photo. */
export const coverOf = (e: EventDTO) => e.cover_image_url ?? null;

/** Upcoming, bookable events, soonest first. */
export function upcomingEvents(events: EventDTO[] | undefined) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return (events ?? [])
    .filter((e) => !e.is_private && whenOf(e) >= startOfToday)
    .sort((a, b) => whenOf(a).getTime() - whenOf(b).getTime());
}

/**
 * Short place for a card: "Online", or the first and last meaningful parts
 * of the address ("Umrangso, Dima Hasao, Assam, 788931, India" → "Umrangso,
 * Assam"). Pincodes and "India" are dropped. Empty when unknown.
 */
export function placeOf(e: Pick<EventDTO, "is_online" | "location">) {
  if (e.is_online) return "Online";
  const parts = (e.location ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p && !/^\d+$/.test(p) && p.toLowerCase() !== "india")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  if (parts.length <= 2) return parts.join(", ");
  return `${parts[0]}, ${parts[parts.length - 1]}`;
}

export const isOneOnOne = (e: EventDTO) => e.session_type === "one_on_one";
