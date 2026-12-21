import type { MetadataRoute } from "next";
import { env } from "~/env";

const SITE_URL = "https://www.myslotmate.com";
// eslint-disable-next-line no-restricted-syntax -- reviewed: public endpoint or sends the auth header itself
const API_BASE = env.NEXT_PUBLIC_API_URL;

type Envelope<T> = { success: boolean; data: T };

async function fetchList<T>(path: string): Promise<T[]> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as Envelope<T[]>;
    return Array.isArray(json.data) ? json.data : [];
  } catch {
    return [];
  }
}

export const SITEMAPS = ["static", "experiences", "hosts", "blogs"] as const;
export const SITE = SITE_URL;

/** The URLs of one child sitemap; /sitemap.xml indexes them by name. */
export async function sitemapEntries(
  name: (typeof SITEMAPS)[number],
): Promise<MetadataRoute.Sitemap> {
  if (name === "static") {
    return [
      {
        url: `${SITE_URL}/`,
        changeFrequency: "daily",
        priority: 1.0,
      },
      {
        url: `${SITE_URL}/explore`,
        changeFrequency: "daily",
        priority: 0.9,
      },
      {
        url: `${SITE_URL}/blogs`,
        changeFrequency: "weekly",
        priority: 0.7,
      },
      {
        url: `${SITE_URL}/about`,
        changeFrequency: "monthly",
        priority: 0.7,
      },
      {
        url: `${SITE_URL}/host-with-us`,
        changeFrequency: "monthly",
        priority: 0.8,
      },
      {
        url: `${SITE_URL}/become-host`,
        changeFrequency: "monthly",
        priority: 0.6,
      },
      {
        url: `${SITE_URL}/support`,
        changeFrequency: "monthly",
        priority: 0.3,
      },
      {
        url: `${SITE_URL}/support/policies`,
        changeFrequency: "yearly",
        priority: 0.2,
      },
      {
        url: `${SITE_URL}/support/terms-conditions`,
        changeFrequency: "yearly",
        priority: 0.2,
      },
      // Google Play checks both of these are reachable before a release is
      // allowed, so they belong in the sitemap like any other public page.
      {
        url: `${SITE_URL}/privacy`,
        changeFrequency: "yearly",
        priority: 0.3,
      },
    ];
  }
  if (name === "experiences") {
    const events = await fetchList<{ slug: string; updated_at?: string }>(
      "/events/",
    );
    return events.map((e) => ({
      url: `${SITE_URL}/experience/${e.slug}`,
      lastModified: e.updated_at ? new Date(e.updated_at) : undefined,
      changeFrequency: "weekly",
      priority: 0.8,
    }));
  }
  if (name === "hosts") {
    const hosts = await fetchList<{ slug: string }>("/hosts");
    return hosts.map((h) => ({
      url: `${SITE_URL}/host/${h.slug}`,
      changeFrequency: "weekly",
      priority: 0.7,
    }));
  }
  const blogs = await fetchList<{
    slug: string;
    published_at: string | null;
    updated_at?: string;
  }>("/blogs?limit=1000");
  return blogs
    .filter((b) => b.published_at)
    .map((b) => ({
      url: `${SITE_URL}/blogs/${b.slug}`,
      lastModified: b.updated_at ? new Date(b.updated_at) : undefined,
      changeFrequency: "monthly",
      priority: 0.6,
    }));
}
