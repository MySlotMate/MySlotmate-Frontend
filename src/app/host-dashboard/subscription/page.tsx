"use client";

/**
 * Subscription: the Free and Pro plans side by side, buying Pro (once, or with
 * automatic renewal), turning renewal off, and past payments with invoices.
 */

import Link from "next/link";
import { Crown } from "lucide-react";
import FeeReceiptButton from "~/components/billing/FeeReceiptButton";
import { PlanLine, ProCheckout } from "~/components/host-dashboard/Pro";
import { useHostPro } from "~/hooks/useHostPro";
import { useHostTier } from "~/hooks/useHostTier";
import { rupees } from "~/lib/boost";
import { VERIFY_HREF } from "~/lib/hostTier";
import { PRO_FEATURES, proDate } from "~/lib/pro";

const FREE = [
  "Free events and your booking page",
  "Paid events and passes, once verified",
  "1:1 sessions, for professional hosts",
  "Tickets, QR check-in and walk-ins",
  "Guest messages and calendar",
  "Withdraw earnings to your bank",
];

const DAY = 86_400_000;

export default function SubscriptionPage() {
  const { data, isLoading, open } = useHostPro();
  const { isVerified, isLoading: tierLoading } = useHostTier();
  const closed = Boolean(data) && !open;
  const until = data?.active_until;
  const renews = data?.autopay && data.autopay.status !== "failed";
  const daysLeft = until
    ? Math.ceil((new Date(until).getTime() - Date.now()) / DAY)
    : 0;

  return (
    <main className="mx-auto w-full max-w-[1000px] px-4 py-6 sm:px-6 md:py-10">
      <h1 className="font-outfit text-[26px] leading-tight font-semibold tracking-[-0.01em] text-white sm:text-[32px]">
        Subscription
      </h1>
      <p className="mt-1 text-sm text-[#A5A8C3]" aria-live="polite">
        {isLoading || !data
          ? "Hosting is free. Pro adds more tools."
          : closed
            ? "Hosting is free. Pro isn't open to you yet."
            : data.active && renews
              ? "You're on Pro."
              : data.active && until
                ? `You're on Pro until ${proDate(until)}.${daysLeft <= 7 ? " Add more time below to keep it." : ""}`
                : until
                  ? `Your Pro ended on ${proDate(until)}. What you already set up still works.`
                  : "You're on the Free plan. Pro adds more tools."}
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {!closed && (
          <section
            aria-labelledby="plan-pro"
            className="rounded-3xl border border-[#A020F0]/60 bg-gradient-to-br from-[#241333] via-[#121426] to-[#121426] p-5 sm:p-7 md:order-2"
          >
            <div className="flex items-center justify-between">
              <h2
                id="plan-pro"
                className="font-outfit flex items-center gap-2 text-2xl font-semibold text-white"
              >
                <Crown className="h-6 w-6 text-[#D8B4FE]" aria-hidden /> Pro
              </h2>
              {data?.active && <Current />}
            </div>
            <div className="mt-5">
              <ProCheckout />
            </div>
            <p className="mt-6 text-sm font-semibold text-white">
              Everything in Free, plus
            </p>
            <ul className="mt-3 space-y-3">
              {Object.values(PRO_FEATURES).map((f) => (
                <PlanLine key={f.title} {...f} />
              ))}
            </ul>
          </section>
        )}

        <section
          aria-labelledby="plan-free"
          className="rounded-3xl border border-white/10 bg-[#121426] p-5 sm:p-7"
        >
          <div className="flex items-center justify-between">
            <h2
              id="plan-free"
              className="font-outfit text-2xl font-semibold text-white"
            >
              Free
            </h2>
            {data && !data.active && <Current />}
          </div>
          <p className="font-outfit mt-5 text-[40px] leading-none font-semibold text-white">
            ₹0
          </p>
          <ul className="mt-6 space-y-3">
            {FREE.map((t) => (
              <PlanLine key={t} title={t} />
            ))}
          </ul>
        </section>
      </div>

      {!closed && !tierLoading && !isVerified && (
        <p className="mt-4 text-sm text-[#A5A8C3]">
          Pro doesn&apos;t replace verification. To charge guests on either
          plan,{" "}
          <Link
            href={VERIFY_HREF}
            className="font-semibold text-[#D8B4FE] hover:text-white"
          >
            get verified
          </Link>
          . It&apos;s free.
        </p>
      )}

      {data && data.payments.length > 0 && (
        <section
          aria-labelledby="plan-payments"
          className="mt-6 rounded-2xl border border-white/10 bg-[#121426] p-5"
        >
          <h2 id="plan-payments" className="text-sm font-semibold text-white">
            Payments
          </h2>
          <ul className="mt-2 divide-y divide-white/[0.06]">
            {data.payments.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm"
              >
                <span>
                  <span className="block text-white/85">
                    Pro {p.plan}, paid {proDate(p.paid_at)}
                  </span>
                  <span className="text-xs text-white/50">
                    {proDate(p.period_from)} to {proDate(p.period_until)}
                  </span>
                </span>
                <span className="flex items-center gap-4">
                  <span className="text-white/70">
                    {rupees(p.amount_cents)}
                  </span>
                  {p.invoice_id && p.invoice_number && (
                    <FeeReceiptButton
                      doc={{
                        id: p.invoice_id,
                        kind: "invoice",
                        number: p.invoice_number,
                      }}
                      label="Invoice"
                    />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function Current() {
  return (
    <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
      Your plan
    </span>
  );
}
