import type { DropReason, Movie } from './types';
import { EXPIRY_WARNING_DAYS } from './constants';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Days until a watchlist entry is moved to Dropped, or null outside the warning window.
 * `expires_at` is baked in at build time (scripts/watchlist-expiry.js) and already null for
 * requested entries; the countdown is worked out here so it stays right between deploys. 0
 * means it goes on the next run of the daily workflow.
 */
export function daysToExpiry(movie: Movie, now: Date): number | null {
  if (!movie.expires_at) return null;
  const left = Math.max(0, Math.ceil((new Date(movie.expires_at).getTime() - now.getTime()) / DAY_MS));
  return left <= EXPIRY_WARNING_DAYS ? left : null;
}

export const expiryLabel = (days: number): string =>
  days === 0 ? 'Expires today' : `${days} ${days === 1 ? 'day' : 'days'} left`;

/** Keep in step with DROP_REASONS in scripts/watchlist-expiry.js. */
export const DROP_REASON_LABEL: Record<DropReason, { badge: string; detail: string }> = {
  expired: { badge: 'Expired', detail: 'Expired, never watched' },
  quit: { badge: 'Quit', detail: 'Quit partway' },
  cut: { badge: 'Cut', detail: 'Cut from the watchlist' },
  unavailable: { badge: 'Unavailable', detail: 'Left streaming' },
};
