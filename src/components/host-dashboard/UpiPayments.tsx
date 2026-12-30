"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  useAnswerUpiPayment,
  useHostUpiPayments,
  type UpiAnswer,
} from "~/hooks/useHostUpi";
import { formatIST } from "~/lib/datetime";
import {
  getUpiProof,
  upiErrorText,
  upiStatusText,
  type UpiToConfirm,
} from "~/lib/upi";

const rupees = (cents: number) =>
  `₹${(cents / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const GHOST =
  "h-9 rounded-full border border-white/15 px-4 text-[13px] font-medium text-white transition hover:bg-white/[0.06] disabled:opacity-50";
const MAIN =
  "h-9 rounded-full bg-[#A020F0] px-4 text-[13px] font-semibold text-white transition hover:bg-[#8A1AD0] disabled:opacity-50";

// The backend pauses new UPI bookings when a refund takes longer (upiRefundWindow).
const REFUND_DAYS = 3;
const refundBy = (dueAt: string) =>
  new Date(new Date(dueAt).getTime() + REFUND_DAYS * 24 * 3600 * 1000);

/** The guest's screenshot, fetched on request. It is not proof of payment. */
function Screenshot({ bookingId }: { bookingId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  const toggle = async () => {
    if (url) return setUrl(null);
    setBusy(true);
    try {
      setUrl(URL.createObjectURL(await getUpiProof(bookingId)));
    } catch {
      toast.error("Couldn't open the screenshot. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        className="text-xs font-semibold text-[#D8B4FE] underline-offset-4 hover:underline disabled:opacity-50"
      >
        {busy ? "Opening…" : url ? "Hide screenshot" : "View screenshot"}
      </button>
      {url && (
        <>
          {/* A blob URL: next/image can't optimise it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="The guest's payment screenshot"
            className="mt-2 max-h-96 rounded-xl border border-white/10"
          />
          <p className="mt-1 text-xs text-white/50">
            Screenshots can be edited. Check the money in your own UPI app.
          </p>
        </>
      )}
    </div>
  );
}

function Row({ p }: { p: UpiToConfirm }) {
  const answer = useAnswerUpiPayment();
  // "Not received" gives the seat away and "I never got it" calls in our team,
  // so both ask once more. "refund" is the refund's number being typed.
  const [step, setStep] = useState<"ask" | "refund" | null>(null);
  const [ref, setRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  const name = p.guest_name || "Guest";
  const amount = rupees(p.amount_cents);
  const refund = p.status === "refund_due";
  const late =
    refund &&
    p.refund_due_at !== null &&
    refundBy(p.refund_due_at) < new Date();

  const send = (v: UpiAnswer, done: string) =>
    answer.mutate(v, {
      onSuccess: () => {
        setStep(null);
        setRef("");
        toast.success(done);
      },
      onError: (err) => {
        const text = upiErrorText(err, "That didn't save. Please try again.");
        if (v.kind === "refunded") setError(text);
        else toast.error(text);
      },
    });

  const sendRefund = () => {
    if (ref.length !== 12) {
      setError("Enter the refund's 12-digit UPI transaction number.");
      return;
    }
    setError(null);
    send(
      { bookingId: p.booking_id, kind: "refunded", reference: ref },
      `We've asked ${name} to check for it.`,
    );
  };

  return (
    <li className="px-3 py-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white">
            {refund
              ? `Send ${amount} back to ${name}`
              : p.refund_due_at
                ? `${amount} back to ${name}`
                : `${amount} from ${name}`}
            {p.quantity > 1 && (
              <span className="font-normal text-white/50"> ×{p.quantity}</span>
            )}
          </p>
          <p className="truncate text-xs text-white/50">
            {p.event_title} · {formatIST(p.occurrence_date, "d MMM, h:mm a")}
          </p>
          <p className="mt-0.5 text-xs text-white/70">
            {p.refund_due_at ? "Their payment" : "UPI number"}{" "}
            <span className="font-semibold tracking-wide text-white">
              {p.reference}
            </span>
            {p.claimed_at && ` · ${formatIST(p.claimed_at, "d MMM, h:mm a")}`}
          </p>
          {p.has_proof && <Screenshot bookingId={p.booking_id} />}
          {p.refund_reference && (
            <p className="mt-0.5 text-xs text-white/70">
              Your refund{" "}
              <span className="font-semibold tracking-wide text-white">
                {p.refund_reference}
              </span>
            </p>
          )}
          {refund && p.refund_due_at && (
            <p
              className={`mt-0.5 text-xs ${late ? "font-medium text-red-300" : "text-orange-300"}`}
            >
              {late ? "Was due" : "Send"} by{" "}
              {formatIST(refundBy(p.refund_due_at), "d MMM, h:mm a")}
            </p>
          )}
          {p.status === "refund_disputed" && (
            <p className="mt-0.5 text-xs text-white/70">
              {p.dispute_by === "guest"
                ? `${name} says it didn't arrive. Our team is checking.`
                : "You said this money never arrived. Our team is checking."}
            </p>
          )}
        </div>

        {step === "refund" ? null : step === "ask" ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <p className="w-full text-xs text-white/70 sm:w-auto">
              {refund ? "Ask our team to check?" : "Release the seat?"}
            </p>
            <button
              type="button"
              disabled={answer.isPending}
              onClick={() =>
                refund
                  ? send(
                      { bookingId: p.booking_id, kind: "never_arrived" },
                      "Our team will check and get back to you.",
                    )
                  : send(
                      { bookingId: p.booking_id, kind: "not_received" },
                      `We told ${name} you didn't get it.`,
                    )
              }
              className="h-9 rounded-full bg-red-500 px-4 text-[13px] font-semibold text-white transition hover:bg-red-600 disabled:opacity-50"
            >
              {refund ? "Yes, I never got it" : "Yes, not received"}
            </button>
            <button
              type="button"
              disabled={answer.isPending}
              onClick={() => setStep(null)}
              className={GHOST}
            >
              Back
            </button>
          </div>
        ) : p.refund_due_at ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {!refund && (
              <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-white/80">
                {upiStatusText(p.status, "host")}
              </span>
            )}
            {!(p.status === "refund_disputed" && p.dispute_by === "host") && (
              <button
                type="button"
                onClick={() => setStep("refund")}
                aria-label={refund ? `I've sent it to ${name}` : undefined}
                className={refund ? MAIN : GHOST}
              >
                {refund
                  ? "I've sent it"
                  : p.status === "refund_sent"
                    ? "Fix the number"
                    : "Send another number"}
              </button>
            )}
            {p.can_dispute && (
              <button
                type="button"
                onClick={() => setStep("ask")}
                aria-label={`I never got ${amount} from ${name}`}
                className={GHOST}
              >
                I never got it
              </button>
            )}
          </div>
        ) : (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={answer.isPending}
              onClick={() =>
                send(
                  { bookingId: p.booking_id, kind: "received" },
                  `Booking confirmed. ${name} gets the ticket now.`,
                )
              }
              aria-label={`Received ${amount} from ${name}`}
              className={MAIN}
            >
              {p.status === "claimed" ? "Received" : "I found it"}
            </button>
            {p.status === "claimed" && (
              <button
                type="button"
                disabled={answer.isPending}
                onClick={() => setStep("ask")}
                aria-label={`Not received from ${name}`}
                className={GHOST}
              >
                Not received
              </button>
            )}
          </div>
        )}
      </div>

      {step === "refund" && (
        <form
          noValidate
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            sendRefund();
          }}
        >
          <label
            htmlFor={`refund-${p.booking_id}`}
            className="block text-xs text-white/70"
          >
            Refund&apos;s UPI transaction number
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <input
              id={`refund-${p.booking_id}`}
              autoFocus
              value={ref}
              onChange={(e) => {
                setRef(e.target.value.replace(/\D/g, "").slice(0, 12));
                setError(null);
              }}
              inputMode="numeric"
              autoComplete="off"
              placeholder="12 digits"
              aria-invalid={Boolean(error)}
              aria-describedby={
                error ? `refund-error-${p.booking_id}` : undefined
              }
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0B0D1C] px-3 text-base tracking-wide text-white outline-none placeholder:text-white/40 focus:border-[#9B30FF] sm:w-52"
            />
            <button type="submit" disabled={answer.isPending} className={MAIN}>
              {answer.isPending ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              disabled={answer.isPending}
              onClick={() => {
                setStep(null);
                setError(null);
              }}
              className={GHOST}
            >
              Back
            </button>
          </div>
          {error && (
            <p
              id={`refund-error-${p.booking_id}`}
              role="alert"
              className="mt-1.5 text-xs text-red-400"
            >
              {error}
            </p>
          )}
        </form>
      )}
    </li>
  );
}

