"use client";

/**
 * Promoters (Promoter links, Phase 1). A host gives a promoter a link and a
 * matching code; bookings from either show here with the commission owed.
 * The host pays the promoter themselves and marks it paid. No money moves
 * through Myslotmate.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Megaphone, Plus, X } from "lucide-react";
import { useEventsByHost } from "~/hooks/useApi";
import { useStoredAuth } from "~/hooks/useStoredAuth";
import { usePromotersAccess } from "~/hooks/usePromotersAccess";
import {
  createPromoter,
  getPromoterReport,
  listMyPromoters,
  markPromoterPaid,
  updatePromoter,
  type PromoterCommissionKind,
  type PromoterDTO,
} from "~/lib/api";
import {
  STATUS_LABEL,
  STATUS_TONE,
  commissionLabel,
  promoterLink,
  rupees,
} from "~/lib/promoter";

const card = "rounded-2xl border border-white/10 bg-[#121426]";
const input =
  "w-full rounded-xl border border-white/10 bg-[#0A0B17] px-3 py-2.5 text-sm text-white placeholder:text-[#555872] focus:border-[#A020F0] focus:outline-none";
const label = "mb-1 block text-xs font-medium text-[#A5A8C3]";

/** A code suggestion from a name: letters only, up to 10, at least 3. */
function suggestCode(name: string) {
  const c = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);
  return c.length >= 3 ? c : "";
}

function copy(text: string, what: string) {
  void navigator.clipboard
    .writeText(text)
    .then(() => toast.success(`${what} copied`));
}

