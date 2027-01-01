"use client";

import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type UseQueryResult,
  type UseMutationResult,
} from "@tanstack/react-query";
import * as api from "~/lib/api";
import type { BookingFee } from "~/lib/price";

/* ═══ Query Keys ═══════════════════════════════════════════════ */

export const queryKeys = {
  myProfile: (userId: string) => ["myProfile", userId] as const,
  applicationStatus: (userId: string) => ["applicationStatus", userId] as const,
  myHost: (userId: string) => ["myHost", userId] as const,
  hostDashboard: (hostId: string) => ["hostDashboard", hostId] as const,
  hostAttentionItems: (hostId: string) =>
    ["hostAttentionItems", hostId] as const,
  todaySchedule: (hostId: string) => ["todaySchedule", hostId] as const,
  eventsByHost: (hostId: string) => ["eventsByHost", hostId] as const,
  calendarEvents: (hostId: string) => ["calendarEvents", hostId] as const,
  hostEventsFiltered: (hostId: string, filters?: Record<string, string>) =>
    ["hostEventsFiltered", hostId, filters] as const,
  event: (eventId: string) => ["event", eventId] as const,
  eventAvailability: (eventId: string) =>
    ["eventAvailability", eventId] as const,
  eventOccurrencesForHost: (eventId: string, hostId: string) =>
    ["eventOccurrencesForHost", eventId, hostId] as const,
  experienceTemplates: (mood: string) => ["experienceTemplates", mood] as const,
  eventAttendees: (eventId: string) => ["eventAttendees", eventId] as const,
  reviewsByEvent: (eventId: string) => ["reviewsByEvent", eventId] as const,
  eventRating: (eventId: string) => ["eventRating", eventId] as const,
  savedExperiences: (userId: string) => ["savedExperiences", userId] as const,
  isExperienceSaved: (eventId: string, userId: string) =>
    ["isExperienceSaved", eventId, userId] as const,
  bookingsByUser: (userId: string) => ["bookingsByUser", userId] as const,
  booking: (bookingId: string) => ["booking", bookingId] as const,
  myJoinRequest: (eventId: string, occurrenceDate: string) =>
    ["myJoinRequest", eventId, occurrenceDate] as const,
  hostJoinRequests: (status?: string) =>
    ["hostJoinRequests", status ?? "all"] as const,
  hostPendingJoinRequests: ["hostPendingJoinRequests"] as const,
  payoutMethods: (hostId: string) => ["payoutMethods", hostId] as const,
  earnings: (hostId: string) => ["earnings", hostId] as const,
  payoutHistory: (hostId: string) => ["payoutHistory", hostId] as const,
  platformBalance: ["platformBalance"] as const,
  platformPayoutMethods: ["platformPayoutMethods"] as const,
  eventMessages: (eventId: string) => ["eventMessages", eventId] as const,
  hostMessages: (hostId: string) => ["hostMessages", hostId] as const,
  supportTicket: (ticketId: string) => ["supportTicket", ticketId] as const,
  userTickets: (userId: string) => ["userTickets", userId] as const,
  listHosts: ["listHosts"] as const,
  listPublicEvents: ["listPublicEvents"] as const,
  blogs: ["blogs"] as const,
  blog: (blogId: string) => ["blog", blogId] as const,
  blogsByCategory: (category: string) => ["blogsByCategory", category] as const,
  publicHostProfile: (hostId: string) => ["publicHostProfile", hostId] as const,
  pendingHostApplications: ["pendingHostApplications"] as const,
  userProfile: (userId: string) => ["userProfile", userId] as const,
};

/* ═══ Queries ══════════════════════════════════════════════════ */

