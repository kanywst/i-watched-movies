import moviesData from './data/movies.json';
import seriesData from './data/series.json';
import type { Movie, View } from './types';
import { countGenres, partitionMovies } from './partition';
import { buildRatedPoints } from './scoreBand';
import { podiumSteps, rankById } from './podium';
import { RANK_LIMIT } from './constants';
import { computeTasteProfile, recommendWatchlist } from './taste';
import { recommendationOrder } from './recommendOrder';
import { buildSeriesIndex } from './series';

/**
 * The diary is a static JSON module baked at build time, so every partition of it is a
 * constant. Deriving them here rather than in App means the filters run once per page load
 * instead of once per component instance, and it removes a row of `useMemo(..., [allMovies])`
 * guards that were protecting against a dependency that could never change.
 *
 * This module is data only; the rules live in src/partition.ts, which is what the tests
 * cover (movies.json is a gitignored build artifact and CI tests before it is generated).
 */
export const ALL_MOVIES = moviesData as Movie[];

/** The film series an entry belongs to, by entry id. See src/series.ts. */
export const SERIES_BY_ID = buildSeriesIndex(seriesData, ALL_MOVIES);

const PARTITIONS = partitionMovies(ALL_MOVIES);

export const WATCHED_MOVIES = PARTITIONS.watched;
export const WATCHING_MOVIES = PARTITIONS.watching;
export const WATCHLIST_MOVIES = PARTITIONS.watchlist;
export const SEEN_MOVIES = PARTITIONS.seen;
export const DROPPED_MOVIES = PARTITIONS.dropped;
export const HISTORY_MOVIES = PARTITIONS.history;

const EXPIRED = DROPPED_MOVIES.filter(m => m.drop_reason === 'expired');
export const EXPIRED_UNFINISHED_COUNT = EXPIRED.filter(m => m.dropped_from === 'watching').length;
export const EXPIRED_UNWATCHED_COUNT = EXPIRED.length - EXPIRED_UNFINISHED_COUNT;
// The Stats header's "Genres" figure. Equal to `computeTasteProfile(WATCHED_MOVIES).genres
// .length` (buildAffinities emits one entry per distinct tag), computed here so App can
// build that header without importing taste.ts, which lives behind the lazy TastePanel.
export const WATCHED_GENRE_COUNT = countGenres(WATCHED_MOVIES);

/**
 * Every rated score, ascending, which is the population a card's or the modal's score is
 * placed against. Not named for the 0-10 scale it is drawn from: this is the distribution,
 * which is the thing a band is cut out of.
 *
 * Built from the whole watched list rather than the current view, on the same rule as the
 * rank and NEW badges: filtering the grid must not move a film's standing. Imported directly
 * by the card and the modal instead of threaded down as a prop, since it is a module
 * constant either way and the modal takes only the movie.
 */
export const RATED_POINTS = buildRatedPoints(WATCHED_MOVIES);

/**
 * Tab badge counts. Top, History and Stats show none (`showCount` in src/views.ts): each is the
 * watched films again, so a figure there would only repeat Watched's.
 */
export const TAB_COUNTS: Record<View, number> = {
  top: 0,
  watched: WATCHED_MOVIES.length,
  watching: WATCHING_MOVIES.length,
  watchlist: WATCHLIST_MOVIES.length,
  seen: SEEN_MOVIES.length,
  dropped: DROPPED_MOVIES.length,
  history: 0,
  stats: 0,
};

/**
 * The Watched view's podium and the rank marker on each grid card, both off the whole
 * watched list for the reason RATED_POINTS gives: a film's place must not move because the
 * grid is filtered. Tie handling lives in src/podium.ts.
 */
export const PODIUM = podiumSteps(WATCHED_MOVIES, RANK_LIMIT);
export const MOVIE_RANKS = rankById(PODIUM);

/**
 * The Watchlist's "Recommended" order: hand-set ranks first, the rest by the Stats view's
 * predicted score. Over the whole watchlist, so filtering the grid does not renumber it.
 * Built on first use rather than at module load, so a visit that never sorts the Watchlist
 * that way does not pay for the two profile passes. taste.ts is in the main chunk either
 * way, which TastePanel alone used to keep lazy.
 */
let recommendOrderCache: Map<string, number> | null = null;
export function getRecommendOrder(): Map<string, number> {
  if (!recommendOrderCache) {
    const predicted = new Map(
      recommendWatchlist(WATCHLIST_MOVIES, WATCHED_MOVIES, computeTasteProfile(WATCHED_MOVIES), Infinity).map(
        r => [r.movie.id, r.predicted],
      ),
    );
    recommendOrderCache = recommendationOrder(WATCHLIST_MOVIES, predicted);
  }
  return recommendOrderCache;
}
