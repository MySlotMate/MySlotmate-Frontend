"use client";
import { useEffect, useState, useMemo } from "react";
import { useBookingFee, useListPublicEvents } from "~/hooks/useApi";
import {
  getSavedLocation,
  type CityLocation,
} from "~/components/LocationModal";
import { LuLoader2 } from "react-icons/lu";
import * as components from "~/components";
import Breadcrumb from "~/components/Breadcrumb";

import { ExperienceCard } from "~/components/ExperienceCard";
import { eventPriceLabel } from "~/lib/price";
import type { EventDTO } from "~/lib/api";
import { eventHasPassed } from "~/lib/eventDates";

export default function ExperiencesClient({
  initialEvents,
}: {
  initialEvents: EventDTO[];
}) {
  const bookingFee = useBookingFee();
  const [location, setLocation] = useState<CityLocation | null>(null);
  const [filterByLocation, setFilterByLocation] = useState(false);
  const [moodFilter, setMoodFilter] = useState<string>("all");
  const { data: fetchedEvents, isLoading } = useListPublicEvents();
  // Server-rendered data keeps the cards in the initial HTML; the client
  // query takes over once it resolves.
  const events = fetchedEvents ?? initialEvents;
  const showLoader = isLoading && initialEvents.length === 0;

  useEffect(() => {
    setLocation(getSavedLocation());
  }, []);

  const filteredEvents = useMemo(() => {
    if (!events) return [];

    let filtered = events;

    // Filter out experiences with nothing left to book. See eventHasPassed —
    // a custom-dates event keeps its FIRST date in `time`, so comparing that
    // alone would hide a trip whose later sessions are still on sale.
    const now = Date.now();
    filtered = filtered.filter((event) => !eventHasPassed(event, now));

    // Filter by location
    if (filterByLocation && location) {
      const cityLower = location.city.toLowerCase();
      const locationFiltered = filtered.filter((event) => {
        const eventLocation = event.location?.toLowerCase() ?? "";
        return (
          eventLocation.includes(cityLower) || cityLower.includes(eventLocation)
        );
      });
      if (locationFiltered.length > 0) {
        filtered = locationFiltered;
      }
    }

    // Filter by mood
    if (moodFilter !== "all") {
      filtered = filtered.filter(
        (event) => event.mood?.toLowerCase() === moodFilter.toLowerCase(),
      );
    }

    return filtered;
  }, [events, location, filterByLocation, moodFilter]);

  const moods = ["all", "adventure", "wellness", "social", "chill", "creative"];

  return (
    <main className="min-h-screen bg-[#080914] text-white">
      <components.Navbar />

      <div className="site-x mx-auto w-full max-w-[77rem] pt-24 pb-8">
        <Breadcrumb
          items={[{ label: "Home", href: "/" }, { label: "Experiences" }]}
          className="mb-6"
        />
        <div className="mb-8 flex flex-col gap-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="font-[Outfit,sans-serif] text-3xl font-bold tracking-[-0.05em] sm:text-5xl">
              Trending Now
            </h1>

            {location && (
              <button
                onClick={() => setFilterByLocation(!filterByLocation)}
                className={`rounded-full border border-[#652A91]/60 px-4 py-2 text-[11px] font-extrabold tracking-[0.08em] uppercase shadow-[0_10px_24px_rgba(74,141,194,0.08)] transition-all ${
                  filterByLocation
                    ? "bg-white/[0.04] text-[#D8B4FE]"
                    : "bg-[#121426]/90 text-[#5a88ac] hover:bg-[#121426]"
                }`}
              >
                {filterByLocation ? location.city : "Show All Locations"}
              </button>
            )}
          </div>

          {/* Mood Filters */}
          <div className="flex flex-wrap gap-6">
            {moods.map((mood) => (
              <button
                key={mood}
                onClick={() => setMoodFilter(mood)}
                className={`rounded-full border border-[#652A91]/60 px-4 py-2 text-[11px] font-extrabold tracking-[0.08em] uppercase shadow-[0_10px_24px_rgba(74,141,194,0.08)] transition-all ${
                  moodFilter === mood
                    ? "bg-white/[0.04] text-[#D8B4FE]"
                    : "bg-[#121426]/90 text-[#5a88ac] hover:bg-[#121426]"
                }`}
              >
                {mood === "all" ? "All" : mood}
              </button>
            ))}
          </div>
        </div>

        {showLoader ? (
          <div className="flex items-center justify-center py-20">
            <LuLoader2 className="h-10 w-10 animate-spin text-[#D8B4FE]" />
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#652A91]/60 bg-[#121426]/80 py-10 text-center text-sm text-[#A5A8C3]">
            No experiences found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredEvents.map((event) => (
              <ExperienceCard
                key={event.id}
                id={event.id}
                slug={event.slug}
                headline={event.mood ?? event.location ?? "Experience"}
                title={event.title}
                description={
                  event.hook_line ??
                  event.description ??
                  "Discover a hosted experience near you."
                }
                imageUrl={event.cover_image_url ?? ""}
                rating={
                  event.avg_rating !== null &&
                  event.avg_rating !== undefined &&
                  event.avg_rating !== 0
                    ? event.avg_rating.toFixed(1)
                    : "New"
                }
                price={eventPriceLabel(event, bookingFee)}
                time={event.time}
                location={event.location}
                isOnline={event.is_online}
                isRecurring={event.is_recurring}
                isPrivate={event.is_private}
                capacity={event.capacity}
                totalBookings={event.total_bookings}
                recurrenceRule={event.recurrence_rule}
                nextAvailableDate={event.next_available_date}
              />
            ))}
          </div>
        )}
      </div>

      <components.Home.Footer />
    </main>
  );
}