export function useMyProfile(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.myProfile(userId ?? ""),
    queryFn: () => api.getMyProfile(userId!),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useUserProfile(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.userProfile(userId ?? ""),
    queryFn: () => api.getMyProfile(userId!),
    enabled: !!userId,
    staleTime: 10 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useApplicationStatus(
  userId: string | null,
): UseQueryResult<api.ApplicationStatusResponse> {
  return useQuery({
    queryKey: queryKeys.applicationStatus(userId ?? ""),
    queryFn: async () => {
      try {
        const result = await api.getApplicationStatus(userId!);
        return result;
      } catch (err) {
        const error = err as Error & { status?: number };
        const errorMsg = error?.message ?? "";
        const status = error?.status;

        // If it's a 404 (not found), it means no application exists yet
        if (status === 404) {
          return {
            success: false,
            data: {},
            error: "No application found",
          } as api.Envelope<api.ApplicationStatusResponse>;
        }

        // For any other error, if it contains "application" or "already",
        // it might mean application exists but there's an issue fetching it
        if (
          errorMsg.toLowerCase().includes("application") ||
          errorMsg.toLowerCase().includes("already")
        ) {
          return {
            success: true,
            data: {
              status: {
                id: userId ?? "",
                application_status: "pending" as const,
              },
            },
          } as api.Envelope<api.ApplicationStatusResponse>;
        }

        // Re-throw other errors
        throw err;
      }
    },
    enabled: !!userId,
    staleTime: 30 * 1000,
    select: (res) => {
      const extracted = res?.data;
      return extracted;
    },
    retry: false,
  });
}

export function useMyHost(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.myHost(userId ?? ""),
    queryFn: () => api.getMyHost(userId!),
    enabled: !!userId,
    staleTime: 2 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useListHosts(
  initialData?: api.Envelope<api.PublicHostProfileDTO[]>,
) {
  // An empty seed means the server fetch failed: let the browser fetch.
  const seed = initialData?.data.length ? initialData : undefined;
  return useQuery({
    queryKey: queryKeys.listHosts,
    queryFn: () => api.listHosts(),
    staleTime: 5 * 60 * 1000,
    initialData: seed,
    initialDataUpdatedAt: seed ? Date.now() : undefined,
    select: (res) => res.data,
  });
}

export function useListPublicEvents(
  initialData?: api.Envelope<api.EventDTO[]>,
) {
  // An empty seed means the server fetch failed: let the browser fetch.
  const seed = initialData?.data.length ? initialData : undefined;
  return useQuery({
    queryKey: queryKeys.listPublicEvents,
    queryFn: () => api.listPublicEvents(),
    staleTime: 5 * 60 * 1000,
    initialData: seed,
    initialDataUpdatedAt: seed ? Date.now() : undefined,
    select: (res) => res.data,
  });
}

export function usePlatformSetting<T = unknown>(
  key: string,
  initialData?: api.Envelope<T>,
) {
  return useQuery({
    queryKey: ["platformSetting", key],
    queryFn: () => api.getPlatformSetting<T>(key),
    staleTime: 5 * 60 * 1000,
    initialData,
    initialDataUpdatedAt: initialData ? Date.now() : undefined,
    select: (res) => res.data,
  });
}

/**
 * The guest booking fee (undefined while loading). Pages that server-render
 * prices pass the server-fetched value so the first paint already includes it.
 */
export function useBookingFee(initial?: BookingFee | null) {
  return usePlatformSetting<BookingFee>(
    "booking_fee",
    initial ? { success: true, data: initial } : undefined,
  ).data;
}

export function useListBlogs(pagination?: { limit?: number; offset?: number }) {
  return useQuery({
    queryKey: [...queryKeys.blogs, pagination] as const,
    queryFn: () => api.listBlogs(pagination),
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data,
  });
}

/** Admin-only: lists every blog including unpublished drafts. Disabled until
 *  an idToken is available. */
export function useAdminBlogs(
  idToken: string | null,
  pagination?: { limit?: number; offset?: number },
) {
  return useQuery({
    queryKey: [...queryKeys.blogs, "admin", pagination] as const,
    queryFn: () => api.listAdminBlogs(idToken!, pagination),
    enabled: !!idToken,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

export function useBlog(blogId: string | null, idToken?: string | null) {
  return useQuery({
    queryKey: [...queryKeys.blog(blogId ?? ""), idToken ? "admin" : "public"],
    queryFn: () => api.getBlog(blogId!, idToken ?? undefined),
    enabled: !!blogId,
    staleTime: 2 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useBlogsByCategory(
  category: string | null,
  pagination?: { limit?: number; offset?: number },
) {
  return useQuery({
    queryKey: [
      ...queryKeys.blogsByCategory(category ?? ""),
      pagination,
    ] as const,
    queryFn: () => api.listBlogsByCategory(category!, pagination),
    enabled: !!category,
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function usePendingHostApplications(idToken: string | null) {
  return useQuery({
    queryKey: queryKeys.pendingHostApplications,
    queryFn: () => api.listPendingHostApplications(idToken!),
    enabled: !!idToken,
    staleTime: 30 * 1000,
    select: (res) => res.data,
  });
}

export function usePlatformBalance(idToken: string | null) {
  return useQuery({
    queryKey: queryKeys.platformBalance,
    queryFn: async () => {
      try {
        const result = await api.getPlatformBalance(idToken!);
        console.log("✅ getPlatformBalance response:", result);
        return result;
      } catch (err) {
        console.error("❌ getPlatformBalance error:", err);
        throw err;
      }
    },
    enabled: !!idToken,
    staleTime: 60 * 1000,
    select: (res) => {
      console.log("💾 usePlatformBalance select - res.data:", res.data);
      return res.data;
    },
  });
}

export function usePlatformPayoutMethods(idToken: string | null) {
  return useQuery({
    queryKey: queryKeys.platformPayoutMethods,
    queryFn: async () => {
      try {
        const result = await api.getPlatformPayoutMethods(idToken!);
        console.log("✅ getPlatformPayoutMethods response:", result);
        return result;
      } catch (err) {
        console.error("❌ getPlatformPayoutMethods error:", err);
        throw err;
      }
    },
    enabled: !!idToken,
    staleTime: 2 * 60 * 1000,
    select: (res) => {
      console.log("💾 usePlatformPayoutMethods select - res.data:", res.data);
      return res.data;
    },
  }) as UseQueryResult<api.PayoutMethodDTO[] | undefined, unknown>;
}

export function usePublicHostProfile(hostId: string | null) {
  return useQuery({
    queryKey: queryKeys.publicHostProfile(hostId ?? ""),
    queryFn: () => api.getPublicHostProfile(hostId!),
    enabled: !!hostId,
    staleTime: 2 * 60 * 1000,
    select: (res) => res.data,
  });
}

/**
 * A host's public events including past ones. `supported` is false while the
 * backend doesn't have the endpoint, so callers can say so honestly.
 */
export function usePublicHostEvents(hostId: string | null) {
  const q = useQuery({
    queryKey: ["publicHostEvents", hostId ?? ""],
    queryFn: async () => {
      try {
        return {
          supported: true,
          events: (await api.getPublicHostEvents(hostId!)).data ?? [],
        };
      } catch {
        return { supported: false, events: [] as api.EventDTO[] };
      }
    },
    enabled: !!hostId,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  return {
    events: q.data?.events,
    supported: q.data?.supported ?? false,
    isLoading: q.isLoading,
  };
}

/** Someone's profile albums; `supported` is false until the backend has them. */
export function useProfileAlbums(owner: {
  userId?: string | null;
  hostId?: string | null;
}) {
  const key = owner.userId ? `u:${owner.userId}` : `h:${owner.hostId ?? ""}`;
  const q = useQuery({
    queryKey: ["profileAlbums", key],
    queryFn: async () => {
      try {
        const res = owner.userId
          ? await api.getUserAlbums(owner.userId)
          : await api.getHostAlbums(owner.hostId!);
        return { supported: true, items: res.data ?? [] };
      } catch {
        return { supported: false, items: [] as api.ProfileAlbumDTO[] };
      }
    },
    enabled: Boolean(owner.userId ?? owner.hostId),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const items = [...(q.data?.items ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((a) => ({
      ...a,
      photos: [...a.photos].sort((x, y) => x.position - y.position),
    }));
  return {
    items,
    supported: q.data?.supported ?? false,
    isLoading: q.isLoading,
  };
}

function useAlbumMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["profileAlbums"] }),
  });
}

export const useSaveAlbum = () =>
  useAlbumMutation(({ id, body }: { id?: string; body: api.AlbumPayload }) =>
    id
      ? api.updateAlbum(id, body)
      : api.createAlbum({ ...body, title: body.title ?? "Untitled" }),
  );
export const useDeleteAlbum = () =>
  useAlbumMutation((id: string) => api.deleteAlbum(id));
export const useAddAlbumPhotos = () =>
  useAlbumMutation(
    ({ albumId, items }: { albumId: string; items: api.AlbumPhotoPayload[] }) =>
      api.addAlbumPhotos(albumId, items),
  );
export const useDeleteAlbumPhoto = () =>
  useAlbumMutation(
    ({ albumId, photoId }: { albumId: string; photoId: string }) =>
      api.deleteAlbumPhoto(albumId, photoId),
  );

export function useHostDashboard(hostId: string | null, userId: string | null) {
  return useQuery({
    queryKey: queryKeys.hostDashboard(hostId ?? ""),
    queryFn: () => api.getHostDashboard(hostId!, userId!),
    enabled: !!hostId && !!userId,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

export function useHostAttentionItems(hostId: string | null) {
  return useQuery({
    queryKey: queryKeys.hostAttentionItems(hostId ?? ""),
    queryFn: () => api.getHostAttentionItems(hostId!),
    enabled: !!hostId,
    staleTime: 60 * 1000,
    select: (res) => res.data?.items ?? [],
  });
}

export function useTodaySchedule(hostId: string | null) {
  return useQuery({
    queryKey: queryKeys.todaySchedule(hostId ?? ""),
    queryFn: () => api.getTodaySchedule(hostId!),
    enabled: !!hostId,
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useEventsByHost(hostId: string | null) {
  return useQuery({
    queryKey: queryKeys.eventsByHost(hostId ?? ""),
    queryFn: () => api.getEventsByHost(hostId!),
    enabled: !!hostId,
    staleTime: 0, // Set to 0 to always fetch fresh data
    select: (res) => res.data,
  });
}

export function useCalendarEvents(hostId: string | null) {
  return useQuery({
    queryKey: queryKeys.calendarEvents(hostId ?? ""),
    queryFn: () => api.getCalendarEvents(hostId!),
    enabled: !!hostId,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

/**
 * `initialData` seeds the cache with an event the server already rendered
 * (see `experience/[slug]/page.tsx`), so the detail page doesn't immediately
 * refetch data it was just handed. `initialDataUpdatedAt` is required for that
 * to hold — without it React Query treats the seed as fetched at epoch, sees it
 * as stale against `staleTime`, and refetches on mount anyway.
 */
/**
 * The join link of an online event, for people allowed to join (the host, an
 * admin, or a guest who booked). Null when the caller may not see it or the
 * event has none. Ask only when signed in: the API needs a token.
 */
export function useEventJoinLink(
  eventId: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: ["event-join-link", eventId ?? ""] as const,
    queryFn: () => api.getEventJoinLink(eventId!),
    enabled: !!eventId && enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data.meeting_link || null,
  });
}

export function useEvent(
  eventId: string | null,
  initialData?: api.Envelope<api.EventDTO>,
) {
  return useQuery({
    queryKey: queryKeys.event(eventId ?? ""),
    queryFn: () => api.getEvent(eventId!),
    enabled: !!eventId,
    staleTime: 2 * 60 * 1000,
    initialData,
    initialDataUpdatedAt: initialData ? Date.now() : undefined,
    select: (res) => res.data,
  });
}

export function useEventAvailability(eventId: string | null) {
  return useQuery({
    queryKey: queryKeys.eventAvailability(eventId ?? ""),
    queryFn: () => api.getEventAvailability(eventId!),
    enabled: !!eventId,
    staleTime: 30 * 1000,
    select: (res) => res.data,
  });
}

export function useExperienceTemplates(mood: string | null) {
  return useQuery({
    queryKey: queryKeys.experienceTemplates(mood ?? ""),
    queryFn: () => api.listExperienceTemplates(mood ?? undefined),
    enabled: !!mood,
    staleTime: 10 * 60 * 1000, // 10 min — templates change rarely
    select: (res) => res.data,
  });
}

export function useEventOccurrencesForHost(
  eventId: string | null,
  hostId: string | null,
) {
  return useQuery({
    queryKey: queryKeys.eventOccurrencesForHost(eventId ?? "", hostId ?? ""),
    queryFn: () => api.getEventOccurrencesForHost(eventId!, hostId!),
    enabled: !!eventId && !!hostId,
    staleTime: 30 * 1000,
    select: (res) => res.data,
  });
}

export function useEventAttendees(eventId: string | null, date?: string) {
  return useQuery({
    queryKey: [...queryKeys.eventAttendees(eventId ?? ""), date],
    queryFn: () => api.getEventAttendees(eventId!, date),
    enabled: !!eventId,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

export function useReviewsByEvent(eventId: string | null) {
  return useQuery({
    queryKey: queryKeys.reviewsByEvent(eventId ?? ""),
    queryFn: () => api.getReviewsByEvent(eventId!),
    enabled: !!eventId,
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useEventRating(eventId: string | null) {
  return useQuery({
    queryKey: queryKeys.eventRating(eventId ?? ""),
    queryFn: () => api.getEventRating(eventId!),
    enabled: !!eventId,
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useSavedExperiences(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.savedExperiences(userId ?? ""),
    queryFn: () => api.getSavedExperiences(userId!),
    enabled: !!userId,
    staleTime: 2 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useIsExperienceSaved(
  eventId: string | null,
  userId: string | null,
) {
  return useQuery({
    queryKey: queryKeys.isExperienceSaved(eventId ?? "", userId ?? ""),
    queryFn: () => api.isExperienceSaved(eventId!, userId!),
    enabled: !!eventId && !!userId,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

export function useBookingsByUser(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.bookingsByUser(userId ?? ""),
    queryFn: () => api.getBookingsByUser(userId!),
    enabled: !!userId,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

export function useBooking(bookingId: string | null) {
  return useQuery({
    queryKey: queryKeys.booking(bookingId ?? ""),
    queryFn: () => api.getBooking(bookingId!),
    enabled: !!bookingId,
    staleTime: 5 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function usePayoutMethods(
  hostId: string | null,
  idToken?: string | null,
) {
  return useQuery({
    queryKey: [
      ...queryKeys.payoutMethods(hostId ?? ""),
      idToken ?? "",
    ] as const,
    queryFn: () => api.getPayoutMethods(hostId!, idToken!),
    enabled: !!hostId && !!idToken,
    staleTime: 2 * 60 * 1000,
    select: (res) => res.data,
  });
}

/** Does co-hosting touch this host at all — invited to someone else's
 *  experience, or sharing one of their own? Returns nothing (not an error) for
 *  anyone who is not a host, so it is safe to call from the navbar. */
export function useCoHostSummary(idToken?: string | null) {
  return useQuery({
    queryKey: ["cohostSummary", idToken ?? ""] as const,
    queryFn: () => api.getCoHostSummary(idToken!),
    enabled: !!idToken,
    retry: false,
    staleTime: 2 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useEarnings(hostId: string | null, idToken?: string | null) {
  return useQuery({
    queryKey: [...queryKeys.earnings(hostId ?? ""), idToken ?? ""] as const,
    queryFn: () => api.getEarnings(hostId!, idToken!),
    enabled: !!hostId && !!idToken,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

export function useHostSales(
  idToken?: string | null,
  pagination?: { limit?: number; offset?: number },
) {
  return useQuery({
    queryKey: ["hostSales", idToken ?? "", pagination] as const,
    queryFn: () => api.getHostSales(idToken!, pagination),
    enabled: !!idToken,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

/** Paginated, future-proof variant of useHostSales using useInfiniteQuery.
 *  Loads `pageSize` rows per fetch; UI calls `fetchNextPage()` for "Load more".
 *  `fromDate` is an optional RFC3339 cutoff. */
export function useInfiniteHostSales(
  idToken?: string | null,
  fromDate?: string,
  pageSize = 50,
) {
  return useInfiniteQuery({
    queryKey: ["hostSales", "infinite", idToken ?? "", fromDate ?? ""] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api.getHostSales(idToken!, {
        limit: pageSize,
        offset: pageParam,
        fromDate,
      }),
    enabled: !!idToken,
    staleTime: 60 * 1000,
    getNextPageParam: (lastPage, allPages) => {
      const lastCount = lastPage?.data?.length ?? 0;
      // Backend returned fewer than pageSize → no more rows.
      if (lastCount < pageSize) return undefined;
      return allPages.length * pageSize;
    },
  });
}

export function usePayoutHistory(
  hostId: string | null,
  idToken?: string | null,
  pagination?: { limit?: number; offset?: number },
) {
  return useQuery({
    queryKey: [
      ...queryKeys.payoutHistory(hostId ?? ""),
      idToken ?? "",
      pagination,
    ] as const,
    queryFn: () => api.getPayoutHistory(hostId!, idToken!, pagination),
    enabled: !!hostId && !!idToken,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

/** The host's tax profile (PAN, GSTIN). Resolves to null when the host has
 *  not added one yet (404), so callers can prompt for it. */
export function useHostTaxProfile(
  hostId: string | null,
  idToken?: string | null,
) {
  return useQuery({
    queryKey: ["hostTaxProfile", hostId ?? "", idToken ?? ""] as const,
    queryFn: async (): Promise<api.HostTaxProfileDTO | null> => {
      try {
        const res = await api.getHostTaxProfile(hostId!, idToken!);
        return res.data ?? null;
      } catch (e) {
        if ((e as { status?: number }).status === 404) return null;
        throw e;
      }
    },
    enabled: !!hostId && !!idToken,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function useUpdateHostTaxProfile(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      hostId: string;
      body: api.UpdateHostTaxProfilePayload;
    }) => api.updateHostTaxProfile(vars.hostId, vars.body, idToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["hostTaxProfile"] });
    },
  });
}

/** 404-tolerant read: resolves to null when the backend has nothing (or
 *  doesn't serve the route yet), so screens can fall back quietly. */
async function orNull<T>(p: Promise<api.Envelope<T>>): Promise<T | null> {
  try {
    return (await p).data ?? null;
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 404 || status === 405 || status === 501) return null;
    throw e;
  }
}

/** Can this host pick weekly payouts, plus strikes and any balance owed. */
export function usePayoutEligibility(
  hostId: string | null,
  idToken?: string | null,
) {
  return useQuery({
    queryKey: ["payoutEligibility", hostId ?? "", idToken ?? ""] as const,
    queryFn: () => orNull(api.getPayoutEligibility(hostId!, idToken!)),
    enabled: !!hostId && !!idToken,
    staleTime: 60 * 1000,
    retry: false,
  });
}

/** The event's current Marketing Boost, or null when there is none. */
export function useEventBoost(eventId: string | null, idToken?: string | null) {
  return useQuery({
    queryKey: ["eventBoost", eventId ?? "", idToken ?? ""] as const,
    queryFn: () => orNull(api.getEventBoost(eventId!, idToken!)),
    enabled: !!eventId && !!idToken,
    staleTime: 30 * 1000,
    retry: false,
  });
}

/** Every Boost this host has requested (Promote page, Boosted badges). */
export function useHostBoosts(idToken?: string | null) {
  return useQuery({
    queryKey: ["hostBoosts", idToken ?? ""] as const,
    queryFn: async () =>
      (await orNull(api.getHostBoosts(idToken!))) ?? ([] as api.BoostDTO[]),
    enabled: !!idToken,
    staleTime: 30 * 1000,
    retry: false,
  });
}

function useBoostMutation<V>(
  idToken: string | null,
  fn: (vars: V, token: string) => Promise<api.Envelope<api.BoostDTO>>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => fn(vars, idToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["eventBoost"] });
      void qc.invalidateQueries({ queryKey: ["hostBoosts"] });
    },
  });
}

export const useRequestBoost = (idToken: string | null) =>
  useBoostMutation(
    idToken,
    (v: { eventId: string; body: api.BoostRequestPayload }, t) =>
      api.requestBoost(v.eventId, v.body, t),
  );

export const useAcceptBoost = (idToken: string | null) =>
  useBoostMutation(idToken, (boostId: string, t) =>
    api.acceptBoost(boostId, t),
  );

export const useStopBoost = (idToken: string | null) =>
  useBoostMutation(idToken, (boostId: string, t) => api.stopBoost(boostId, t));

export function useEventMessages(eventId: string | null) {
  return useQuery({
    queryKey: queryKeys.eventMessages(eventId ?? ""),
    queryFn: () => api.getEventMessages(eventId!),
    enabled: !!eventId,
    staleTime: 30 * 1000,
    select: (res) => res.data,
  });
}

export function useHostMessages(hostId: string | null) {
  return useQuery({
    queryKey: queryKeys.hostMessages(hostId ?? ""),
    queryFn: () => api.getHostMessages(hostId!),
    enabled: !!hostId,
    staleTime: 30 * 1000,
    select: (res) => res.data,
  });
}

export function useSupportTicket(ticketId: string | null) {
  return useQuery({
    queryKey: queryKeys.supportTicket(ticketId ?? ""),
    queryFn: () => api.getSupportTicket(ticketId!),
    enabled: !!ticketId,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

export function useUserTickets(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.userTickets(userId ?? ""),
    queryFn: () => api.getUserTickets(userId!),
    enabled: !!userId,
    staleTime: 60 * 1000,
    select: (res) => res.data,
  });
}

/* ═══ Mutations ════════════════════════════════════════════════ */

export function useSignUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.signUp,
    onSuccess: (res) => {
      qc.setQueryData(queryKeys.myProfile(res.data.id), res);
    },
  });
}

export function useInitiateAadhar() {
  return useMutation({ mutationFn: api.initiateAadhar });
}

export function useCompleteAadhar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.completeAadhar,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.myProfile(variables.user_id),
      });
    },
  });
}

export function useSendPhoneOTP() {
  return useMutation({
    mutationFn: (userId: string) => api.sendPhoneOTP(userId),
  });
}

export function useVerifyPhoneOTP() {
  return useMutation({
    mutationFn: ({ userId, otp }: { userId: string; otp: string }) =>
      api.verifyPhoneOTP(userId, otp),
  });
}

export function useSubmitHostApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.submitHostApplication,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.applicationStatus(variables.user_id),
      });
    },
  });
}

export function useSaveHostDraft() {
  return useMutation({ mutationFn: api.saveHostDraft });
}

export function useApproveHostApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ hostId, idToken }: { hostId: string; idToken: string }) =>
      api.approveHostApplication(hostId, idToken),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: queryKeys.pendingHostApplications,
      });
    },
  });
}

export function useRejectHostApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      hostId,
      idToken,
      reason,
    }: {
      hostId: string;
      idToken: string;
      reason?: string;
    }) => api.rejectHostApplication(hostId, idToken, reason),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: queryKeys.pendingHostApplications,
      });
    },
  });
}

export function useAddPlatformPayoutMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      body,
      idToken,
    }: {
      body: api.PlatformAddPayoutMethodPayload;
      idToken: string;
    }) => api.addPlatformPayoutMethod(body, idToken),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platformPayoutMethods });
    },
  }) as UseMutationResult<
    api.Envelope<api.PayoutMethodDTO>,
    unknown,
    { body: api.PlatformAddPayoutMethodPayload; idToken: string }
  >;
}

export function useSetPlatformPrimaryPayoutMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      methodId,
      idToken,
    }: {
      methodId: string;
      idToken: string;
    }) => api.setPlatformPrimaryPayoutMethod(methodId, idToken),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platformPayoutMethods });
    },
  }) as UseMutationResult<
    api.Envelope<{ message: string }>,
    unknown,
    { methodId: string; idToken: string }
  >;
}

export function useDeletePlatformPayoutMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      methodId,
      idToken,
    }: {
      methodId: string;
      idToken: string;
    }) => api.deletePlatformPayoutMethod(methodId, idToken),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platformPayoutMethods });
    },
  }) as UseMutationResult<
    api.Envelope<{ message: string }>,
    unknown,
    { methodId: string; idToken: string }
  >;
}

export function useWithdrawPlatformFees() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      body,
      idToken,
    }: {
      body: { amount_cents: number; idempotency_key?: string };
      idToken: string;
    }) => api.withdrawPlatformFees(body, idToken),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platformBalance });
    },
  }) as UseMutationResult<
    api.Envelope<api.PaymentDTO>,
    unknown,
    {
      body: { amount_cents: number; idempotency_key?: string };
      idToken: string;
    }
  >;
}

export function useCreateBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      body,
      idToken,
    }: {
      body: api.BlogCreatePayload;
      idToken: string;
    }) => api.createBlog(body, idToken),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs });
    },
  }) as UseMutationResult<
    api.Envelope<api.BlogDTO>,
    unknown,
    { body: api.BlogCreatePayload; idToken: string }
  >;
}

export function useUpdateBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      blogId,
      body,
      idToken,
    }: {
      blogId: string;
      body: api.BlogUpdatePayload;
      idToken: string;
    }) => api.updateBlog(blogId, body, idToken),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs });
      void qc.invalidateQueries({ queryKey: queryKeys.blog(variables.blogId) });
    },
  }) as UseMutationResult<
    api.Envelope<api.BlogDTO>,
    unknown,
    { blogId: string; body: api.BlogUpdatePayload; idToken: string }
  >;
}

