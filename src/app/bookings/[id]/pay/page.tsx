"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { FiCalendar, FiClock, FiCopy } from "react-icons/fi";
import { LuBadgeCheck, LuLoader2 } from "react-icons/lu";
import { toast } from "sonner";
import Navbar from "~/components/Navbar";
import GoogleLogin from "~/components/GoogleLogin";
import BookingShell, { WHITE_PILL } from "~/components/experience/BookingShell";
import { queryKeys, useEvent, usePublicHostProfile } from "~/hooks/useApi";
import { useStoredAuth } from "~/hooks/useStoredAuth";
import { getBooking } from "~/lib/api";
import { formatIST, formatISTTimeRange } from "~/lib/datetime";
import { goBack } from "~/lib/goBack";
import {
  claimUpiPayment,
  confirmUpiRefund,
  upiErrorText,
  upiLink,
  uploadUpiProof,
} from "~/lib/upi";

export const runtime = "edge";

const rupees = (cents: number) =>
  `₹${(cents / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const BOX = "rounded-[24px] border border-white/10 bg-[#121426]/60 p-5";
const LINK =
  "font-semibold text-[#D8B4FE] underline-offset-4 hover:text-white hover:underline";

/** Milliseconds left, ticking each second. */
function useTimeLeft(until: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return until ? Math.max(0, new Date(until).getTime() - now) : 0;
}

/** "I've paid": the transaction number from the guest's UPI app. */
function PaidForm({
  bookingId,
  reference,
  label,
  onDone,
}: {
  bookingId: string;
  reference?: string | null;
  label: string;
  onDone: () => void;
}) {
  const [ref, setRef] = useState(reference ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (ref.length !== 12) {
      setError("Enter the 12-digit UPI transaction number.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (file && file.size > 5 * 1024 * 1024) {
        setError("The screenshot must be 5 MB or smaller.");
        return;
      }
      await claimUpiPayment(bookingId, ref);
      // After the claim: an optional screenshot must never hold it up.
      if (file)
        await uploadUpiProof(bookingId, file).catch(() =>
          toast.error("Payment sent, but the screenshot didn't upload."),
        );
      onDone();
    } catch (err) {
      setError(upiErrorText(err, "That didn't go through. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <label
        htmlFor="upi-ref"
        className="block text-sm font-medium text-white/80"
      >
        UPI transaction number
      </label>
      <input
        id="upi-ref"
        value={ref}
        onChange={(e) => {
          setRef(e.target.value.replace(/\D/g, "").slice(0, 12));
          setError(null);
        }}
        inputMode="numeric"
        autoComplete="off"
        placeholder="12 digits"
        aria-describedby="upi-ref-help"
        aria-invalid={Boolean(error)}
        className="mt-2 w-full rounded-xl border border-white/10 bg-[#121426] px-4 py-3 text-base tracking-wide text-white outline-none placeholder:text-white/40 focus:border-[#9B30FF]"
      />
      <p id="upi-ref-help" className="mt-2 text-[13px] leading-5 text-white/55">
        Open the payment in your UPI app. It&apos;s called UTR, UPI transaction
        ID or UPI Ref No.
      </p>
      <label
        htmlFor="upi-proof"
        className="mt-4 block text-sm font-medium text-white/80"
      >
        Payment screenshot (optional)
      </label>
      <input
        id="upi-proof"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setError(null);
        }}
        className="mt-2 w-full text-sm text-white/70 file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={`mt-5 ${WHITE_PILL}`}>
        {busy && <LuLoader2 className="h-4 w-4 animate-spin" />}
        {busy ? "Sending…" : label}
      </button>
    </form>
  );
}

/** The guest's answer to the host's refund. "Didn't get it" calls in our team. */
function RefundCheck({
  bookingId,
  onDone,
}: {
  bookingId: string;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const answer = async (received: boolean) => {
    setBusy(true);
    try {
      await confirmUpiRefund(bookingId, received);
      onDone();
    } catch (err) {
      toast.error(upiErrorText(err, "That didn't save. Please try again."));
      onDone(); // it may have changed since this opened
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-6 flex flex-col gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => void answer(true)}
        className={WHITE_PILL}
      >
        {busy && <LuLoader2 className="h-4 w-4 animate-spin" />}
        Yes, I got it
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => void answer(false)}
        className="h-12 w-full rounded-full border border-white/15 text-[15px] font-medium text-white transition hover:bg-white/[0.06] disabled:opacity-50"
      >
        It didn&apos;t arrive
      </button>
    </div>
  );
}

function PayHost({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId } = useStoredAuth();
  const [ready, setReady] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [fixNumber, setFixNumber] = useState(false);
  useEffect(() => setReady(true), []);

  const {
    data: booking,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: queryKeys.booking(bookingId),
    queryFn: () => getBooking(bookingId),
    select: (res) => res.data,
    enabled: ready && Boolean(userId),
    staleTime: 0,
    // The host can answer, or the seat run out, while this is open.
    refetchInterval: ({ state }) => {
      const s = state.data?.data.direct_payment?.status;
      return s === "waiting" || s === "claimed" || s === "refund_due"
        ? 10_000
        : false;
    },
  });
  const { data: event } = useEvent(booking?.event_id ?? null);
  const { data: host } = usePublicHostProfile(event?.host_id ?? null);

  const pay = booking?.direct_payment;
  const left = useTimeLeft(
    pay?.status === "waiting" ? pay.expires_at : undefined,
  );

  // Confirmed (or never a direct payment): the ticket page has the rest.
  const ticketHref =
    event && booking && (!pay || booking.status === "confirmed")
      ? `/experience/${event.slug || event.id}/confirmation?booking=${booking.id}`
      : null;
  useEffect(() => {
    if (ticketHref) router.replace(ticketHref);
  }, [ticketHref, router]);

  const refresh = () => {
    setFixNumber(false);
    void refetch();
    void queryClient.invalidateQueries({ queryKey: ["bookingsByUser"] });
  };

  if (ready && !userId)
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
        <p className="text-lg text-white/75">Log in to see your booking.</p>
        <button
          type="button"
          onClick={() => setShowLogin(true)}
          className={`mt-5 max-w-xs ${WHITE_PILL}`}
        >
          Log in
        </button>
        <GoogleLogin
          open={showLogin}
          onClose={() => setShowLogin(false)}
          title="Log in to continue"
          onSuccess={() => setShowLogin(false)}
        />
      </div>
    );

  if (isError)
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
        <p className="mb-4 text-lg text-white/75">
          We couldn&apos;t open this booking.
        </p>
        <Link href="/activities" className={LINK}>
          See my bookings
        </Link>
      </div>
    );

  if (isLoading || !booking || !event || !pay || ticketHref)
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-[#B57BFF]" />
      </div>
    );

  const eventHref = `/experience/${event.slug || event.id}`;
  const hostName = host
    ? `${host.first_name} ${host.last_name}`.trim()
    : pay.payee_name;
  const amount = rupees(pay.amount_cents);
  const start = new Date(booking.occurrence_date);
  const mins = Math.floor(left / 60_000);
  const secs = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  const link = upiLink(pay.upi_id, pay.payee_name, {
    cents: pay.amount_cents,
    note: `Myslotmate ${booking.id.slice(-6).toUpperCase()}`,
  });
  const timeUp =
    pay.status === "expired" || (pay.status === "waiting" && left === 0);
  const H1 =
    "font-outfit text-[26px] leading-tight font-semibold tracking-[-0.01em] text-white";
  const support = (
    <a
      href={`mailto:support@myslotmate.com?subject=${encodeURIComponent(`UPI payment for booking ${booking.id.slice(-6).toUpperCase()}`)}`}
      className={LINK}
    >
      Get help
    </a>
  );
  const retryForm = (label: string) => (
    <div className={`mt-6 ${BOX}`}>
      <PaidForm
        bookingId={booking.id}
        reference={pay.reference}
        label={label}
        onDone={refresh}
      />
    </div>
  );

  let body: React.ReactNode;
  if (timeUp)
    body = (
      <>
        <h1 className={H1}>Your time ran out</h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          The seat is open to others again. Haven&apos;t paid?{" "}
          <Link href={eventHref} className={LINK}>
            Book again
          </Link>
          .
        </p>
        <p className="mt-6 text-[15px] font-semibold text-white">
          Already paid?
        </p>
        <p className="mt-1 text-[15px] leading-6 text-white/65">
          Send the number and we&apos;ll get your seat back if there&apos;s
          still room. If not, {hostName} has to return your money.
        </p>
        {retryForm("I've paid")}
      </>
    );
  else if (pay.status === "waiting")
    body = (
      <>
        <h1 className={H1}>Pay {amount} to the host</h1>
        <p
          className="mt-2 flex items-center gap-2 text-[15px] text-white/65"
          role="timer"
        >
          <FiClock className="h-4 w-4 shrink-0 text-[#D8B4FE]" />
          <span>
            Your seat is held for{" "}
            <b
              className={`font-semibold tabular-nums ${left < 120_000 ? "text-amber-300" : "text-white"}`}
            >
              {mins}:{secs}
            </b>
          </span>
        </p>

        <div className={`mt-6 ${BOX}`}>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              // Some hosts have avatar_url = "" — `??` would keep the empty string.
              // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
              src={host?.avatar_url || "/assets/home/profile1.png"}
              alt=""
              className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-white/15"
            />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[15px] font-semibold text-white">
                <span className="truncate">{hostName}</span>
                {host?.is_identity_verified && (
                  <LuBadgeCheck
                    className="h-4 w-4 shrink-0 text-[#B57BFF]"
                    aria-label="Verified host"
                  />
                )}
              </p>
              <p className="truncate text-[13px] text-white/55">
                Your UPI app shows {pay.payee_name}
              </p>
            </div>
          </div>

          {/* A phone pays with its own UPI app; a computer shows the QR. */}
          <a
            href={link}
            className="font-outfit mt-5 flex h-14 w-full items-center justify-center rounded-full bg-gradient-to-r from-[#7038F5] to-[#B724EA] text-[17px] font-semibold text-white transition hover:brightness-110 md:hidden"
          >
            Pay with UPI app
          </a>
          <div className="mt-5 hidden flex-col items-center md:flex">
            <div className="rounded-2xl bg-[#fff] p-4">
              <QRCodeSVG
                value={link}
                size={200}
                title={`UPI QR code to pay ${hostName} ${amount}`}
              />
            </div>
            <p className="mt-3 text-sm text-white/60">
              Scan with any UPI app on your phone
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-white/[0.06] px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs text-white/50">Or pay this UPI ID</p>
              <p className="text-[15px] font-medium break-all text-white">
                {pay.upi_id}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard.writeText(pay.upi_id).then(
                  () => toast.success("UPI ID copied"),
                  () => toast.error("Couldn't copy it"),
                )
              }
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm font-medium text-white transition hover:bg-white/[0.08]"
            >
              <FiCopy className="h-3.5 w-3.5" /> Copy
            </button>
          </div>
        </div>

        <h2 className="font-outfit mt-8 mb-4 text-lg font-semibold text-white">
          Paid? Tell the host
        </h2>
        <PaidForm bookingId={booking.id} label="I've paid" onDone={refresh} />
        <p className="mt-4 text-center text-[13px] leading-5 text-white/50">
          Your ticket comes once {hostName} confirms. The host handles refunds.{" "}
          {support}
        </p>
      </>
    );
  else if (pay.status === "claimed")
    body = (
      <>
        <h1 className={H1}>Waiting for {hostName} to confirm</h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          Your seat is held. We&apos;ll email you once they see your payment,
          and your ticket opens here. If they take over 12 hours, our team
          follows up.
        </p>
        <dl className={`mt-6 flex flex-col gap-3 text-[15px] ${BOX}`}>
          {[
            ["Amount", amount],
            ["Paid to", pay.upi_id],
            ["Transaction number", pay.reference ?? ""],
          ].map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4">
              <dt className="shrink-0 text-white/55">{k}</dt>
              <dd className="min-w-0 text-right font-medium break-all text-white">
                {v}
              </dd>
            </div>
          ))}
        </dl>
        {fixNumber ? (
          retryForm("Send this number")
        ) : (
          <>
            <Link href="/activities" className={`mt-6 ${WHITE_PILL}`}>
              See my bookings
            </Link>
            <p className="mt-4 flex justify-center gap-6 text-sm">
              <button
                type="button"
                onClick={() => setFixNumber(true)}
                className={LINK}
              >
                Fix the number
              </button>
              {support}
            </p>
          </>
        )}
      </>
    );
  else if (pay.status === "not_received")
    body = (
      <>
        <h1 className={H1}>{hostName} couldn&apos;t find your payment</h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          Your seat was released. If {amount} left your account, check the
          number and send it again. {support}
        </p>
        {retryForm("Send again")}
      </>
    );
  else if (pay.status === "refund_due")
    body = (
      <>
        <h1 className={H1}>
          {hostName} owes you {amount}
        </h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          This booking is cancelled. You paid the host directly, so the refund
          comes from them, within 3 days. We&apos;ll email you when they say
          it&apos;s sent.
        </p>
        <p className="mt-6 text-sm">{support}</p>
      </>
    );
  else if (pay.status === "refund_sent")
    body = (
      <>
        <h1 className={H1}>Did your {amount} arrive?</h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          {hostName} says they sent it back
          {pay.refund_sent_at &&
            ` on ${formatIST(pay.refund_sent_at, "d MMM, h:mm a")}`}
          . Look for this number in your UPI app or bank account.
        </p>
        <dl
          className={`mt-6 flex items-baseline justify-between gap-4 text-[15px] ${BOX}`}
        >
          <dt className="shrink-0 text-white/55">Transaction number</dt>
          <dd className="min-w-0 text-right font-medium break-all text-white">
            {pay.refund_reference}
          </dd>
        </dl>
        <RefundCheck bookingId={booking.id} onDone={refresh} />
        <p className="mt-4 text-center text-[13px] leading-5 text-white/50">
          If we don&apos;t hear from you within 7 days, we&apos;ll take it as
          received. {support}
        </p>
      </>
    );
  else if (pay.status === "refund_disputed")
    body = (
      <>
        <h1 className={H1}>Our team is checking your refund</h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          {pay.dispute_by === "host"
            ? `${hostName} says your ${amount} never arrived. A screenshot of the payment from your UPI app helps us check.`
            : `We're asking ${hostName} about your ${amount}. A bank statement for that day helps us check.`}
        </p>
        <p className="mt-6 text-sm">{support}</p>
      </>
    );
  else if (pay.status === "refunded")
    body = (
      <>
        <h1 className={H1}>{amount} refunded</h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          {hostName} sent it back to you
          {pay.refund_reference &&
            `, with transaction number ${pay.refund_reference}`}
          . {support}
        </p>
      </>
    );
  else
    body = (
      <>
        <h1 className={H1}>This booking is cancelled</h1>
        <p className="mt-2 text-[15px] leading-6 text-white/65">
          {pay.dispute_by
            ? "Our team checked with you and the host, and found no payment to return."
            : pay.status === "received"
              ? "You left too late for a refund under this event's cancellation policy."
              : "Your seat was released before you paid."}{" "}
          <Link href={eventHref} className={LINK}>
            Book again
          </Link>
        </p>
      </>
    );

  return (
    <BookingShell
      poster={event.cover_image_url ?? event.gallery_urls?.[0]}
      title={event.title}
      onBack={() => goBack(router, "/activities")}
      step={2}
    >
      <div className="mb-8 text-sm text-white/70">
        <p className="font-outfit hidden text-lg leading-snug font-semibold text-white lg:block">
          {event.title}
        </p>
        <p className="flex flex-wrap gap-x-5 gap-y-1.5 lg:mt-2">
          <span className="flex items-center gap-1.5">
            <FiCalendar className="h-4 w-4 text-white/45" />
            {formatIST(start, "EEE, d MMM yyyy")}
          </span>
          <span className="flex items-center gap-1.5">
            <FiClock className="h-4 w-4 text-white/45" />
            {formatISTTimeRange(start, event.duration_minutes)}
          </span>
          <span>
            {booking.quantity} {booking.quantity === 1 ? "ticket" : "tickets"}
          </span>
        </p>
      </div>
      <div key={timeUp ? "time-up" : pay.status}>{body}</div>
    </BookingShell>
  );
}

export default function PayHostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <>
      <Navbar dark />
      <main className="min-h-screen bg-[#080914] font-[family-name:var(--font-inter)] text-white">
        <PayHost bookingId={id} />
      </main>
    </>
  );
}
