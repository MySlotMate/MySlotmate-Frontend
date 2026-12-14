import { useQuery } from "@tanstack/react-query";
import { getPromotersAccess } from "~/lib/api";

/** Whether the admin has opened Promoters to the signed-in host. */
export function usePromotersAccess(enabled = true) {
  return useQuery({
    queryKey: ["promoters-access"],
    queryFn: () => getPromotersAccess().then((r) => r.data.enabled),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}
