import type { EventDTO } from "~/lib/api";
import { cancellationCopy } from "~/lib/cancellation";

const SUPPORT_EMAIL = "support@myslotmate.com";

/**
 * Pre-booking questions answered from the event's own data (CRO report E5),
 * plus FAQPage JSON-LD for search. Platform answers only: no per-host FAQ yet.
 */
export default function EventFaq({
  event,
  noun,
  feeAdded,
}: {
  event: Pick<
    EventDTO,
    | "is_free"
    | "payment_mode"
    | "is_online"
    | "location"
    | "cancellation_policy"
    | "terms_and_conditions"
  >;
  /** "session" for one-on-one listings, as the rest of the page says. */
  noun: "experience" | "session";
  /** A guest booking fee is added to the prices shown, at checkout. */
  feeAdded: boolean;
}) {
  const paidByUpi = !event.is_free && event.payment_mode === "upi";
  const faqs: { q: string; a: string; terms?: boolean }[] = [
    {
      q: "What is the cancellation policy?",
      a: cancellationCopy(event.cancellation_policy, noun),
    },
    event.is_free
      ? {
          q: "Do I need to pay?",
          a: `No, this ${noun} is free. Just book your spot so the host knows you're coming.`,
        }
      : {
          q: "How do I pay?",
          a: paidByUpi
            ? "Straight to the host by UPI. There's no platform fee, and the host handles refunds."
            : `Securely through Razorpay with UPI, cards or netbanking, or from your Myslotmate wallet.${
                feeAdded
                  ? " The price you see is the host's. A platform fee (incl. GST) is added at checkout, and you see it before you pay."
                  : ""
              }`,
        },
    {
      q: "How will I get my ticket?",
      a: `${paidByUpi ? "Once the host confirms your payment" : "As soon as you book"}, your ticket is sent to you on WhatsApp and email, and it stays in My journey.`,
    },
    event.is_online
      ? {
          q: "Where does it happen?",
          a: "It's online. The joining link appears on this page once you've booked.",
        }
      : {
          q: "Where does it happen?",
          a: event.location?.trim()
            ? `At ${event.location.trim()}. The map above shows the spot.`
            : "The host shares the exact place with booked guests.",
        },
    // The host's own terms, when they added any (the same text printed on the
    // ticket). Kept out of the search FAQ data below: it's rules, not an answer.
    ...(event.terms_and_conditions?.trim()
      ? [
          {
            q: "Terms & conditions",
            a: event.terms_and_conditions.trim(),
            terms: true,
          },
        ]
      : []),
    {
      q: "I have another question. Who do I ask?",
      a: `Write to us at ${SUPPORT_EMAIL} and we'll get you an answer before you book.`,
    },
  ];

  return (
    <section>
      <h2 className="font-outfit mb-4 text-lg font-medium text-white">
        Good to know
      </h2>
      <div className="divide-y divide-white/[0.08] rounded-[20px] border border-white/[0.06] bg-[#131328]">
        {faqs.map((f) => (
          <details key={f.q} className="group px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-white [&::-webkit-details-marker]:hidden">
              {f.q}
              <span
                aria-hidden
                className="text-white/50 transition group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-2 text-sm leading-6 whitespace-pre-line text-white/65">
              {f.a}
            </p>
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs
              .filter((f) => !f.terms)
              .map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
          }).replace(/</g, "\\u003c"),
        }}
      />
    </section>
  );
}
