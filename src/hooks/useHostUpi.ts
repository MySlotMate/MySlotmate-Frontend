"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHostTier } from "~/hooks/useHostTier";
import { useStoredAuth } from "~/hooks/useStoredAuth";
import {
  answerUpiPayment,
  getHostUpiPayments,
  getUpi,
  sendUpiRefund,
  upiNeverArrived,
  type UpiStatus,
} from "~/lib/upi";

/** The UPI account the signed-in host's guests can pay. Verified hosts only. */
export function useHostUpi() {
  const { userId } = useStoredAuth();
  const { isVerified } = useHostTier();
  const uid = userId && userId !== "existing" ? userId : null;
  const queryClient = useQueryClient();
  const key = ["host-upi", uid] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: getUpi,
    enabled: Boolean(uid) && isVerified,
  });
  return {
    ...query,
    saved: (s: UpiStatus) => queryClient.setQueryData(key, s),
  };
}

/**
 * Guest payments on the host's own UPI: to confirm, not found, or to send
 * back. Owner only; the money is in their account.
 */
export function useHostUpiPayments() {
  // Also read on guest pages (notifications), so no host-status call here.
  const { userId, hostId } = useStoredAuth();
  const uid = userId && userId !== "existing" ? userId : null;
  return useQuery({
    queryKey: ["host-upi-payments", uid],
    queryFn: getHostUpiPayments,
    enabled: Boolean(uid && hostId),
    // Someone may be waiting for their ticket.
    refetchInterval: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export type UpiAnswer =
  | { bookingId: string; kind: "received" | "not_received" | "never_arrived" }
  | { bookingId: string; kind: "refunded"; reference: string };

/** What the host says about one payment or its refund. */
export function useAnswerUpiPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: UpiAnswer) =>
      v.kind === "refunded"
        ? sendUpiRefund(v.bookingId, v.reference)
        : v.kind === "never_arrived"
          ? upiNeverArrived(v.bookingId)
          : answerUpiPayment(v.bookingId, v.kind === "received"),
    // Also after a refusal: the list on screen was out of date.
    onSettled: () =>
      qc.invalidateQueries({
        predicate: ({ queryKey: [k] }) =>
          k === "host-upi-payments" ||
          k === "eventAttendees" ||
          k === "eventsByHost" ||
          (typeof k === "string" && /sales/i.test(k)),
      }),
  });
}
