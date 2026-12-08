import { env } from "~/env";

/**
 * The pre-login landing page (WebsiteHome). Switched off so signed-out
 * visitors land straight on the product homepage and can browse without an
 * account; the page's code stays in the repo. Set
 * NEXT_PUBLIC_ENABLE_LANDING_PAGE="true" to show it on "/" again.
 */
export const LANDING_PAGE_ENABLED =
  env.NEXT_PUBLIC_ENABLE_LANDING_PAGE === "true";
