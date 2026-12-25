// Run: npm run check:price (node --experimental-strip-types scripts/check-price.mjs)
// Same cases as Go's TestBookingFeeSplit (internal/models/platform_settings_test.go):
// the website must price a booking exactly as the server charges it.
import assert from "node:assert/strict";
import {
  allInCents,
  bookingFeeCents,
  eventPriceLabel,
  feeForEvent,
} from "../src/lib/price.ts";

const pct = (percentage) => ({
  type: "percentage",
  percentage,
});
const flat = (amount_cents) => ({
  type: "flat",
  amount_cents,
});

assert.equal(bookingFeeCents(50000, undefined), 0); // still loading / off
assert.equal(bookingFeeCents(50000, {}), 0);
assert.equal(bookingFeeCents(50000, flat(2000)), 2000);
assert.equal(bookingFeeCents(999, flat(1500)), 1500); // flat, not scaled
assert.equal(bookingFeeCents(50000, { amount_cents: 2000 }), 2000); // untyped = flat
assert.equal(bookingFeeCents(50000, pct(5)), 2500);
assert.equal(bookingFeeCents(489900, pct(10)), 48900); // ₹489.90 → ₹489
assert.equal(bookingFeeCents(999, pct(3)), 0); // under a rupee
assert.equal(
  bookingFeeCents(50000, {
    type: "percentage",
    percentage: 2,
    amount_cents: 9999,
  }),
  1000,
);
assert.equal(bookingFeeCents(0, flat(2000)), 0); // free stays free
assert.equal(bookingFeeCents(0, pct(5)), 0);
assert.equal(bookingFeeCents(50000, flat(-500)), 0); // never a discount

// Fee on the whole booking, not per ticket: 2 × ₹4,899 at 10% → ₹979, not 2 × ₹489.
assert.equal(allInCents(2 * 489900, pct(10)), 979800 + 97900);

const event = { is_free: false, price_cents: 489900, price_tiers: [] };
// Cards show the host's price; the fee is added only on the payment step.
assert.equal(eventPriceLabel(event), "₹4899");
assert.equal(eventPriceLabel({ ...event, is_free: true }), "Free");
const tiered = {
  is_free: false,
  price_cents: 0,
  price_tiers: [{ price_cents: 489900 }, { price_cents: 899900 }],
};
assert.equal(eventPriceLabel(tiered), "₹4899+");

// Direct UPI events carry no platform fee; everything else keeps it.
assert.equal(
  allInCents(50000, feeForEvent({ payment_mode: "upi" }, pct(10))),
  50000,
);
assert.equal(
  allInCents(50000, feeForEvent({ payment_mode: "platform" }, pct(10))),
  55000,
);
assert.equal(allInCents(50000, feeForEvent({}, pct(10))), 55000);

console.log("check-price: ok");
