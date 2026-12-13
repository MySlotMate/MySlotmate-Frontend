"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PromoterLinks from "~/components/profile/PromoterLinks";

export default function PromoterLinksPage() {
  return (
    <main className="min-h-screen bg-[#0A0B17] px-4 py-6 text-white sm:px-6 md:py-10">
      <div className="mx-auto max-w-[760px]">
        <Link
          href="/profile"
          className="mb-4 inline-flex items-center gap-1 text-sm text-white/60 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Profile
        </Link>
        <h1 className="font-outfit mb-1 text-[26px] font-semibold">
          My promoter links
        </h1>
        <p className="mb-5 text-sm text-white/60">
          Share your link or code. Bookings it brings show here.
        </p>
        <PromoterLinks />
      </div>
    </main>
  );
}
