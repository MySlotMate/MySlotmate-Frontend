import type { MetadataRoute } from "next";

const SITE_URL = "https://www.myslotmate.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        // Named AI bots share the "*" rules: a bot with its own group ignores "*".
        userAgent: [
          "*",
          "OAI-SearchBot",
          "GPTBot",
          "ChatGPT-User",
          "PerplexityBot",
          "ClaudeBot",
          "Google-Extended",
        ],
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/host-dashboard",
          "/host-dashboard/",
          "/saved-experiences",
          "/activities",
          "/experience/*/book",
          "/experience/*/confirmation",
          "/bookings/",
          "/api/",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
