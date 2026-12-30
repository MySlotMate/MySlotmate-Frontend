"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Check, Crown, Lock, X } from "lucide-react";
import { useBuyPro, useHostPro, useStopAutopay } from "~/hooks/useHostPro";
import { rupees } from "~/lib/boost";
import {
  PRO_FEATURES,
  SUBSCRIPTION_HREF,
  proDate,
  yearlySaving,
  type ProAutopay,
  type ProFeature,
  type ProPlanId,
} from "~/lib/pro";

const GRADIENT = "bg-gradient-to-r from-[#7B2FFF] to-[#A020F0]";

/** Lower-cases only the first letter, so "UPI" survives. */
const midSentence = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Small lock tag on a feature the host's plan doesn't include. */
export function ProTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#A020F0]/20 px-2 py-0.5 text-[11px] font-semibold text-[#D8B4FE]">
      <Lock className="h-3 w-3" aria-hidden /> Pro
    </span>
  );
}

const RENEWAL = [
  {
    key: true,
    title: "Renew automatically",
    desc: "Approve once in your UPI app or with a debit or credit card. Turn it off any time.",
  },
  {
    key: false,
    title: "Pay once",
    desc: "Nothing is taken again. Pay when you want more time.",
  },
] as const;

/** Automatic renewal that is running: the next payment, and turning it off. */
function AutopayPanel({
  autopay,
  until,
}: {
  autopay: ProAutopay;
  until: string | null;
}) {
  const stop = useStopAutopay();
  const [asking, setAsking] = useState(false);
  const price = `${rupees(autopay.amount_cents)} ${autopay.plan === "yearly" ? "a year" : "a month"}`;
  const next = autopay.next_charge_at;
  const due = Boolean(next && new Date(next).getTime() < Date.now());
  const ends = until ? proDate(until) : null;
  const paidUp = Boolean(until && new Date(until).getTime() > Date.now());

  const title =
    autopay.status === "retrying"
      ? "Your payment didn't go through"
      : autopay.status === "paused"
        ? "Automatic renewal is paused"
        : due || !next
          ? "Your renewal is being processed"
          : `Renews on ${proDate(next)}`;
  const body =
    autopay.status === "retrying"
      ? `We'll try again over the next few days. Keep ${rupees(autopay.amount_cents)} in your account. Pro stays on meanwhile.`
      : autopay.status === "paused"
        ? `You paused it in your UPI app. Resume it there${ends && paidUp ? `, or Pro ends on ${ends}` : " to get Pro back"}.`
        : due || !next
          ? "Pro stays on meanwhile."
          : `${price}, taken automatically, GST included.`;

  return (
    <div>
      <p className="font-outfit text-2xl font-semibold text-white">{title}</p>
      <p className="mt-1 text-sm text-white/60">{body}</p>
      {asking ? (
        <div
          className="mt-5"
          role="group"
          aria-label="Turn off automatic renewal"
        >
          <p className="text-sm text-white/80">
            Turn it off?{" "}
            {ends && paidUp
              ? `You keep Pro until ${ends}, and nothing more is taken.`
              : "Nothing more is taken, and Pro ends now."}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={stop.isPending}
              onClick={() =>
                stop.mutate(undefined, { onSuccess: () => setAsking(false) })
              }
              className="h-11 flex-1 rounded-full bg-white/10 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-60"
            >
              {stop.isPending ? "Turning off…" : "Turn off"}
            </button>
            <button
              type="button"
              disabled={stop.isPending}
              onClick={() => setAsking(false)}
              className="h-11 flex-1 rounded-full border border-white/15 text-sm font-semibold text-white/80 transition hover:border-white/30 hover:text-white"
            >
              Keep it on
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="mt-5 h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-white/80 transition hover:border-white/30 hover:text-white"
        >
          Turn off automatic renewal
        </button>
      )}
    </div>
  );
}

