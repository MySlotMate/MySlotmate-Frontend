/**
 * Ad attribution. A visitor who lands from an ad link (e.g. Meta, with
 * ?utm_source=…&utm_campaign=…) has those tags kept for 30 days, and the
 * booking they make sends them to the server (POST /bookings/ "utm") so the
 * admin can see bookings and revenue per campaign / ad set / ad.
 * Last click wins: a newer ad link replaces older tags.
 */

const KEY = "msm_utm";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const TAGS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
] as const;

export type Utm = Partial<Record<(typeof TAGS)[number], string>>;

/** Saves the current URL's utm_* tags, if it has any. */
export function captureUtm() {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const utm: Utm = {};
    for (const tag of TAGS) {
      const v = params.get(tag)?.trim();
      if (v) utm[tag] = v.slice(0, 200);
    }
    if (Object.keys(utm).length === 0) return;
    localStorage.setItem(KEY, JSON.stringify({ utm, at: Date.now() }));
  } catch {
    // Storage blocked (private mode): attribution is optional.
  }
}

/** The saved tags, or undefined when none or older than 30 days. */
export function getUtm(): Utm | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const { utm, at } = JSON.parse(raw) as { utm: Utm; at: number };
    if (Date.now() - at > MAX_AGE_MS) return undefined;
    return utm;
  } catch {
    return undefined;
  }
}
