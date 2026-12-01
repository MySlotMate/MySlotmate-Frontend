/**
 * Responsive, optimised image URLs through Next's image optimiser
 * (/_next/image), for plain <img> tags that keep their own layout.
 *
 * Event covers on S3 are ~300 KB JPEGs from eu-north-1; the optimiser serves
 * them resized to the slot and re-encoded (WebP/AVIF), cached at Vercel's edge
 * (CRO report S1). Hosts must match next.config's images.domains exactly, or
 * the optimiser rejects the request; anything else stays the raw URL.
 */

const OPTIMISABLE_HOSTS = new Set([
  "myslotmate.s3.us-east-2.amazonaws.com",
  "myslotmates3.s3.eu-north-1.amazonaws.com",
]);

// Next's default imageSizes + deviceSizes; other widths are rejected.
const WIDTHS = [256, 384, 640, 828, 1080] as const;
type Width = (typeof WIDTHS)[number] | 64 | 128;

/** Card-sized by default: half the screen on phones, ~320px wide above. */
export const CARD_SIZES = "(max-width: 640px) 50vw, 320px";

export function canOptimise(src: string): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  try {
    return OPTIMISABLE_HOSTS.has(new URL(src).host);
  } catch {
    return false;
  }
}

const at = (src: string, w: Width) =>
  `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;

/** `src` + `srcSet` + `sizes` for an <img>, or just the raw src. */
export function responsiveImage(
  src: string,
  sizes: string = CARD_SIZES,
): { src: string; srcSet?: string; sizes?: string } {
  if (!canOptimise(src)) return { src };
  return {
    src: at(src, 828),
    srcSet: WIDTHS.map((w) => `${at(src, w)} ${w}w`).join(", "),
    sizes,
  };
}

/**
 * onError for an <img> using responsiveImage: if the optimised copy fails,
 * load the original instead (once), so an optimiser outage never blanks it.
 */
export const fallbackToRaw =
  (raw: string) => (e: { currentTarget: HTMLImageElement }) => {
    const img = e.currentTarget;
    if (img.dataset.raw) return;
    img.dataset.raw = "1";
    img.removeAttribute("srcset");
    img.src = raw;
  };

/** One tiny copy, for blurred backdrops where detail is never seen. */
export const tinyImage = (src: string) =>
  canOptimise(src) ? at(src, 64) : src;
