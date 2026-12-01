import type { useRouter } from "next/navigation";

type Router = ReturnType<typeof useRouter>;

/**
 * Whether the browser's Back stays on this site. The Navigation API knows
 * (it lists same-site entries only); without it, any history counts.
 */
export function canGoBackInApp(): boolean {
  const nav = (window as unknown as { navigation?: { canGoBack?: unknown } })
    .navigation;
  if (typeof nav?.canGoBack === "boolean") return nav.canGoBack;
  return window.history.length > 1;
}

/**
 * Every in-page Back button: return to the previous page on the site, or, with
 * none (a shared link, a new tab), replace this page with its parent.
 *
 * Never push the parent: that adds a new entry after this page, so the
 * parent's own Back returns here and the two pages loop.
 */
export function goBack(router: Router, fallbackHref: string) {
  if (canGoBackInApp()) router.back();
  else router.replace(fallbackHref);
}
