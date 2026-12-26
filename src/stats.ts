import type { Movie } from './types';
import { daysToExpiry } from './expiry';

export interface MovieStats {
  total: number;
  averagePoint: number;
  thisYearCount: number;
  currentYear: number;
}

export function computeStats(movies: Movie[], now: Date = new Date()): MovieStats {
  const total = movies.length;
  const currentYear = now.getFullYear();
  const yearPrefix = String(currentYear);

  const { sum, thisYearCount } = movies.reduce(
    (acc, m) => {
      acc.sum += m.point;
      if (m.watch_date?.startsWith(yearPrefix)) acc.thisYearCount += 1;
      return acc;
    },
    { sum: 0, thisYearCount: 0 },
  );

  return {
    total,
    averagePoint: total > 0 ? sum / total : 0,
    thisYearCount,
    currentYear,
  };
}

export interface WatchlistStats {
  upcoming: number;
  /** Entries inside the countdown window, i.e. the cards that say "N days left". */
  expiring: number;
}

export function computeWatchlistStats(movies: Movie[], now: Date = new Date()): WatchlistStats {
  const nowMs = now.getTime();
  let upcoming = 0;
  let expiring = 0;
  for (const m of movies) {
    if (m.release_date && new Date(m.release_date).getTime() > nowMs) upcoming += 1;
    if (daysToExpiry(m, now) !== null) expiring += 1;
  }
  return { upcoming, expiring };
}
