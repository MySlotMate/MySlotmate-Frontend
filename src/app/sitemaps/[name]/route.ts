import { resolveRouteData } from "next/dist/build/webpack/loaders/metadata/resolve-route-data";
import { SITEMAPS, sitemapEntries } from "~/lib/sitemaps";

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return SITEMAPS.map((n) => ({ name: `${n}.xml` }));
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const name = (await params).name.replace(/\.xml$/, "");
  const entries = await sitemapEntries(name as (typeof SITEMAPS)[number]);
  // Next's own sitemap serialiser, so escaping and dates match what it emitted.
  return new Response(resolveRouteData(entries, "sitemap"), {
    headers: { "Content-Type": "application/xml" },
  });
}
