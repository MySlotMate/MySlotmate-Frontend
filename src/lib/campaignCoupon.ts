/**
 * Campaign coupon from an ad / social link (?coupon=HORNBILL10). Remembered for
 * the browser session so it survives the event page → tickets → login → book
 * hops; the payment step applies it automatically (CRO report C4).
 */
const KEY = "msm_campaign_coupon";

/** Call on landing: stores ?coupon= from the current URL, if any. */
export function rememberCampaignCoupon() {
  try {
    const code = new URLSearchParams(window.location.search).get("coupon");
    if (code?.trim()) sessionStorage.setItem(KEY, code.trim().toUpperCase());
  } catch {
    // storage blocked: the guest can still type the code
  }
}

export function campaignCoupon(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
