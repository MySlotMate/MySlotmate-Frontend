"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useStoredAuth } from "~/hooks/useStoredAuth";
import {
  cancelProAutopay,
  getProStatus,
  proDate,
  proOpen,
  startProAutopay,
  startProCheckout,
  verifyProAutopay,
  verifyProPayment,
  type ProPlanId,
  type ProStatus,
} from "~/lib/pro";
import { loadRazorpay } from "~/lib/razorpay";

const key = (uid: string | null) => ["host-pro", uid] as const;

/** The signed-in host's plan. */
export function useHostPro() {
  const { userId } = useStoredAuth();
  const uid = userId && userId !== "existing" ? userId : null;
  const query = useQuery({
    queryKey: key(uid),
    queryFn: getProStatus,
    enabled: Boolean(uid),
    staleTime: 60_000,
  });
  return {
    ...query,
    /**
     * Show Pro features locked. Only once the server says so: while loading,
     * or if the plan can't be read, nothing is locked here and the server
     * still refuses what the plan doesn't include.
     */
    locked: query.data?.active === false && query.data.available !== false,
    /** Show Pro at all. False until the server says so. */
    open: query.data ? proOpen(query.data) : false,
  };
}

const NOT_CONFIRMED =
  "We couldn't confirm the payment yet. If money left your account, Pro turns on shortly. Don't pay again.";

/** What Razorpay's checkout takes to approve a repeating payment. */
type SubscriptionCheckout = new (options: {
  key: string;
  name: string;
  description: string;
  subscription_id: string;
  notes: Record<string, string>;
  theme: { color: string };
  handler: (r: {
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => void;
  modal: { ondismiss: () => void };
}) => { open: () => void };

/**
 * Buys Pro with Razorpay: `buy` pays once, `renew` approves automatic renewal
 * in a UPI app or with a card. Pro unlocks when the payment goes through.
 */
export function useBuyPro(onDone?: () => void) {
  const { userId } = useStoredAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const finish = (status: ProStatus, message: string) => {
    queryClient.setQueryData(key(userId), status);
    toast.success(message);
    onDone?.();
  };
  const failed = () => {
    toast.error("The payment didn't start. Please try again.");
    // It may have been bought or set up in another tab.
    void queryClient.invalidateQueries({ queryKey: key(userId) });
    setBusy(false);
  };
  /** Runs the confirm step after checkout closes. */
  const confirm = (work: Promise<void>) =>
    void work
      .catch(() => toast.error(NOT_CONFIRMED))
      .finally(() => setBusy(false));

  const buy = async (plan: ProPlanId) => {
    setBusy(true);
    try {
      const order = await startProCheckout(plan);
      const done = async (r: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        const status = await verifyProPayment(order.payment_id, r);
        finish(
          status,
          status.active_until
            ? `You're on Pro until ${proDate(status.active_until)}.`
            : "You're on Pro.",
        );
      };
      // Local test version only: the live server never sends this key, and
      // checks the signature of every payment.
      if (order.key_id === "mock") {
        await done({
          razorpay_order_id: order.order_id,
          razorpay_payment_id: "pay_mock",
          razorpay_signature: "mock",
        });
        setBusy(false);
        return;
      }
      await loadRazorpay();
      new window.Razorpay({
        key: order.key_id,
        amount: order.amount_cents,
        currency: order.currency,
        name: "Myslotmate",
        description: `Pro, ${plan}`,
        order_id: order.order_id,
        theme: { color: "#A020F0" },
        handler: (r) => confirm(done(r)),
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch {
      failed();
    }
  };

  const renew = async (plan: ProPlanId) => {
    setBusy(true);
    try {
      const order = await startProAutopay(plan);
      const done = async (r: {
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        const status = await verifyProAutopay(order.autopay_id, r);
        const next = status.autopay?.next_charge_at;
        finish(
          status,
          order.starts_at
            ? `Automatic renewal is on. First payment on ${proDate(order.starts_at)}.`
            : next
              ? `You're on Pro. It renews on ${proDate(next)}.`
              : "You're on Pro.",
        );
      };
      // Local test version only, as above.
      if (order.key_id === "mock") {
        await done({
          razorpay_payment_id: "pay_mock",
          razorpay_signature: "mock",
        });
        setBusy(false);
        return;
      }
      await loadRazorpay();
      const Checkout = window.Razorpay as unknown as SubscriptionCheckout;
      new Checkout({
        key: order.key_id,
        name: "Myslotmate",
        description: `Pro, renews ${plan}`,
        subscription_id: order.subscription_id,
        // Lets the server tell this payment from a wallet top-up.
        notes: { pro_autopay_id: order.autopay_id },
        theme: { color: "#A020F0" },
        handler: (r) => confirm(done(r)),
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch {
      failed();
    }
  };
  return { buy, renew, busy };
}

/** Turns automatic renewal off. Pro stays until the time paid for ends. */
export function useStopAutopay() {
  const { userId } = useStoredAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelProAutopay,
    onSuccess: (status) => {
      queryClient.setQueryData(key(userId), status);
      toast.success("Automatic renewal is off. No more payments.");
    },
    onError: () =>
      toast.error(
        "We couldn't turn off automatic renewal. It's still on. Please try again.",
      ),
  });
}
