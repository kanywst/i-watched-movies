// When a watchlist or In Progress entry goes stale. The one definition of the rule: parse-movie.js bakes
// the result into movies.json as `expires_at` for the app, and expire-watchlist.js acts on it.
//
// 60 days, from the diary's own record rather than taste: measured 2026-12-26, all 38 films
// watched after being listed were watched within 40 days, 35 of them within 20. The app warns
// for the last EXPIRY_WARNING_DAYS (src/constants.ts), which puts the warning at day 40.
// To re-measure, compare `added` with `watch_date` over the watched entries.
export const WATCHLIST_EXPIRY_DAYS = 60;

// Half that once started. Measured 2026-12-31 over the git history: the five entries finished
// from In Progress took 9 days at most, while the seven dropped from it had sat 7 to 60. The
// clock is `progress_at`, which restarts whenever a season is logged, so a long series being
// watched does not run out.
export const IN_PROGRESS_EXPIRY_DAYS = 30;

export const DROP_REASONS = ['expired', 'quit', 'cut', 'unavailable'];

const DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeDropReason(value) {
  const s = String(value ?? '').trim().toLowerCase();
  return DROP_REASONS.includes(s) ? s : '';
}

// The scripts' copy of the precedence in src/partition.ts, which they cannot import. A new
// state has to be added to both.
export function entryState(m) {
  if (m.dropped) return 'dropped';
  if (m.watching) return 'watching';
  if (m.seen) return 'seen';
  return m.published ? 'watched' : 'watchlist';
}

export const isWatchlist = (m) => entryState(m) === 'watchlist';
export const isWatching = (m) => entryState(m) === 'watching';

// The list an entry was on when it was dropped.
const DROP_ORIGINS = ['watchlist', 'watching', 'seen', 'watched'];

export function normalizeDropOrigin(value) {
  const s = String(value ?? '').trim().toLowerCase();
  return DROP_ORIGINS.includes(s) ? s : '';
}

const time = (value) => (value ? new Date(value).getTime() : NaN);

/** What the clock counts from and for how long, or null for an entry that never expires. */
function clockOf(m) {
  // An entry with a score, its own or a season's, was watched and rated: a rated series picked
  // up again for a new season, or one queued for later. Giving up on it is logged by hand
  // (List = Watched), not by dropping it. A blank point reads as 0 from parseMovie.
  const scored =
    m.point > 0 || (m.seasons || []).some((s) => s.point !== null && s.point !== undefined);
  if (scored) return null;
  if (isWatchlist(m)) return { from: m.listed_at || m.added, days: WATCHLIST_EXPIRY_DAYS };
  if (isWatching(m)) return { from: m.progress_at, days: IN_PROGRESS_EXPIRY_DAYS };
  return null;
}

/**
 * The instant an entry moves to Dropped by itself, as an ISO string, or null for one that
 * never does: anything off those two lists, and an entry with no date to count from.
 * `requested` is no exemption, since those are often added on a passing recommendation. On the
 * watchlist the clock starts when the entry was listed (`listed_at` if it came back, else
 * `added`); in progress, at `progress_at`. A film that was not out yet starts on release.
 * `snooze_until` can only push the date later.
 */
export function entryExpiry(m) {
  const clock = clockOf(m);
  const from = time(clock?.from);
  if (Number.isNaN(from)) return null;
  const released = time(m.release_date);
  const start = Number.isNaN(released) ? from : Math.max(from, released);
  const due = start + clock.days * DAY_MS;
  const snoozed = time(m.snooze_until);
  return new Date(Number.isNaN(snoozed) ? due : Math.max(due, snoozed)).toISOString();
}
