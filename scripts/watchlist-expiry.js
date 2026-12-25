// When a watchlist entry goes stale. The one definition of the rule: parse-movie.js bakes
// the result into movies.json as `expires_at` for the app, and expire-watchlist.js acts on it.
//
// 60 days, from the diary's own record rather than taste: measured 2026-12-26, all 38 films
// watched after being listed were watched within 40 days, 35 of them within 20. The app warns
// for the last EXPIRY_WARNING_DAYS (src/constants.ts), which puts the warning at day 40.
// To re-measure, compare `added` with `watch_date` over the watched entries.
export const WATCHLIST_EXPIRY_DAYS = 60;

export const DROP_REASONS = ['expired', 'quit', 'cut', 'unavailable'];

const DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeDropReason(value) {
  const s = String(value ?? '').trim().toLowerCase();
  return DROP_REASONS.includes(s) ? s : '';
}

// The scripts' copy of isWatchlist in src/partition.ts, which they cannot import. A new state
// has to be added to both.
export const isWatchlist = (m) => !m.published && !m.seen && !m.watching && !m.dropped;

const time = (value) => (value ? new Date(value).getTime() : NaN);

/**
 * The instant an entry leaves the watchlist by itself, as an ISO string, or null for one that
 * never does: anything off the watchlist, and an entry with no date to count from. `requested`
 * is no exemption, since those are often added on a passing recommendation. The clock starts when the entry was listed (`listed_at` if it came back to the
 * watchlist, else `added`), or on release for a film that was not out yet. `snooze_until` can
 * only push the date later.
 */
export function watchlistExpiry(m) {
  if (!isWatchlist(m)) return null;
  const listed = time(m.listed_at || m.added);
  if (Number.isNaN(listed)) return null;
  const released = time(m.release_date);
  const start = Number.isNaN(released) ? listed : Math.max(listed, released);
  const due = start + WATCHLIST_EXPIRY_DAYS * DAY_MS;
  const snoozed = time(m.snooze_until);
  return new Date(Number.isNaN(snoozed) ? due : Math.max(due, snoozed)).toISOString();
}
