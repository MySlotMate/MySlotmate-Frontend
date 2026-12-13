"use client";

/**
 * A promoter's link: myslotmate.com/r/CODE. Resolved from the browser (not
 * the server) so the click is counted once per guest's own IP, then sends the
 * guest to the event, or the host's profile, with ?ref=CODE for lib/promoter
 * to keep. An unknown code goes to /explore.
 */

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { resolvePromoterCode } from "~/lib/api";
import { saveRef } from "~/lib/promoter";

export default function PromoterRedirect() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    resolvePromoterCode(code)
      .then(({ data }) => {
        if (cancelled) return;
        // Providers' captureRef ran before this client-side redirect, so keep it here.
        saveRef(data.code);
        const ref = `?ref=${encodeURIComponent(data.code)}`;
        router.replace(
          data.event_slug
            ? `/experience/${data.event_slug}${ref}`
            : `/host/${data.host_slug}${ref}`,
        );
      })
      .catch(() => !cancelled && router.replace("/explore"));
    return () => {
      cancelled = true;
    };
  }, [code, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0A0B17] text-sm text-[#A5A8C3]">
      Opening…
    </main>
  );
}