const GROUPS = [
  {
    title: "Payments to confirm",
    help: "Find the number in your UPI app first. The guest gets the ticket when you tap Received.",
    statuses: ["claimed"],
    today: true,
  },
  {
    title: "Refunds to send",
    help: `Find their payment in your UPI app and send the same amount back. After ${REFUND_DAYS} days, new UPI bookings pause.`,
    statuses: ["refund_due"],
    today: true,
  },
  {
    title: "Refunds in progress",
    help: null,
    statuses: ["refund_disputed", "refund_sent"],
    today: false,
  },
  {
    title: "Not found yet",
    help: null,
    statuses: ["not_received"],
    today: false,
  },
];

/** What waits for the host on Today. */
export const upiNeedsHost = (p: UpiToConfirm) =>
  GROUPS.some((g) => g.today && g.statuses.includes(p.status));

/**
 * Payments and refunds on the host's own UPI. Today shows only what waits for
 * the host; Bookings has everything still open.
 */
export default function UpiPayments({
  onlyToDo = false,
  className = "",
}: {
  onlyToDo?: boolean;
  className?: string;
}) {
  const { data } = useHostUpiPayments();
  const groups = GROUPS.filter((g) => g.today || !onlyToDo)
    .map((g) => ({
      ...g,
      rows: (data?.payments ?? []).filter((p) => g.statuses.includes(p.status)),
    }))
    .filter((g) => g.rows.length > 0);
  if (groups.length === 0) return null;

  return (
    <section
      aria-label="UPI payments"
      className={`rounded-2xl border border-white/10 bg-[#121426] p-2 ${className}`}
    >
      {data?.paused && (
        <p
          role="status"
          className="mb-1 rounded-xl bg-red-500/10 px-3 py-2.5 text-[13px] text-red-200"
        >
          <b className="font-semibold">New UPI bookings are paused.</b> Send the
          late refund and add its number to open them again.
        </p>
      )}
      {groups.map((g) => (
        <div key={g.title}>
          <h2 className="px-3 pt-2 text-sm font-semibold text-white">
            {g.title}{" "}
            <span className="font-normal text-white/50">{g.rows.length}</span>
          </h2>
          {g.help && (
            <p className="px-3 pt-0.5 text-xs text-white/50">{g.help}</p>
          )}
          <ul className="divide-y divide-white/[0.06]">
            {g.rows.map((p) => (
              <Row key={p.booking_id} p={p} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
