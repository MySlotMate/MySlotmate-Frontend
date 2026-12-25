/**
 * Master switch for Marketing Boost. Off since December 2026: running ads for
 * a host's event took more time than it earned.
 *
 * While false, Boost is gone from the whole website whatever the
 * NEXT_PUBLIC_ENABLE_BOOST* variables say: menu, event pages, notifications and
 * host guide. Hosts can still download past Boost invoices.
 */
export const BOOST_AVAILABLE = false as boolean;
