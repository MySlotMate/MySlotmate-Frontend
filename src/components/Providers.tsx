"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { captureRef } from "~/lib/promoter";
import { captureUtm } from "~/lib/utm";

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            gcTime: 5 * 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  // Keep ad (UTM) tags from the landing URL for the booking they lead to.
  // Read during the first render, before any page effect can rewrite the URL
  // (e.g. /explore's filter sync). On the server captureUtm is a no-op.
  useState(captureUtm);
  // Same for a promoter link's ?ref= code.
  useState(captureRef);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
