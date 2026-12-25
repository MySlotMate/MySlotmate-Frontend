import type { EventDTO } from "./api";

/** platform_settings.booking_fee — the guest-paid fee on top of the tickets. */
export type BookingFee = {
  type?: "flat" | "percentage";
  amount_cents?: number;
  percentage?: number;
};

/**
 * The guest fee for one booking with this ticket total — Go's
 * BookingFeeConfig.FeeCents exactly: free pays nothing, a flat fee is charged
 * once per booking, a percentage floors to whole rupees. Always call it on the
 * whole booking's tickets (price × guests), never per ticket × guests: the
 * floor makes those differ. Must match the server, or the wallet top-up on the
 * payment step comes up short.
 */
export function bookingFeeCents(
  ticketCents: number,
  fee: BookingFee | null | undefined,
): number {
  if (ticketCents <= 0 || !fee) return 0;
  if (fee.type === "percentage") {
    const pct = fee.percentage ?? 0;
    return pct > 0 ? Math.floor((ticketCents * pct) / 10000) * 100 : 0;
  }
  return Math.max(0, fee.amount_cents ?? 0);
}

/** What the guest pays for these tickets, fee included. */
export const allInCents = (
  ticketCents: number,
  fee: BookingFee | null | undefined,
) => ticketCents + bookingFeeCents(ticketCents, fee);

/** The fee this event carries: none when guests pay the host's own UPI. */
export const feeForEvent = <T>(
  event: Pick<EventDTO, "payment_mode"> | null | undefined,
  fee: T,
): T | null => (event?.payment_mode === "upi" ? null : fee);

/**
 * Display price label for an event card. Accounts for ticket tiers: a tiered
 * event stores price_cents = 0 with the real prices in price_tiers, so we show
 * the cheapest tier ("₹500") instead of falsely reading it as Free. This is
 * the host's advertised price: the guest booking fee is added only in the
 * payment step's breakdown, never on a listing.
 */
export function eventPriceLabel(
  event: Pick<EventDTO, "is_free" | "price_cents" | "price_tiers">,
): string {
  if (event.is_free) return "Free";

  const tiers = event.price_tiers ?? [];
  if (tiers.length > 0) {
    const prices = tiers.map((t) => t.price_cents);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    // Append "+" when tiers span more than one price so the card signals a
    // "from" / dynamic price rather than a single fixed one.
    const suffix = max > min ? "+" : "";
    return `₹${Math.round(min / 100)}${suffix}`;
  }

  if (!event.price_cents) return "Free";
  return `₹${Math.round(event.price_cents / 100)}`;
}