export function useDeleteBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ blogId, idToken }: { blogId: string; idToken: string }) =>
      api.deleteBlog(blogId, idToken),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs });
      qc.removeQueries({ queryKey: queryKeys.blog(variables.blogId) });
    },
  }) as UseMutationResult<
    api.Envelope<{ message: string }>,
    unknown,
    { blogId: string; idToken: string }
  >;
}

export function usePublishBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ blogId, idToken }: { blogId: string; idToken: string }) =>
      api.publishBlog(blogId, idToken),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs });
      void qc.invalidateQueries({ queryKey: queryKeys.blog(variables.blogId) });
    },
  }) as UseMutationResult<
    api.Envelope<api.BlogDTO>,
    unknown,
    { blogId: string; idToken: string }
  >;
}

export function useUnpublishBlog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ blogId, idToken }: { blogId: string; idToken: string }) =>
      api.unpublishBlog(blogId, idToken),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs });
      void qc.invalidateQueries({ queryKey: queryKeys.blog(variables.blogId) });
    },
  }) as UseMutationResult<
    api.Envelope<api.BlogDTO>,
    unknown,
    { blogId: string; idToken: string }
  >;
}

export function useUpdateHostProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      hostId,
      body,
    }: {
      hostId: string;
      body: api.HostProfileUpdatePayload;
    }) => api.updateHostProfile(hostId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["myHost"] });
      void qc.invalidateQueries({ queryKey: ["hostDashboard"] });
    },
  });
}

