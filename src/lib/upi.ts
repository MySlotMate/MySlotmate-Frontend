import {
  apiFetch,
  type BookingDTO,
  type DirectPaymentDTO,
  type HostSaleDTO,
} from "~/lib/api";

/**
 * Direct UPI: guests pay the host's own UPI account. The rules (Pro, first
 * one-time event free, no switching once booked) live in the backend,
 * internal/service/upi.go; everything here is what the host sees.
 */

/** Said wherever a guest sees the cancellation policy of such an event. */
export const PAY_HOST_LINE =
  "You pay the host directly, and the host handles refunds.";

/** Where a paid event's guests pay. */
export type PaymentMode = "platform" | "upi";

export interface UpiStatus {
  upi_id: string | null;
  payee_name: string | null;
  updated_at: string | null;
  /** The event using the free try; null while it is unused. */
  free_event_id: string | null;
}

export interface UpiUpdate {
  upi_id: string;
  payee_name: string;
  /** The phone code, needed only to change a saved UPI ID. */
  session_id?: string;
  otp?: string;
}

/** Same check as the backend. No dot after the @, which also catches emails. */
export const isUpiId = (s: string) =>
  /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/i.test(s.trim());

/**
 * What a UPI QR holds. Any UPI app opens it with the payee filled in, and the
 * amount and note too when a booking is being paid.
 */
export const upiLink = (
  upiId: string,
  payeeName: string,
  pay?: { cents: number; note: string },
) =>
  `upi://pay?pa=${encodeURIComponent(upiId.trim()).replace("%40", "@")}&pn=${encodeURIComponent(payeeName.trim())}&cu=INR` +
  (pay
    ? `&am=${(pay.cents / 100).toFixed(2)}&tn=${encodeURIComponent(pay.note)}`
    : "");

export const getUpi = () =>
  apiFetch<UpiStatus>("/host/upi/").then((r) => r.data);

export const saveUpi = (body: UpiUpdate) =>
  apiFetch<UpiStatus>("/host/upi/", { method: "PUT", data: body }).then(
    (r) => r.data,
  );

export const sendUpiCode = () =>
  apiFetch<{ session_id: string }>("/host/upi/code", { method: "POST" }).then(
    (r) => r.data.session_id,
  );

/** The backend's reason code on a failed call, e.g. "event_booked". */
export const errorCode = (err: unknown) =>
  (err as { data?: { error?: string } } | null)?.data?.error;

const SHOWN = new Set([
  "upi_not_set_up",
  "upi_no_pass",
  "event_booked",
  "owner_only",
  "pro_required",
]);

/** A payment-choice refusal in words for the host, else null. */
export const paymentModeError = (err: unknown) =>
  SHOWN.has(errorCode(err) ?? "") ? (err as Error).message : null;

/* ── A guest's payment ─────────────────────────────────────────────── */

/** A payment on the host's list, from GET /host/upi/payments. */
export interface UpiToConfirm {
  booking_id: string;
  status:
    | "claimed"
    | "not_received"
    | "refund_due"
    | "refund_sent"
    | "refund_disputed";
  event_id: string;
  event_title: string;
  occurrence_date: string;
  guest_name: string;
  quantity: number;
  amount_cents: number;
  upi_id: string;
  reference: string | null;
  claimed_at: string | null;
  refund_due_at: string | null;
  refund_reference: string | null;
  dispute_by: "host" | "guest" | null;
  /** The host never confirmed getting this money, so may say it didn't come. */
  can_dispute: boolean;
  /** The guest added a payment screenshot. */
  has_proof: boolean;
}

export interface HostUpiPayments {
  payments: UpiToConfirm[];
  /** Everything the host has confirmed on their own UPI. */
  received_cents: number;
  /** A refund is overdue: guests can't book this host's UPI events. */
  paused: boolean;
}

/** The guest's "I've paid", with the number their UPI app shows. */
export const claimUpiPayment = (bookingId: string, reference: string) =>
  apiFetch<BookingDTO>(`/bookings/${bookingId}/upi/paid`, {
    method: "POST",
    data: { reference },
  });

