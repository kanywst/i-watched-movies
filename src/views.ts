import { Activity, Bookmark, ChartColumn, Check, CircleSlash, Eye, Play, Trophy } from 'lucide-react';
import type React from 'react';
import type { SortKey, View } from './types';
import { SORT_OPTIONS } from './constants';

/**
 * The top-level views, as data. Previously the same n-way branch was written three times in
 * App.tsx (once to pick the grid's source list, once for the header counters, once for the
 * tab strip), so adding a view meant finding all three. The tab strip and the source list
 * now read off this table; the counters read off a switch that the compiler checks for
 * exhaustiveness against `View`.
 */
export interface ViewSpec {
  key: View;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /**
   * Which movie list the filter bar and grid operate on. `null` for the views that render
   * their own panel instead (Top, History, Stats), which is also what suppresses the filter bar.
   */
  source: 'watched' | 'watching' | 'watchlist' | 'seen' | 'dropped' | null;
  /**
   * Whether the tab shows a count. Top, History and Stats have none because their figure
   * would only repeat the Watched tab's.
   */
  showCount: boolean;
  /**
   * Which sort the grid opens on when the URL names none. Only Watched has a `watch_date`
   * to order by; every other list is unwatched or unfinished, so sorting those by watch
   * date compared zeroes and handed the grid whatever order glob happened to return. They
   * default to `added_desc` instead, newest entry first, except the Watchlist, which opens on
   * its recommended order (src/recommendOrder.ts), and Dropped, which opens on what left last. A sort the reader picks is held in
   * the query string and survives a tab switch, so this is only ever the starting point.
   */
  defaultSort: SortKey;
}

export const VIEW_SPECS: ViewSpec[] = [
  // The front page: the podium on its own. It used to sit above the Watched grid, where it
  // pushed the films a screen down and had to hide itself under every search and filter.
  { key: 'top', label: 'Top', icon: Trophy, source: null, showCount: false, defaultSort: 'watch_date_desc' },
  { key: 'watched', label: 'Watched', icon: Eye, source: 'watched', showCount: true, defaultSort: 'watch_date_desc' },
  { key: 'watching', label: 'In Progress', icon: Play, source: 'watching', showCount: true, defaultSort: 'added_desc' },
  { key: 'watchlist', label: 'Watchlist', icon: Bookmark, source: 'watchlist', showCount: true, defaultSort: 'recommended' },
  { key: 'seen', label: 'Seen', icon: Check, source: 'seen', showCount: true, defaultSort: 'added_desc' },
  { key: 'dropped', label: 'Dropped', icon: CircleSlash, source: 'dropped', showCount: true, defaultSort: 'dropped_desc' },
  { key: 'history', label: 'History', icon: Activity, source: null, showCount: false, defaultSort: 'watch_date_desc' },
  { key: 'stats', label: 'Stats', icon: ChartColumn, source: null, showCount: false, defaultSort: 'watch_date_desc' },
];

export const DEFAULT_VIEW: View = 'top';

// Keyed rather than searched, so viewSpec has no unreachable fallback branch: the index is
// typed Record<View, ViewSpec>, which also makes a missing VIEW_SPECS entry a type error.
const BY_KEY = Object.fromEntries(VIEW_SPECS.map(s => [s.key, s])) as Record<View, ViewSpec>;

// Membership is checked against a Set, not with `in` against BY_KEY: `in` walks the
// prototype chain, so `?view=toString` would pass and then fall through the exhaustive
// switch that builds the header counters, blanking the page. `view` comes straight off the
// query string, so this is reachable from a link.
const VIEW_KEYS = new Set<string>(VIEW_SPECS.map(s => s.key));

export const isView = (v: string): v is View => VIEW_KEYS.has(v);

/** Safe to index directly: callers pass a `View`, which only isView can produce. */
export const viewSpec = (v: View): ViewSpec => BY_KEY[v];

/**
 * The sorts a list's dropdown offers, which is also what App accepts from `?sort=`.
 * `recommended` is the watchlist's own order (src/recommendOrder.ts), so the other lists
 * neither offer it nor take it from a link: opened on Watched it falls back to the default.
 * `dropped_desc` belongs to Dropped the same way.
 */
export const sortOptionsFor = (source: ViewSpec['source']) =>
  SORT_OPTIONS.filter(
    o =>
      (o.value !== 'recommended' || source === 'watchlist') &&
      (o.value !== 'dropped_desc' || source === 'dropped'),
  );