export function useConnectSocialMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      platform,
      url,
    }: {
      userId: string;
      platform: "instagram" | "linkedin" | "website" | "youtube" | "twitter";
      url: string;
    }) => api.connectSocialMedia(userId, platform, url),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["myHost"] });
    },
  });
}

export function useDisconnectSocialMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      platform,
    }: {
      userId: string;
      platform: "instagram" | "linkedin" | "website" | "youtube" | "twitter";
    }) => api.disconnectSocialMedia(userId, platform),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["myHost"] });
    },
  });
}

export function useUploadFiles() {
  return useMutation({
    mutationFn: ({ files, folder }: api.UploadFilesPayload) =>
      api.uploadFiles(files, folder),
  });
}

export function useUploadBlogCover() {
  return useMutation({
    mutationFn: (file: File) => api.uploadBlogCover(file),
  });
}

/* ═══ Saved Experiences Mutations ═══════════════════════════════ */

export function useSaveExperience() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.saveExperience,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.savedExperiences(variables.user_id),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.isExperienceSaved(
          variables.event_id,
          variables.user_id,
        ),
      });
    },
  });
}

export function useUnsaveExperience() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, userId }: { eventId: string; userId: string }) =>
      api.unsaveExperience(eventId, userId),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: ["savedExperiences"] });
      void qc.invalidateQueries({
        queryKey: queryKeys.isExperienceSaved(
          variables.eventId,
          variables.userId,
        ),
      });
    },
  });
}

