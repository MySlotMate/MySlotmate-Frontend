"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { X } from "lucide-react";
import { useHostPro } from "~/hooks/useHostPro";
import { useHostUpi } from "~/hooks/useHostUpi";
import {
  errorCode,
  isUpiId,
  saveUpi,
  sendUpiCode,
  upiLink,
  type PaymentMode,
} from "~/lib/upi";
import { GRADIENT } from "./EventFormKit";
import { ProSheet, ProTag } from "./Pro";

const INPUT =
  "w-full rounded-xl border border-white/10 bg-[#0D0F1E] px-4 py-3 text-[15px] text-white placeholder-[#777B98] outline-none focus:border-[#A020F0]";
const PRIMARY = `flex h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50 ${GRADIENT}`;
const LINK = "text-sm font-semibold text-[#D8B4FE] hover:text-white";

/**
 * Add or change the UPI ID: type it, scan the QR to check it's yours, and
 * (only when changing a saved one) enter a phone code.
 */
export function UpiSheet({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { data, saved } = useHostUpi();
  const [step, setStep] = useState<"details" | "check" | "code">("details");
  const [upiId, setUpiId] = useState(data?.upi_id ?? "");
  const [name, setName] = useState(data?.payee_name ?? "");
  const [sessionId, setSessionId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input, [data-first]")?.focus();
  }, [step]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      // Coded refusals carry words for the host; anything else is ours.
      setError(
        errorCode(err) && (err as { status?: number }).status !== 500
          ? (err as Error).message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    setSessionId(await sendUpiCode());
    setCode("");
    setStep("code");
  };

  const save = async (withCode: boolean) => {
    try {
      saved(
        await saveUpi({
          upi_id: upiId,
          payee_name: name,
          ...(withCode ? { session_id: sessionId, otp: code } : {}),
        }),
      );
    } catch (err) {
      if (!withCode && errorCode(err) === "code_required") return sendCode();
      throw err;
    }
    onSaved?.();
    onClose();
  };

  const next = () => {
    if (!isUpiId(upiId)) return setError("Enter a UPI ID like name@bank.");
    if (name.trim().length < 2)
      return setError("Enter the name on your UPI account.");
    setError(null);
    setStep("check");
  };

  return createPortal(
    <div className="msm-modal fixed inset-0 z-[10000] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upi-title"
        className="relative max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[28px] border border-white/10 bg-[#121426] p-6 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
        <h2
          id="upi-title"
          className="font-outfit pr-10 text-2xl font-semibold text-white"
        >
          {step === "details"
            ? data?.upi_id
              ? "Change your UPI ID"
              : "Add your UPI ID"
            : step === "check"
              ? "Is this your account?"
              : "Enter the code"}
        </h2>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            // The event form can be a React ancestor of this pop-up.
            e.stopPropagation();
            if (step === "details") next();
            else if (step === "check") void run(() => save(false));
            else void run(() => save(true));
          }}
        >
          {step === "details" && (
            <>
              <p className="mt-2 text-[15px] text-white/60">
                Guests will pay this account directly.
              </p>
              <label className="mt-5 block text-sm text-white/70">
                UPI ID
                <input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="name@bank"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  inputMode="email"
                  className={`${INPUT} mt-1.5`}
                />
              </label>
              <label className="mt-4 block text-sm text-white/70">
                Name on the account
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="As your UPI app shows it"
                  maxLength={60}
                  className={`${INPUT} mt-1.5`}
                />
              </label>
            </>
          )}

          {step === "check" && (
            <>
              <p className="mt-2 text-[15px] text-white/60">
                Scan this with any UPI app. It should show your name. You
                don&apos;t have to pay.
              </p>
              <div className="mx-auto mt-5 w-fit rounded-2xl bg-[#fff] p-4">
                <QRCodeSVG
                  value={upiLink(upiId, name)}
                  size={200}
                  title={`UPI QR code for ${upiId.trim()}`}
                />
              </div>
              <p className="mt-4 text-center text-[15px] font-semibold break-all text-white">
                {upiId.trim().toLowerCase()}
              </p>
              <p className="text-center text-sm text-white/60">{name.trim()}</p>
              <p className="mt-3 text-center text-xs text-white/50">
                On your phone? Check the UPI ID letter by letter.
              </p>
            </>
          )}

          {step === "code" && (
            <>
              <p className="mt-2 text-[15px] text-white/60">
                We sent a code to your phone, to be sure it&apos;s you changing
                where guests pay.
              </p>
              <label className="mt-5 block text-sm text-white/70">
                Code
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  className={`${INPUT} mt-1.5 text-lg tracking-[0.3em]`}
                />
              </label>
            </>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            data-first
            disabled={busy || (step === "code" && code.length < 4)}
            className={`mt-6 ${PRIMARY}`}
          >
            {busy
              ? "One moment…"
              : step === "details"
                ? "Next"
                : step === "check"
                  ? "Yes, it's mine"
                  : "Save"}
          </button>
        </form>
        {step !== "details" && (
          <div className="mt-4 flex justify-center gap-6">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("details");
              }}
              className={LINK}
            >
              Edit details
            </button>
            {step === "code" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(sendCode)}
                className={LINK}
              >
                Send a new code
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The UPI account on Earnings › Payout settings. */
export function UpiCard() {
  const { data, isError, refetch } = useHostUpi();
  const { open: proOpen } = useHostPro();
  const [open, setOpen] = useState(false);
  if (!data && !isError) return null;
  if (!proOpen && !data?.upi_id) return null;
  return (
    <div className="rounded-2xl border border-white/10 bg-[#121426] p-5">
      <h3 className="text-sm font-semibold text-white">
        Where guests pay you directly
      </h3>
      <p className="mt-1 text-xs leading-5 text-[#A5A8C3]">
        For events set to &ldquo;Straight to my UPI&rdquo;. You get the money
        right away, and you confirm payments and refund guests yourself.
      </p>
      {isError ? (
        <p className="mt-3 text-sm text-white/70">
          We couldn&apos;t load your UPI ID.{" "}
          <button type="button" onClick={() => void refetch()} className={LINK}>
            Try again
          </button>
        </p>
      ) : data?.upi_id ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 p-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-white">
              {data.upi_id}
            </span>
            <span className="block truncate text-xs text-[#777B98]">
              {data.payee_name}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-full border border-white/10 px-3 py-1 text-xs font-medium text-white/80 transition hover:bg-white/[0.06]"
          >
            Change
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-3 w-full rounded-xl border border-dashed border-white/15 px-4 py-2.5 text-sm font-medium text-[#A5A8C3] transition hover:border-[#A020F0] hover:text-[#D8B4FE]"
        >
          + Add UPI ID
        </button>
      )}
      {open && <UpiSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

/** "Where does the money go?" on a paid event: Myslotmate, or the host's UPI. */
export function PaymentModeField({
  value,
  onChange,
  eventId,
  oneTime,
  hasPass,
}: {
  value: PaymentMode;
  onChange: (mode: PaymentMode) => void;
  /** The event being edited; it may be the one using the free try. */
  eventId?: string;
  oneTime: boolean;
  hasPass: boolean;
}) {
  const { locked, open: proOpen } = useHostPro();
  const { data: upi } = useHostUpi();
  const [sheet, setSheet] = useState<"pro" | "upi" | null>(null);

  const tryLeft = Boolean(
    upi && (!upi.free_event_id || upi.free_event_id === eventId),
  );
  const needsPro = locked && !(tryLeft && oneTime);
  const on = value === "upi";
  // An event already set to UPI keeps its choice.
  if (!proOpen && !on) return null;

  const pickUpi = () => {
    if (on || hasPass) return;
    if (needsPro) setSheet("pro");
    else if (upi && !upi.upi_id) setSheet("upi");
    else onChange("upi");
  };

  const card = (active: boolean) =>
    `rounded-2xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-55 ${
      active
        ? "border-[#B724EA] bg-[#B724EA]/[0.12]"
        : "border-white/10 bg-white/[0.04] hover:bg-white/[0.07]"
    }`;

  return (
    <div className="space-y-2">
      <p className="px-1 text-sm text-white/60">Where does the money go?</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          aria-pressed={!on}
          onClick={() => onChange("platform")}
          className={card(!on)}
        >
          <span className="block text-sm font-semibold text-white">
            Through Myslotmate
          </span>
          <span className="mt-1 block text-xs leading-5 text-white/55">
            Tickets and refunds are automatic. You&apos;re paid after the event.
          </span>
        </button>
        <button
          type="button"
          aria-pressed={on}
          disabled={hasPass}
          onClick={pickUpi}
          className={card(on)}
        >
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
            Straight to my UPI
            {needsPro ? (
              <ProTag />
            ) : (
              locked && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  First one free
                </span>
              )
            )}
          </span>
          <span className="mt-1 block text-xs leading-5 text-white/55">
            Paid right away, with no platform fee for guests. You confirm each
            payment and handle refunds.
          </span>
        </button>
      </div>
      {hasPass && (
        <p className="px-1 text-xs text-white/45">
          Remove the monthly pass to use your own UPI.
        </p>
      )}
      {on && upi?.upi_id && (
        <p className="px-1 text-xs text-white/60">
          Guests pay <b className="font-semibold text-white">{upi.upi_id}</b> (
          {upi.payee_name}).{" "}
          <button
            type="button"
            onClick={() => setSheet("upi")}
            className="font-semibold text-[#D8B4FE] hover:text-white"
          >
            Change
          </button>
        </p>
      )}
      {on && needsPro && !eventId && (
        <p role="alert" className="px-1 text-xs text-amber-300">
          The free try is for one event on one date.{" "}
          <button
            type="button"
            onClick={() => setSheet("pro")}
            className="font-semibold underline underline-offset-2 hover:text-white"
          >
            Get Pro
          </button>{" "}
          to use your UPI here.
        </p>
      )}
      <ProSheet
        open={sheet === "pro"}
        onClose={() => setSheet(null)}
        feature="upi"
      />
      {sheet === "upi" && (
        <UpiSheet
          onClose={() => setSheet(null)}
          onSaved={() => onChange("upi")}
        />
      )}
    </div>
  );
}
