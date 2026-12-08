"use client";

/**
 * Where to send someone once they finish logging in, when the login takes
 * them away from the page they were on (a first Google sign-in goes to
 * /signup). Checkout stores its own step here, with the ticket type, quantity
 * and session in the URL, so the guest lands back on it with nothing lost.
 */
const KEY = "msm_return_to";

/** Only same-site paths, so a stored value can never send someone off-site. */
const safe = (path: string | null) =>
  path?.startsWith("/") && !path.startsWith("//") ? path : null;

export function setReturnTo(path: string) {
  if (typeof window === "undefined" || !safe(path)) return;
  sessionStorage.setItem(KEY, path);
}

/** Reads and clears the stored path. */
export function takeReturnTo(): string | null {
  if (typeof window === "undefined") return null;
  const path = safe(sessionStorage.getItem(KEY));
  sessionStorage.removeItem(KEY);
  return path;
}

export const currentPath = () =>
  typeof window === "undefined"
    ? "/"
    : window.location.pathname + window.location.search;
