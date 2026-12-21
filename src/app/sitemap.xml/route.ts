import { SITE, SITEMAPS } from "~/lib/sitemaps";

export const dynamic = "force-static";

/** Sitemap index, so Search Console reports indexing per page type. */
export function GET() {
  const items = SITEMAPS.map(
    (n) => `<sitemap><loc>${SITE}/sitemaps/${n}.xml</loc></sitemap>`,
  ).join("");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</sitemapindex>`,
    { headers: { "Content-Type": "application/xml" } },
  );
}
