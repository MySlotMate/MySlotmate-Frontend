import { apiFetch } from "~/lib/api";

/**
 * Host Pro: the paid plan. Bought on /host-dashboard/subscription or from the
 * pop-up on a locked feature. The backend sells it and enforces the locks
 * (internal/service/pro.go); everything here is what the host sees.
 */

export const SUBSCRIPTION_HREF = "/host-dashboard/subscription";

/** For public pages, which can't ask the server. Same as Go's ProPlans. */
export const PRO_MONTHLY_PRICE = "₹199 + GST";

export type ProPlanId = "monthly" | "yearly";

export interface ProPlan {
  id: ProPlanId;
  /** Before GST. */
  price_cents: number;
  gst_cents: number;
  /** What the host is charged. */
  total_cents: number;
  months: number;
}

export interface ProPayment {
  id: string;
  plan: ProPlanId;
  amount_cents: number;
  paid_at: string;
  period_from: string;
  period_until: string;
  invoice_id: string | null;
  invoice_number: string | null;
}

/**
 * Automatic renewal. `retrying`: a payment failed and is being tried again.
 * `paused`: the host paused it in their UPI app. `failed`: it stopped.
 */
export interface ProAutopay {
  status: "active" | "retrying" | "paused" | "failed";
  plan: ProPlanId;
  amount_cents: number;
  next_charge_at: string | null;
}

export interface ProStatus {
  /** False while our team hasn't opened Pro to this host. */
  available?: boolean;
  active: boolean;
  plan: ProPlanId | null;
  active_until: string | null;
  autopay: ProAutopay | null;
  plans: ProPlan[];
  payments: ProPayment[];
}

export interface ProOrder {
  payment_id: string;
  key_id: string;
  order_id: string;
  amount_cents: number;
  currency: string;
}

export interface ProAutopayOrder {
  autopay_id: string;
  key_id: string;
  subscription_id: string;
  amount_cents: number;
  /** First payment; null = taken on approval. */
  starts_at: string | null;
}

export type ProFeature = "upi" | "cohosts" | "codes" | "private" | "upload";

export const PRO_FEATURES: Record<ProFeature, { title: string; body: string }> =
  {
    upi: {
      title: "Direct UPI payments",
      body: "Guests pay your own UPI, so you get the money right away. No platform fee for them.",
    },
    cohosts: {
      title: "Co-hosting",
      body: "Invite others to manage an event with you.",
    },
    codes: {
      title: "Codes and offers",
      body: "Make % off and free codes for your guests.",
    },
    private: {
      title: "Invite-only events",
      body: "Let in only people with a code, or approve each guest.",
    },
    upload: {
      title: "Guest list upload",
      body: "Book many guests at once from an Excel sheet.",
    },
  };

export const getProStatus = () =>
  apiFetch<ProStatus>("/host/pro/").then((r) => r.data);

export const startProCheckout = (plan: ProPlanId) =>
  apiFetch<ProOrder>("/host/pro/checkout", {
    method: "POST",
    data: { plan },
  }).then((r) => r.data);

export const verifyProPayment = (
  paymentId: string,
  body: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
) =>
  apiFetch<ProStatus>(`/host/pro/payments/${paymentId}/verify`, {
    method: "POST",
    data: body,
  }).then((r) => r.data);

export const startProAutopay = (plan: ProPlanId) =>
  apiFetch<ProAutopayOrder>("/host/pro/autopay", {
    method: "POST",
    data: { plan },
  }).then((r) => r.data);

export const verifyProAutopay = (
  autopayId: string,
  body: { razorpay_payment_id: string; razorpay_signature: string },
) =>
  apiFetch<ProStatus>(`/host/pro/autopay/${autopayId}/verify`, {
    method: "POST",
    data: body,
  }).then((r) => r.data);

export const cancelProAutopay = () =>
  apiFetch<ProStatus>("/host/pro/autopay/cancel", { method: "POST" }).then(
    (r) => r.data,
  );

export const proDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

/**
 * Whether to show this host Pro and direct UPI at all: it's open to them, or
 * they already pay for it.
 */
export const proOpen = (s: ProStatus) =>
  s.available !== false ||
  s.active ||
  Boolean(s.autopay && s.autopay.status !== "failed");

/** What a year saves over paying monthly, in whole percent. */
export function yearlySaving(plans: ProPlan[]): number {
  const m = plans.find((p) => p.id === "monthly");
  const y = plans.find((p) => p.id === "yearly");
  if (!m || !y) return 0;
  return Math.round((1 - y.price_cents / (m.price_cents * y.months)) * 100);
}