function AddPromoter({ onDone }: { onDone: () => void }) {
  const { hostId } = useStoredAuth();
  const { data: events = [] } = useEventsByHost(hostId);
  const qc = useQueryClient();
  const [who, setWho] = useState("");
  const [code, setCode] = useState("");
  const [eventId, setEventId] = useState("");
  const [kind, setKind] = useState<PromoterCommissionKind>("percent");
  const [value, setValue] = useState("10");
  const [discount, setDiscount] = useState("0");

  const save = useMutation({
    mutationFn: () => {
      const v = Number(value);
      const isEmail = who.includes("@");
      return createPromoter({
        ...(isEmail ? { user_email: who.trim() } : { user_phone: who.trim() }),
        code: code.trim(),
        event_id: eventId || null,
        commission_kind: kind,
        commission_value: kind === "percent" ? v : Math.round(v * 100),
        discount_percent: Number(discount) || 0,
      });
    },
    onSuccess: () => {
      toast.success("Promoter added");
      void qc.invalidateQueries({ queryKey: ["promoters"] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <form
      className={`${card} mt-4 space-y-4 p-4`}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">Add a promoter</p>
        <button
          type="button"
          onClick={onDone}
          aria-label="Close"
          className="text-[#777B98] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="who">
            Their Myslotmate phone or email
          </label>
          <input
            id="who"
            required
            className={input}
            value={who}
            placeholder="98765 43210 or riya@gmail.com"
            onChange={(e) => {
              setWho(e.target.value);
              if (!code)
                setCode(suggestCode(e.target.value.split("@")[0] ?? ""));
            }}
          />
          <p className="mt-1 text-[11px] text-[#777B98]">
            They need an account so they can see their own numbers.
          </p>
        </div>
        <div>
          <label className={label} htmlFor="code">
            Code
          </label>
          <input
            id="code"
            required
            className={`${input} uppercase`}
            value={code}
            maxLength={16}
            placeholder="RIYA"
            onChange={(e) =>
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
            }
          />
          <p className="mt-1 text-[11px] text-[#777B98]">
            3–16 letters or digits. Link: {promoterLink(code || "CODE")}
          </p>
        </div>
        <div>
          <label className={label} htmlFor="events">
            Which events count
          </label>
          <select
            id="events"
            className={input}
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
          >
            <option value="">All my events</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className={label}>Commission</span>
          <div className="flex gap-2">
            <select
              aria-label="Commission type"
              className={`${input} w-auto`}
              value={kind}
              onChange={(e) =>
                setKind(e.target.value as PromoterCommissionKind)
              }
            >
              <option value="percent">% of ticket</option>
              <option value="flat">₹ per ticket</option>
            </select>
            <input
              aria-label="Commission amount"
              required
              type="number"
              min={1}
              max={kind === "percent" ? 50 : 5000}
              step={kind === "percent" ? 1 : 0.01}
              className={input}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <p className="mt-1 text-[11px] text-[#777B98]">
            {kind === "percent"
              ? "1–50% of the ticket price after any discount."
              : "₹1–₹5,000 per ticket."}{" "}
            Comes out of your earnings.
          </p>
        </div>
        <div>
          <label className={label} htmlFor="discount">
            Guest discount on the code (optional)
          </label>
          <input
            id="discount"
            type="number"
            min={0}
            max={50}
            className={input}
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
          <p className="mt-1 text-[11px] text-[#777B98]">
            0–50%. Guests who type the code get this off.
          </p>
        </div>
      </div>
      <button
        type="submit"
        disabled={save.isPending}
        className="rounded-full bg-[#A020F0] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {save.isPending ? "Adding…" : "Add promoter"}
      </button>
    </form>
  );
}

function PromoterBookings({ promoter }: { promoter: PromoterDTO }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["promoters", "report", promoter.id],
    queryFn: () =>
      getPromoterReport({ promoter_id: promoter.id }).then((r) => r.data),
  });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const bookings = data?.bookings ?? [];
  const earned = bookings.filter((b) => b.status === "earned");
  const pickedCents = earned
    .filter((b) => picked.has(b.booking_id))
    .reduce((s, b) => s + b.commission_cents, 0);

  const pay = useMutation({
    mutationFn: () => markPromoterPaid(promoter.id, [...picked], note),
    onSuccess: () => {
      toast.success("Marked paid");
      setPicked(new Set());
      setNote("");
      void qc.invalidateQueries({ queryKey: ["promoters"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading)
    return <div className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />;
  if (bookings.length === 0)
    return (
      <p className="py-3 text-center text-xs text-[#777B98]">
        No bookings from {promoter.user_name || "this promoter"} yet.
      </p>
    );

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-white/5">
        {bookings.map((b) => {
          const canPick = b.status === "earned";
          return (
            <li
              key={b.booking_id}
              className="flex items-center gap-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                aria-label="Select to mark paid"
                disabled={!canPick}
                checked={picked.has(b.booking_id)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(b.booking_id);
                  else next.delete(b.booking_id);
                  setPicked(next);
                }}
                className="h-4 w-4 accent-[#A020F0] disabled:opacity-30"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-white">{b.event_title}</p>
                <p className="text-xs text-[#777B98]">
                  {new Date(
                    b.occurrence_date ?? b.booked_at,
                  ).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}
                  {" · "}
                  {b.tickets} ticket{b.tickets === 1 ? "" : "s"} · via{" "}
                  {b.source}
                  {b.paid_note ? ` · ${b.paid_note}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-white">
                  {rupees(b.commission_cents)}
                </p>
                <p className={`text-xs ${STATUS_TONE[b.status]}`}>
                  {STATUS_LABEL[b.status]}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {earned.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row">
          <input
            className={input}
            value={note}
            maxLength={200}
            placeholder='How you paid, e.g. "UPI, 20 Dec"'
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            disabled={picked.size === 0 || pay.isPending}
            onClick={() => pay.mutate()}
            className="shrink-0 rounded-full bg-[#A020F0] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            Mark {picked.size > 0 ? `${rupees(pickedCents)} ` : ""}paid
          </button>
        </div>
      )}
      <p className="text-[11px] text-[#777B98]">
        Commission is earned 48 hours after the session. Pay your promoter
        yourself, then mark it paid here.
      </p>
    </div>
  );
}

function PromoterRow({ p }: { p: PromoterDTO }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const toggle = useMutation({
    mutationFn: () => updatePromoter(p.id, { is_active: !p.is_active }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["promoters"] }),
    onError: (e: Error) => toast.error(e.message),
  });
  const link = promoterLink(p.code);

  return (
    <li className={`${card} p-4 ${p.is_active ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white">
            {p.user_name || "Promoter"}
          </p>
          <p className="mt-0.5 text-xs text-[#A5A8C3]">
            <span className="font-mono text-[#E9D5FF]">{p.code}</span>
            {" · "}
            {p.event_title ?? "All events"}
            {" · "}
            {commissionLabel(p.commission_kind, p.commission_value)}
            {p.discount_percent > 0 &&
              ` · guests get ${p.discount_percent}% off`}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            onClick={() => copy(link, "Link")}
            className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-white hover:border-white/30"
          >
            <Copy className="h-3.5 w-3.5" /> Copy link
          </button>
          <button
            onClick={() => toggle.mutate()}
            disabled={toggle.isPending}
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-white hover:border-white/30"
          >
            {p.is_active ? "Turn off" : "Turn on"}
          </button>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
        {(
          [
            ["Clicks", p.clicks],
            ["Bookings", p.bookings],
            ["Sales", rupees(p.sales_cents)],
            ["Pending", rupees(p.pending_cents)],
            ["Earned (owed)", rupees(p.earned_cents)],
            ["Paid", rupees(p.paid_cents)],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/[0.03] py-2">
            <dt className="text-[10px] text-[#777B98] uppercase">{k}</dt>
            <dd className="text-sm font-semibold text-white">{v}</dd>
          </div>
        ))}
      </dl>
      <button
        onClick={() => setOpen(!open)}
        className="mt-3 text-xs font-semibold text-[#D8B4FE] hover:underline"
      >
        {open ? "Hide bookings" : "Bookings and payments"}
      </button>
      {open && (
        <div className="mt-2">
          <PromoterBookings promoter={p} />
        </div>
      )}
    </li>
  );
}

export default function PromotersPage() {
  const [adding, setAdding] = useState(false);
  const { data: access, isLoading: checking } = usePromotersAccess();
  const {
    data: promoters = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["promoters"],
    queryFn: () => listMyPromoters().then((r) => r.data),
    enabled: access === true,
    retry: false,
  });
  const owed = useMemo(
    () => promoters.reduce((s, p) => s + p.earned_cents, 0),
    [promoters],
  );

  if (checking) return <div className="min-h-screen bg-[#080914]" />;
  if (!access)
    return (
      <div className="min-h-screen bg-[#080914]">
        <main className="mx-auto w-full max-w-[1000px] px-4 py-6 sm:px-6 md:py-10">
          <h1 className="font-outfit text-[26px] leading-tight font-semibold tracking-[-0.01em] text-white sm:text-[32px]">
            Promoters
          </h1>
          <div className="mt-6 flex flex-col items-center rounded-2xl border border-white/10 bg-[#121426] px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#241333]">
              <Megaphone className="h-5 w-5 text-[#D8B4FE]" />
            </span>
            <p className="mt-4 text-base font-semibold text-white">
              Promoters isn&apos;t open for your account yet
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#A5A8C3]">
              We&apos;re trying it with a few hosts first. Ask our team to add
              you to the pilot.
            </p>
            <Link
              href="/support"
              className="mt-5 rounded-full bg-[#A020F0] px-5 py-2 text-sm font-semibold text-white"
            >
              Contact us
            </Link>
          </div>
        </main>
      </div>
    );

  return (
    <div className="min-h-screen bg-[#080914]">
      <main className="mx-auto w-full max-w-[1000px] px-4 py-6 sm:px-6 md:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-outfit text-[26px] leading-tight font-semibold tracking-[-0.01em] text-white sm:text-[32px]">
              Promoters
            </h1>
            <p className="mt-1 text-sm text-[#A5A8C3]">
              Give people a link and a code. See the bookings they bring and
              what you owe them.
            </p>
          </div>
          {!adding && (
            <button
              onClick={() => setAdding(true)}
              className="flex items-center gap-1.5 rounded-full bg-[#A020F0] px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Add promoter
            </button>
          )}
        </div>

        {adding && <AddPromoter onDone={() => setAdding(false)} />}

        {owed > 0 && (
          <div className="mt-4 rounded-2xl border border-amber-400/25 bg-amber-500/[0.08] p-4 text-sm text-amber-100">
            You owe your promoters {rupees(owed)} in earned commission. Pay
            them, then mark it paid below.
          </div>
        )}

        <div className="mt-4">
          {isLoading ? (
            <div className="space-y-2">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-2xl bg-white/[0.04]"
                />
              ))}
            </div>
          ) : error ? (
            <p className="text-sm text-red-300">{error.message}</p>
          ) : promoters.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-[#121426] p-8 text-center text-sm text-[#777B98]">
              <Megaphone className="mx-auto mb-2 h-6 w-6 text-[#A020F0]" />
              No promoters yet. Add a friend, a college group lead or a
              community page that shares your events.
            </div>
          ) : (
            <ul className="space-y-3">
              {promoters.map((p) => (
                <PromoterRow key={p.id} p={p} />
              ))}
            </ul>
          )}
        </div>

        <ul className="mt-6 space-y-1.5 text-xs leading-5 text-[#777B98]">
          <li className="flex gap-2">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> A code typed at
            checkout beats a link. Otherwise the latest link opened in the last
            30 days gets the credit.
          </li>
          <li className="flex gap-2">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Commission is on
            the ticket price after any discount, never the guest fee or taxes,
            and never more than you earn on the booking.
          </li>
          <li className="flex gap-2">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> A cancelled or
            refunded booking cancels its commission. Changing a rate only
            affects new bookings.
          </li>
          <li className="flex gap-2">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" /> A promoter&apos;s
            code doesn&apos;t unlock private events.{" "}
            <Link href="/host-guide" className="text-[#D8B4FE] hover:underline">
              Host Guide
            </Link>
          </li>
        </ul>
      </main>
    </div>
  );
}
