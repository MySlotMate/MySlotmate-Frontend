import type { EventDTO } from "./api";

/**
 * GA4 e-commerce events for the booking funnel (CRO report T1), pushed to the
 * dataLayer that the GTM containers in app/layout.tsx read:
 *
 *   view_item         event page shown
 *   add_to_cart       "Book slots" clicked
 *   begin_checkout    payment step shown
 *   add_payment_info  Pay clicked (details valid)
 *   purchase          booking created and confirmed by the server
 *
 * Amounts are what the guest pays, fee included, in rupees. GTM needs GA4 /
 * Google Ads tags triggered on these event names to forward them anywhere.
 */

type Item = {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_variant?: string;
  price: number;
  quantity: number;
};

type Ecommerce = {
  currency: "INR";
  value: number;
  items: Item[];
  transaction_id?: string;
  payment_type?: string;
  coupon?: string;
};

type DataLayerWindow = Window & { dataLayer?: unknown[] };

export function track(
  event:
    | "view_item"
    | "add_to_cart"
    | "begin_checkout"
    | "add_payment_info"
    | "purchase",
  ecommerce: Ecommerce,
) {
  if (typeof window === "undefined") return;
  // GTM runs its tags inside dataLayer.push; a failing tag must never break
  // the booking it is called from (purchase fires mid-checkout).
  try {
    const w = window as DataLayerWindow;
    w.dataLayer = w.dataLayer ?? [];
    w.dataLayer.push({ ecommerce: null }); // GA4: clear the previous event's items
    w.dataLayer.push({ event, ecommerce });
  } catch (err) {
    console.error("analytics:", err);
  }
}

/** One funnel step's payload: `unitCents` per ticket, `totalCents` all-in. */
export function ecommerceFor(
  event: Pick<EventDTO, "id" | "title" | "mood">,
  {
    unitCents,
    quantity = 1,
    totalCents,
    variant,
  }: {
    unitCents: number;
    quantity?: number;
    totalCents: number;
    variant?: string;
  },
): Ecommerce {
  return {
    currency: "INR",
    value: totalCents / 100,
    items: [
      {
        item_id: event.id,
        item_name: event.title,
        ...(event.mood ? { item_category: event.mood } : {}),
        ...(variant ? { item_variant: variant } : {}),
        price: unitCents / 100,
        quantity,
      },
    ],
  };
}