/* ═══ Event Mutations ══════════════════════════════════════════ */

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createEvent,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.eventsByHost(variables.host_id),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.calendarEvents(variables.host_id),
      });
    },
  });
}

export function useUpdateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      eventId,
      body,
    }: {
      eventId: string;
      body: api.EventUpdatePayload;
    }) => api.updateEvent(eventId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["eventsByHost"] });
      void qc.invalidateQueries({ queryKey: ["event"] });
    },
  });
}

export function usePublishEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, hostId }: { eventId: string; hostId: string }) =>
      api.publishEvent(eventId, hostId),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.eventsByHost(variables.hostId),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.calendarEvents(variables.hostId),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.event(variables.eventId),
      });
    },
  });
}

export function usePauseEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      eventId,
      hostId,
      pausedFrom,
      pausedDate,
    }: {
      eventId: string;
      hostId: string;
      pausedFrom?: string;
      pausedDate?: string;
    }) => api.pauseEvent(eventId, hostId, pausedFrom, pausedDate),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.eventsByHost(variables.hostId),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.calendarEvents(variables.hostId),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.event(variables.eventId),
      });
    },
  });
}

export function useResumeEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, hostId }: { eventId: string; hostId: string }) =>
      api.resumeEvent(eventId, hostId),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.eventsByHost(variables.hostId),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.calendarEvents(variables.hostId),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.event(variables.eventId),
      });
    },
  });
}

/* ═══ Booking Mutations ════════════════════════════════════════ */

