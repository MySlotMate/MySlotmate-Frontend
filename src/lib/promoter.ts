import { env } from "~/env";
import type { PromoterCommissionStatus } from "~/lib/api";

/** Promoters page and Profile links. Unset: on in development, off in production. */
export const PROMOTERS_ENABLED =
  env.NEXT_PUBLIC_ENABLE_PROMOTERS === "true" ||
  (env.NEXT_PUBLIC_ENABLE_PROMOTERS === undefined &&
    process.env.NODE_ENV !== "production");

export const STATUS_LABEL: Record<PromoterCommissionStatus, string> = {
  pending: "Pending",
  earned: "Earned",
  cancelled: "Cancelled",
  paid: "Paid",
};
export const STATUS_TONE: Record<PromoterCommissionStatus, string> = {
  pending: "text-[#A5A8C3]",
  earned: "text-amber-300",
  cancelled: "text-[#777B98] line-through",
  paid: "text-emerald-300",
};

/** The share link for a code. */
export const promoterLink = (code: string) =>
  `https://myslotmate.com/r/${code}`;

/** ₹ from paise, no decimals when whole. */
export const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** "10%" or "₹50 / ticket". */
export const commissionLabel = (kind: string, value: number) =>
  kind === "percent" ? `${value}%` : `${rupees(value)} / ticket`;

/**
 * Promoter links. A visitor who arrives from a promoter's link
 * (myslotmate.com/r/CODE, which lands with ?ref=CODE) has the code kept for
 * 30 days, and the booking they make sends it (POST /bookings/ "promoter_ref")
 * so the host can see which promoter brought it. Latest link wins. A promoter
 * code typed at checkout beats this on the server.
 */

const KEY = "msm_ref";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Saves the current URL's ?ref= code, if it has a valid-looking one. */
export function captureRef() {
  if (typeof window === "undefined") return;
  try {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) saveRef(ref);
  } catch {
    // Attribution is optional.
  }
}

/** Keeps a promoter code; the latest link replaces older ones. */
export function saveRef(code: string) {
  const ref = code.trim();
  if (!/^[A-Za-z0-9]{3,16}$/.test(ref)) return;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ ref: ref.toUpperCase(), at: Date.now() }),
    );
  } catch {
    // Storage blocked (private mode): attribution is optional.
  }
}

/** The saved code, or undefined when none or older than 30 days. */
export function getRef(): string | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const { ref, at } = JSON.parse(raw) as { ref: string; at: number };
    if (Date.now() - at > MAX_AGE_MS) return undefined;
    return ref;
  } catch {
    return undefined;
  }
}
