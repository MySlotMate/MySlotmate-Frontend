import type { EventDTO } from "~/lib/api";

/** Every date of the listing is behind us. Recurring listings never end. */
export function isEventEnded(e: EventDTO, now = Date.now()): boolean {
  if (e.is_recurring || e.schedule_type === "recurring") return false;
  const length = e.end_time
    ? Date.parse(e.end_time) - Date.parse(e.time)
    : (e.duration_minutes ?? 0) * 60_000;
  const starts = [e.time, ...(e.custom_dates ?? []), e.next_available_date]
    .map((d) => Date.parse(d ?? ""))
    .filter((t) => !Number.isNaN(t));
  return Math.max(...starts) + Math.max(length, 0) < now;
}