/** Monthly or yearly, the price, how to pay, and the button that pays. */
export function ProCheckout({ onDone }: { onDone?: () => void }) {
  const { data, isError, refetch } = useHostPro();
  const { buy, renew, busy } = useBuyPro(onDone);
  const [auto, setAuto] = useState(true);
  const [picked, setPicked] = useState<ProPlanId>("yearly");

  if (isError)
    return (
      <p className="text-sm text-white/70">
        We couldn&apos;t load the price.{" "}
        <button
          type="button"
          onClick={() => void refetch()}
          className="font-semibold text-[#D8B4FE] hover:text-white"
        >
          Try again
        </button>
      </p>
    );
  if (!data)
    return <div className="h-40 animate-pulse rounded-2xl bg-white/[0.04]" />;

  const { autopay } = data;
  if (autopay && autopay.status !== "failed")
    return <AutopayPanel autopay={autopay} until={data.active_until} />;

  if (data.available === false)
    return (
      <p className="text-sm text-white/70">
        You can&apos;t add more time right now.
      </p>
    );

  const plan = data.plans.find((p) => p.id === picked) ?? data.plans[0]!;
  const saving = yearlySaving(data.plans);
  const every = plan.id === "yearly" ? "year" : "month";
  // Paid time is kept: the server starts the renewal when it runs out, unless
  // less than a day is left.
  const startsLater =
    data.active_until &&
    new Date(data.active_until).getTime() > Date.now() + 86_400_000
      ? proDate(data.active_until)
      : null;
  return (
    <div>
      {autopay && (
        <p
          role="alert"
          className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100"
        >
          Automatic renewal stopped because the payment didn&apos;t go through.
          Set it up again, or pay once.
        </p>
      )}
      <div
        role="radiogroup"
        aria-label="Pay monthly or yearly"
        className="flex rounded-full border border-white/10 bg-white/[0.04] p-1"
      >
        {data.plans.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === plan.id}
            onClick={() => setPicked(p.id)}
            className={`h-10 flex-1 rounded-full text-sm font-semibold transition ${
              p.id === plan.id
                ? "bg-white text-[#080914]"
                : "text-white/65 hover:text-white"
            }`}
          >
            {p.id === "yearly"
              ? `Yearly${saving > 0 ? ` · ${saving}% off` : ""}`
              : "Monthly"}
          </button>
        ))}
      </div>
      <p className="mt-5 flex items-baseline gap-1.5">
        <span className="font-outfit text-[40px] leading-none font-semibold text-white">
          {rupees(plan.price_cents)}
        </span>
        <span className="text-sm text-white/60">
          + GST {plan.id === "yearly" ? "a year" : "a month"}
        </span>
      </p>
      <p className="mt-2 text-sm text-white/60">
        You pay {rupees(plan.total_cents)}, with {rupees(plan.gst_cents)} GST.
      </p>
      <div
        role="radiogroup"
        aria-label="How to pay"
        className="mt-5 grid gap-2"
      >
        {RENEWAL.map((o) => (
          <button
            key={o.title}
            type="button"
            role="radio"
            aria-checked={auto === o.key}
            onClick={() => setAuto(o.key)}
            className={`rounded-lg border p-3 text-left transition ${
              auto === o.key
                ? "border-[#A020F0] bg-[#A020F0]/10 ring-1 ring-[#A020F0]"
                : "border-white/10 hover:border-white/20"
            }`}
          >
            <span className="block text-sm font-medium text-white">
              {o.title}
            </span>
            <span className="mt-0.5 block text-xs text-[#A5A8C3]">
              {o.desc}
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void (auto ? renew(plan.id) : buy(plan.id))}
        className={`mt-5 flex h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold text-white transition hover:brightness-110 disabled:opacity-60 ${GRADIENT}`}
      >
        {busy
          ? "Opening payment…"
          : auto && startsLater
            ? "Turn on automatic renewal"
            : data.active
              ? `Add a ${every}`
              : "Get Pro"}
      </button>
      <p className="mt-3 text-center text-xs text-white/50">
        {!auto
          ? "One payment. Nothing is taken again."
          : startsLater
            ? `Your first payment is ${rupees(plan.total_cents)} on ${startsLater}, then every ${every} until you turn it off. Your bank may take a small amount now to check your account, and return it.`
            : `${rupees(plan.total_cents)} today, then every ${every} until you turn it off. Your bank tells you before each payment.`}
      </p>
    </div>
  );
}

/** Pop-up on a locked feature. Buying here keeps the page behind it as it is. */
export function ProSheet({
  open,
  onClose,
  feature,
}: {
  open: boolean;
  onClose: () => void;
  feature: ProFeature;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const f = PRO_FEATURES[feature];
  const others = (Object.keys(PRO_FEATURES) as ProFeature[])
    .filter((k) => k !== feature)
    .map((k) => midSentence(PRO_FEATURES[k].title));

  return createPortal(
    <div className="msm-modal fixed inset-0 z-[10000] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pro-title"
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
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#A020F0]/20 text-[#D8B4FE]">
          <Crown className="h-6 w-6" />
        </span>
        <h2
          id="pro-title"
          className="font-outfit mt-4 text-2xl font-semibold text-white"
        >
          Unlock {midSentence(f.title)} with Pro
        </h2>
        <p className="mt-2 text-[15px] text-white/60">{f.body}</p>
        <p className="mt-3 text-sm text-white/60">
          You also get: {others.join(", ")}.
        </p>
        <div className="mt-6">
          <ProCheckout onDone={onClose} />
        </div>
        <Link
          href={SUBSCRIPTION_HREF}
          target="_blank"
          className="mt-4 block text-center text-sm font-semibold text-[#D8B4FE] hover:text-white"
        >
          Compare plans
        </Link>
      </div>
    </div>,
    document.body,
  );
}

/** Stands in for a locked panel: what it does, and a button to unlock it. */
export function ProLockedCard({ feature }: { feature: ProFeature }) {
  const [open, setOpen] = useState(false);
  const f = PRO_FEATURES[feature];
  return (
    <div className="rounded-2xl border border-white/10 bg-[#121426] p-4">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold text-white">{f.title}</p>
        <ProTag />
      </div>
      <p className="mt-1 text-sm text-[#A5A8C3]">{f.body}</p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`mt-3 h-10 rounded-full px-5 text-sm font-semibold text-white transition hover:brightness-110 ${GRADIENT}`}
      >
        Unlock with Pro
      </button>
      <ProSheet open={open} onClose={() => setOpen(false)} feature={feature} />
    </div>
  );
}

/** One line of a plan's feature list. */
export function PlanLine({ title, body }: { title: string; body?: string }) {
  return (
    <li className="flex gap-3">
      <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#D8B4FE]" aria-hidden />
      <span>
        <span className="block text-[15px] font-medium text-white">
          {title}
        </span>
        {body && <span className="block text-sm text-[#A5A8C3]">{body}</span>}
      </span>
    </li>
  );
}
