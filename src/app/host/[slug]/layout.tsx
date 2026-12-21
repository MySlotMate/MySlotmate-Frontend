import { type Metadata } from "next";
import { env } from "~/env";
import type { PublicHostProfileDTO } from "~/lib/api";
import { fetchPublic } from "~/lib/server-api";

function clamp(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    // eslint-disable-next-line no-restricted-syntax -- reviewed: public endpoint or sends the auth header itself
    const res = await fetch(`${env.NEXT_PUBLIC_API_URL}/hosts/${slug}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return {};
    const json = (await res.json()) as {
      data: {
        first_name?: string;
        last_name?: string;
        city?: string | null;
        tagline?: string | null;
        bio?: string | null;
        avatar_url?: string | null;
      };
    };
    const host = json.data;
    const name = [host?.first_name, host?.last_name].filter(Boolean).join(" ");
    if (!name) return {};

    const title = host.city
      ? `${name} — Host in ${host.city}`
      : `${name} — Host`;
    const description = clamp(
      host.tagline ??
        host.bio ??
        `Book experiences with ${name} on Myslotmate.`,
    );

    return {
      title,
      description,
      alternates: { canonical: `/host/${slug}` },
      twitter: {
        card: "summary_large_image",
        title: title,
        description,
        images: host.avatar_url ? [host.avatar_url] : ["/og-image.jpg"],
      },
      openGraph: {
        title: `${title} | Myslotmate`,
        description,
        url: `/host/${slug}`,
        images: host.avatar_url ? [{ url: host.avatar_url }] : undefined,
      },
    };
  } catch {
    return {};
  }
}

export default async function HostDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const host = await fetchPublic<PublicHostProfileDTO>(`/hosts/${slug}`);
  const name = [host?.first_name, host?.last_name].filter(Boolean).join(" ");
  const url = `https://www.myslotmate.com/host/${slug}`;

  return (
    <>
      {host && name && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            // Host-written text: escape "<" so it cannot close the script tag.
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "ProfilePage",
              url,
              mainEntity: {
                "@type": "Person",
                name,
                url,
                description: host.tagline ?? host.bio ?? undefined,
                image: host.avatar_url?.trim() ? host.avatar_url : undefined,
                address: host.city ?? undefined,
              },
            }).replace(/</g, "\\u003c"),
          }}
        />
      )}
      {children}
    </>
  );
}