/** An optional screenshot of the payment, for the host to compare. */
export const uploadUpiProof = (bookingId: string, file: File) => {
  const form = new FormData();
  form.append("file", file);
  // Let the browser set the multipart boundary (as uploadFiles does).
  return apiFetch<null>(`/upi-proofs/${bookingId}`, {
    method: "POST",
    data: form,
    headers: { "Content-Type": "multipart/form-data" },
  });
};

/** The screenshot itself, for the event owner. The route needs the token. */
export const getUpiProof = async (bookingId: string) =>
  (await apiFetch<never>(`/host/upi/payments/${bookingId}/proof`, {
    responseType: "blob",
  })) as unknown as Blob;

export const getHostUpiPayments = () =>
  apiFetch<HostUpiPayments>("/host/upi/payments").then((r) => r.data);

/** The host's answer: did the money arrive? */
export const answerUpiPayment = (bookingId: string, received: boolean) =>
  apiFetch<BookingDTO>(
    `/host/upi/payments/${bookingId}/${received ? "received" : "not-received"}`,
    { method: "POST" },
  );

/** The refund the host sent, by its own transaction number. */
export const sendUpiRefund = (bookingId: string, reference: string) =>
  apiFetch<BookingDTO>(`/host/upi/payments/${bookingId}/refunded`, {
    method: "POST",
    data: { reference },
  });

/** The host never got the money they're asked to return; our team decides. */
export const upiNeverArrived = (bookingId: string) =>
  apiFetch<BookingDTO>(`/host/upi/payments/${bookingId}/never-arrived`, {
    method: "POST",
  });

/** The guest's answer: did the refund arrive? */
export const confirmUpiRefund = (bookingId: string, received: boolean) =>
  apiFetch<BookingDTO>(`/bookings/${bookingId}/upi/refund`, {
    method: "POST",
    data: { received },
  });

/** The backend's words for a refused call, or a fallback for a failed one. */
export const upiErrorText = (err: unknown, fallback: string) =>
  errorCode(err) && (err as { status?: number }).status !== 500
    ? (err as Error).message
    : fallback;

/** Paid, then cancelled: the money is going back to the guest, or has. */
export const isUpiRefund = (s: DirectPaymentDTO["status"] | "" | undefined) =>
  s === "refund_due" ||
  s === "refund_sent" ||
  s === "refund_disputed" ||
  s === "refunded";

/** What the guest paid, whoever they paid it to. */
export const paidCents = (b: BookingDTO) =>
  b.direct_payment
    ? b.direct_payment.status === "received" ||
      isUpiRefund(b.direct_payment.status)
      ? b.direct_payment.amount_cents
      : 0
    : (b.amount_cents ?? 0);

/** The host doesn't keep this sale. A guest who leaves their UPI booking too
 *  late for a refund is cancelled, but the money stays with the host. */
export const saleReturned = (s: HostSaleDTO) =>
  s.DirectUPI
    ? isUpiRefund(s.UPIStatus)
    : s.Status === "cancelled" || s.Status === "refunded";

/** What the host must send back by hand if these bookings are cancelled. */
export const upiToReturnCents = (list: BookingDTO[]) =>
  list.reduce((sum, { direct_payment: p }) => {
    const paid = p?.status === "claimed" || p?.status === "received";
    return sum + (paid ? p.amount_cents : 0);
  }, 0);

/** A direct UPI booking the host hasn't confirmed: no ticket yet. */
export const unconfirmedUpi = (b: BookingDTO) =>
  Boolean(b.direct_payment) && b.status !== "confirmed";

/** Status words for a direct UPI booking; null when the usual ones fit. */
export const upiStatusLabel = (b: BookingDTO, viewer: "guest" | "host") =>
  upiStatusText(b.direct_payment?.status, viewer);

export const upiStatusText = (
  status: DirectPaymentDTO["status"] | "" | undefined,
  viewer: "guest" | "host",
) => {
  const guest = viewer === "guest";
  switch (status) {
    case "waiting":
      return guest ? "Not paid yet" : "Waiting for payment";
    case "claimed":
      return guest ? "Waiting for the host" : "To confirm";
    case "not_received":
      return "Payment not found";
    case "expired":
      return "Not paid in time";
    case "refund_due":
      return "Refund due";
    case "refund_sent":
      return "Refund sent";
    case "refund_disputed":
      return "Refund being checked";
    case "refunded":
      return "Refunded";
    default:
      return null;
  }
};
