import type { DropOrigin, DropReason, Movie } from './types';
import { EXPIRY_WARNING_DAYS } from './constants';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Days until an entry is moved to Dropped, or null outside the warning window.
 * `expires_at` is baked in at build time (scripts/watchlist-expiry.js); the countdown is worked
 * out here so it stays right between deploys. 0 means it goes on the next run of the daily
 * workflow.
 */
export function daysToExpiry(movie: Movie, now: Date): number | null {
  if (!movie.expires_at) return null;
  const left = Math.max(0, Math.ceil((new Date(movie.expires_at).getTime() - now.getTime()) / DAY_MS));
  return left <= EXPIRY_WARNING_DAYS[movie.watching ? 'watching' : 'watchlist'] ? left : null;
}

export const expiryLabel = (days: number): string =>
  days === 0 ? 'Expires today' : `${days} ${days === 1 ? 'day' : 'days'} left`;

/** Keep in step with DROP_REASONS in scripts/watchlist-expiry.js. */
export const DROP_REASON_LABEL: Record<DropReason, { badge: string; detail: string }> = {
  expired: { badge: 'Expired unwatched', detail: 'Expired' },
  quit: { badge: 'Quit', detail: 'Quit partway' },
  cut: { badge: 'Cut', detail: 'Cut' },
  unavailable: { badge: 'Unavailable', detail: 'Left streaming' },
};

export const DROP_ORIGIN_LABEL: Record<DropOrigin, string> = {
  watchlist: 'Watchlist',
  watching: 'In Progress',
  seen: 'Seen',
  watched: 'Watched',
};

/** What a dropped card says, or null when there is nothing on record worth marking. */
export function dropBadge(movie: Movie): string | null {
  if (!movie.dropped) return null;
  const started = movie.dropped_from === 'watching';
  if (started && (movie.drop_reason === 'expired' || !movie.drop_reason)) {
    return movie.drop_reason ? 'Expired unfinished' : 'Unfinished';
  }
  return movie.drop_reason ? DROP_REASON_LABEL[movie.drop_reason].badge : null;
}