export function useCreateBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createBooking,
    onSuccess: (data, variables) => {
      console.log("[useCreateBooking] Booking created:", data.data);
      console.log(
        "[useCreateBooking] Invalidating queries for bookingsByUser:",
        variables.user_id,
      );
      void qc.invalidateQueries({
        queryKey: queryKeys.bookingsByUser(variables.user_id),
      });
      // Invalidate event queries since booking count changed
      console.log(
        "[useCreateBooking] Invalidating event query:",
        data.data.event_id,
      );
      void qc.invalidateQueries({
        queryKey: queryKeys.event(data.data.event_id),
      });
      // Invalidate all eventsByHost queries to refresh booking counts
      console.log("[useCreateBooking] Invalidating all eventsByHost queries");
      void qc.invalidateQueries({
        predicate: (query) => query.queryKey[0] === "eventsByHost",
      });
      // Also refresh public events list
      console.log("[useCreateBooking] Invalidating listPublicEvents");
      void qc.invalidateQueries({
        queryKey: queryKeys.listPublicEvents,
      });
    },
  });
}

export function useConfirmBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bookingId: string) => {
      console.log("[useConfirmBooking] Confirming booking:", bookingId);
      return api.confirmBooking(bookingId).then((res) => {
        console.log("[useConfirmBooking] Response:", res.data);
        return res;
      });
    },
    onSuccess: () => {
      console.log("[useConfirmBooking] Confirmed! Invalidating queries");
      void qc.invalidateQueries({ queryKey: ["bookingsByUser"] });
      // Refresh event queries since booking status changed
      void qc.invalidateQueries({
        predicate: (query) => query.queryKey[0] === "eventsByHost",
      });
      void qc.invalidateQueries({
        predicate: (query) => query.queryKey[0] === "event",
      });
    },
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      bookingId,
      userId,
      refundDestination,
    }: {
      bookingId: string;
      userId: string;
      refundDestination?: "wallet" | "source";
    }) => api.cancelBooking(bookingId, userId, refundDestination ?? "wallet"),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["bookingsByUser"] });
      // Refresh event queries since booking status changed
      void qc.invalidateQueries({
        predicate: (query) => query.queryKey[0] === "eventsByHost",
      });
      void qc.invalidateQueries({
        predicate: (query) => query.queryKey[0] === "event",
      });
    },
  });
}

/* ═══ Payout Mutations ═════════════════════════════════════════ */

export function useAddPayoutMethod(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: api.AddPayoutMethodPayload) =>
      api.addPayoutMethod(body, idToken!),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.payoutMethods(variables.host_id),
      });
    },
  });
}

export function useSetPrimaryPayoutMethod(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ methodId, hostId }: { methodId: string; hostId: string }) =>
      api.setPrimaryPayoutMethod(methodId, hostId, idToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["payoutMethods"] });
    },
  });
}

export function useDeletePayoutMethod(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ methodId, hostId }: { methodId: string; hostId: string }) =>
      api.deletePayoutMethod(methodId, hostId, idToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["payoutMethods"] });
    },
  });
}

export function useWithdraw(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof api.withdraw>[0]) =>
      api.withdraw(body, idToken!),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.earnings(variables.host_id),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.payoutHistory(variables.host_id),
      });
    },
  });
}

/* ═══ Review Mutations ═════════════════════════════════════════ */

export function useCreateReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createReview,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.reviewsByEvent(variables.event_id),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.eventRating(variables.event_id),
      });
    },
  });
}

export function useAddReplyToReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      reviewId,
      reply,
      eventId: _eventId,
    }: {
      reviewId: string;
      reply: string;
      eventId: string;
    }) => api.addReplyToReview(reviewId, { reply }),
    onSuccess: (_data, variables) => {
      // Invalidate the specific event's reviews query with the eventId
      void qc.invalidateQueries({
        queryKey: queryKeys.reviewsByEvent(variables.eventId),
      });
    },
  });
}

/* ═══ Inbox Mutations ══════════════════════════════════════════ */

export function useSendMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.sendMessage,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.eventMessages(variables.event_id),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.hostMessages(variables.sender_id ?? ""),
      });
    },
  });
}

export function useBroadcastMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.broadcastMessage,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.eventMessages(variables.event_id),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.hostMessages(variables.host_id),
      });
    },
  });
}

export function useMarkMessageRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => api.markMessageRead(messageId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["eventMessages"] });
      void qc.invalidateQueries({ queryKey: ["hostMessages"] });
    },
  });
}

/* ═══ Support Mutations ════════════════════════════════════════ */

export function useCreateSupportTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createSupportTicket,
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.userTickets(variables.user_id),
      });
    },
  });
}

export function useAddSupportMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      ticketId,
      message,
    }: {
      ticketId: string;
      message: string;
    }) => api.addSupportMessage(ticketId, message),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["supportTicket"] });
    },
  });
}

export function useResolveSupportTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ticketId: string) => api.resolveSupportTicket(ticketId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["supportTicket"] });
      void qc.invalidateQueries({ queryKey: ["userTickets"] });
    },
  });
}

/* ═══ User Profile Mutation ════════════════════════════════════ */

export function useUpdateUserProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      body,
    }: {
      userId: string;
      body: api.UserProfileUpdatePayload;
    }) => api.updateUserProfile(userId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["myProfile"] });
    },
  });
}

/* ═══ Attendee profile (reusable per-user attendee details) ═════ */

export function useAttendeeProfile(userId: string | null) {
  return useQuery({
    queryKey: ["attendeeProfile", userId ?? ""],
    queryFn: () => api.getAttendeeProfile(userId!),
    enabled: !!userId,
    staleTime: 10 * 60 * 1000,
    select: (res) => res.data,
  });
}

