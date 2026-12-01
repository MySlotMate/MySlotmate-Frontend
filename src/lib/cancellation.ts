/**
 * One-line guest-facing copy for an event's cancellation_policy. `noun` names
 * the listing: "session" for one-on-one, "experience" for everything else.
 */
const COPY: Record<string, (noun: string) => string> = {
  flexible: (n) => `Free cancellation up to 24 hours before the ${n} starts.`,
  moderate: (n) => `Free cancellation up to 5 days before the ${n} starts.`,
  strict: (n) => `50% refund up to 1 week before the ${n} starts.`,
  no_refund: (n) => `This ${n} is non-refundable once booked.`,
};

export const cancellationCopy = (
  policy: string | null | undefined,
  noun: "experience" | "session" = "experience",
) => COPY[policy ?? ""]?.(noun) ?? "Standard cancellation policy applies.";
