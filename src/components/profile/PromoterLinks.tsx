"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Copy, Megaphone, Share2 } from "lucide-react";
import { toast } from "sonner";
import { getMyPromoterLinks } from "~/lib/api";
import {
  PROMOTERS_ENABLED,
  STATUS_LABEL,
  STATUS_TONE,
  commissionLabel,
  promoterLink,
  rupees,
} from "~/lib/promoter";

/** The signed-in user's promoter links; empty when they promote for nobody. */
export function useMyPromoterLinks(enabled = true) {
  return useQuery({
    queryKey: ["promoter-links"],
    queryFn: () => getMyPromoterLinks().then((r) => r.data),
    enabled: PROMOTERS_ENABLED && enabled,
    retry: false,
  });
}

/** On Profile: a way in, only for people who promote for a host. */
export function PromoterLinksCard() {
  const { data } = useMyPromoterLinks();
  const links = data?.promoters ?? [];
  if (links.length === 0) return null;
  const owed = links.reduce((s, p) => s + p.earned_cents + p.pending_cents, 0);
  return (
    <Link
      href="/profile/promoter-links"
      className="mb-4 flex items-center gap-3 rounded-2xl border border-[#A020F0]/30 bg-[#A020F0]/[0.08] p-4 transition hover:border-[#A020F0]/60"
    >
      <Megaphone className="h-5 w-5 shrink-0 text-[#D8B4FE]" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">My promoter links</p>
        <p className="text-xs text-white/60">
          {links.length} host{links.length === 1 ? "" : "s"} · {rupees(owed)}{" "}
          coming to you
        </p>
      </div>
      <ChevronRight className="h-4 w-4 text-white/60" />
    </Link>
  );
}

async function share(link: string, host: string) {
  const text = `Book with ${host} on Myslotmate: ${link}`;
  if (navigator.share) {
    await navigator.share({ text, url: link }).catch(() => undefined);
    return;
  }
  window.open(
    `https://wa.me/?text=${encodeURIComponent(text)}`,
    "_blank",
    "noopener",
  );
}

/** The full page: each host's link and code, numbers and bookings. */
export default function PromoterLinks() {
  const { data, isLoading } = useMyPromoterLinks();
  const links = data?.promoters ?? [];
  const bookings = data?.bookings ?? [];

  if (isLoading)
    return <div className="h-40 animate-pulse rounded-2xl bg-white/[0.04]" />;
  if (links.length === 0)
    return (
      <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-white/60">
        You don&apos;t promote for any host yet. When a host adds you, your link
        and code show up here.
      </p>
    );

  return (
    <div className="space-y-4">
      {links.map((p) => {
        const link = promoterLink(p.code);
        const mine = bookings.filter((b) => b.promoter_id === p.id);
        return (
          <section
            key={p.id}
            className="rounded-2xl border border-white/10 bg-[#121426] p-4"
          >
            <p className="text-xs text-white/50">For</p>
            <p className="font-semibold text-white">
              {p.host_name}
              {p.event_title ? ` · ${p.event_title}` : " · all events"}
              {!p.is_active && (
                <span className="ml-2 text-xs text-amber-300">
                  turned off by the host
                </span>
              )}
            </p>
            <p className="mt-1 text-xs text-white/60">
              You earn {commissionLabel(p.commission_kind, p.commission_value)}
              {p.discount_percent > 0 &&
                ` · guests get ${p.discount_percent}% off with your code`}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <code className="rounded-lg bg-white/[0.06] px-3 py-1.5 text-sm text-[#E9D5FF]">
                {p.code}
              </code>
              <button
                onClick={() =>
                  void navigator.clipboard
                    .writeText(link)
                    .then(() => toast.success("Link copied"))
                }
                className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-white hover:border-white/30"
              >
                <Copy className="h-3.5 w-3.5" /> Copy link
              </button>
              <button
                onClick={() => void share(link, p.host_name)}
                className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-white hover:border-white/30"
              >
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
              {(
                [
                  ["Clicks", p.clicks],
                  ["Bookings", p.bookings],
                  ["Pending", rupees(p.pending_cents)],
                  ["Earned", rupees(p.earned_cents)],
                  ["Paid", rupees(p.paid_cents)],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white/[0.03] py-2">
                  <dt className="text-[10px] text-white/50 uppercase">{k}</dt>
                  <dd className="text-sm font-semibold text-white">{v}</dd>
                </div>
              ))}
            </dl>
            {mine.length > 0 && (
              <ul className="mt-3 divide-y divide-white/5 text-sm">
                {mine.slice(0, 20).map((b) => (
                  <li
                    key={b.booking_id}
                    className="flex justify-between gap-3 py-2"
                  >
                    <span className="min-w-0 truncate text-white/80">
                      {b.event_title} · {b.tickets} ticket
                      {b.tickets === 1 ? "" : "s"}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="font-semibold text-white">
                        {rupees(b.commission_cents)}
                      </span>{" "}
                      <span className={`text-xs ${STATUS_TONE[b.status]}`}>
                        {STATUS_LABEL[b.status]}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <p className="text-xs leading-5 text-white/50">
        Commission is earned 48 hours after the session and paid to you by the
        host directly. A cancelled booking cancels its commission.
      </p>
    </div>
  );
}