export function useUpdateAttendeeProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: api.AttendeeProfileUpdatePayload) =>
      api.updateAttendeeProfile(body),
    onSuccess: (_res, body) => {
      void qc.invalidateQueries({
        queryKey: ["attendeeProfile", body.user_id],
      });
    },
  });
}

/* ═══ Wallet Queries & Mutations ═══════════════════════════════ */

export const walletKeys = {
  balance: (userId: string) => ["walletBalance", userId] as const,
};

export function useWalletBalance(userId: string | null) {
  return useQuery({
    queryKey: walletKeys.balance(userId ?? ""),
    queryFn: () => api.getWalletBalance(userId!),
    enabled: !!userId,
    staleTime: 30 * 1000,
    select: (res) => res.data,
  });
}

export function useWalletTransactions(
  userId: string | null,
  limit = 50,
  offset = 0,
) {
  return useQuery({
    queryKey: ["walletTransactions", userId ?? "", limit, offset] as const,
    queryFn: () => api.getWalletTransactions(userId!, limit, offset),
    enabled: !!userId,
    staleTime: 15 * 1000,
    select: (res) => res.data,
  });
}

export function useCreateTopupOrder() {
  return useMutation({
    mutationFn: (payload: api.CreateTopupPayload) =>
      api.createTopupOrder(payload),
  });
}

export function useVerifyTopupPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: api.TopupVerifyPayload) =>
      api.verifyTopupPayment(payload),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({
        queryKey: walletKeys.balance(variables.user_id),
      });
    },
  });
}

/* ------------------------------------------------------------------ */
/*  Join requests (RSVP for private events)                            */
/* ------------------------------------------------------------------ */

// All of these need a Firebase ID token; components fetch one with
// `user.getIdToken()` and hold it in state (see host-dashboard/page.tsx).
// Queries stay disabled until the token arrives.

/** The signed-in guest's own request for one event — null if never asked. */
export function useMyJoinRequest(
  eventId: string | null,
  idToken: string | null,
  occurrenceDate?: string,
) {
  return useQuery({
    queryKey: queryKeys.myJoinRequest(eventId ?? "", occurrenceDate ?? ""),
    queryFn: () => api.getMyJoinRequest(eventId!, idToken!, occurrenceDate),
    enabled: !!eventId && !!idToken,
    select: (res) => res.data,
  });
}

export function useSubmitJoinRequest(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      eventId: string;
      message?: string;
      answers?: api.JoinRequestAnswers;
      occurrenceDate?: string;
    }) =>
      api.submitJoinRequest(vars.eventId, idToken!, {
        message: vars.message,
        answers: vars.answers,
        occurrence_date: vars.occurrenceDate,
      }),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.myJoinRequest(
          vars.eventId,
          vars.occurrenceDate ?? "",
        ),
      });
    },
  });
}

export function useWithdrawJoinRequest(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      requestId: string;
      eventId: string;
      occurrenceDate?: string;
    }) => api.withdrawJoinRequest(vars.requestId, idToken!),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({
        queryKey: queryKeys.myJoinRequest(
          vars.eventId,
          vars.occurrenceDate ?? "",
        ),
      });
    },
  });
}

/** The host's review queue across every event they own. */
export function useHostJoinRequests(
  idToken: string | null,
  status?: api.JoinRequestStatus,
) {
  return useQuery({
    queryKey: queryKeys.hostJoinRequests(status),
    queryFn: () => api.listHostJoinRequests(idToken!, { status }),
    enabled: !!idToken,
    select: (res) => res.data,
  });
}

/** Badge count for the dashboard nav. */
export function useHostPendingJoinRequestCount(idToken: string | null) {
  return useQuery({
    queryKey: queryKeys.hostPendingJoinRequests,
    queryFn: () => api.getHostPendingJoinRequestCount(idToken!),
    enabled: !!idToken,
    select: (res) => res.data.pending,
  });
}

/**
 * Approve or decline. Both queues and the badge are invalidated together —
 * a decision changes the pending list, the decided list and the count at once.
 */
export function useReviewJoinRequest(idToken: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      requestId: string;
      approve: boolean;
      note?: string;
    }) =>
      vars.approve
        ? api.approveJoinRequest(vars.requestId, idToken!, vars.note)
        : api.rejectJoinRequest(vars.requestId, idToken!, vars.note),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["hostJoinRequests"] });
      void qc.invalidateQueries({
        queryKey: queryKeys.hostPendingJoinRequests,
      });
    },
  });
}

/** A booking's or pass's platform fee receipt and refund note (empty when none). */
export function useFeeDocuments(
  sourceType: "booking" | "pass",
  sourceId: string | null | undefined,
) {
  return useQuery({
    queryKey: ["fee-documents", sourceType, sourceId ?? ""] as const,
    queryFn: () => api.getFeeDocuments(sourceType, sourceId!),
    enabled: !!sourceId,
    staleTime: 60 * 1000,
    select: (res) => res.data ?? [],
  });
}

/** Every platform fee receipt and refund note of the signed-in guest. */
export function useMyFeeDocuments(enabled = true) {
  return useQuery({
    queryKey: ["fee-documents", "mine"] as const,
    queryFn: () => api.getMyFeeDocuments(),
    enabled,
    staleTime: 60 * 1000,
    select: (res) => res.data ?? [],
  });
}

/** The signed-in host's Boost commission invoices and credit notes. */
export function useHostCommissionDocuments(enabled = true) {
  return useQuery({
    queryKey: ["fee-documents", "host-commission"] as const,
    queryFn: () => api.getHostCommissionDocuments(),
    enabled,
    staleTime: 60 * 1000,
    select: (res) => res.data ?? [],
  });
}
