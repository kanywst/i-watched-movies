/** Where a single season of a series entry stands. Mirrors the entry states minus `seen`. */
export type SeasonStatus = 'watched' | 'watching' | 'dropped';

/** One season of a series entry. See `seasons` on `Movie`. */
export interface Season {
  season: number;
  /** Null when the season carries no score, either unrated or not watched through. */
  point: number | null;
  status: SeasonStatus;
  /** Null for a season still in progress or given up on, same as the entry-level field. */
  watch_date: string | null;
}

/** Why an entry was dropped. See DROP_REASON_LABEL in src/expiry.ts. */
export type DropReason = 'expired' | 'quit' | 'cut' | 'unavailable';

/** The list an entry was on when it was dropped. See DROP_ORIGIN_LABEL in src/expiry.ts. */
export type DropOrigin = 'watchlist' | 'watching' | 'seen' | 'watched';

export interface Movie {
  id: string;
  // `title` is the original-language title (기생충, 無間道, Les Traducteurs), so these two
  // carry the English and Japanese release titles for the detail view, the entry page and
  // search. Empty when there is none, or when it is the same string as `title`.
  title: string;
  title_en?: string;
  title_ja?: string;
  published: boolean;
  seen?: boolean;
  // Started but not finished (a long series, mostly). Takes precedence over `published`
  // and `seen`, so an entry carries it only while it is actually being watched.
  watching?: boolean;
  // Started and given up on, never finished. Wins over every other flag, so an entry that
  // was watched partway and abandoned leaves whatever tab it was in and carries no score.
  dropped?: boolean;
  // Why, when and from which list it was dropped. The reason is blank on everything dropped
  // before 2026-12-26, when it was not recorded; the other two were backfilled from git.
  // `expired` is the one the daily workflow writes by itself.
  drop_reason?: DropReason | '';
  dropped_at?: string | null;
  dropped_from?: DropOrigin | '';
  // Watchlist and In Progress only: when the entry moves to Dropped by itself. Computed at
  // build time by scripts/watchlist-expiry.js, never stored. Null on the other lists.
  expires_at?: string | null;
  tags: string[];
  national?: string;
  cover_image: string;
  release_date: string;
  watch_date: string;
  point: number;
  // Series only: one record per season, so a show watched partway keeps the score for the
  // part that was watched. Season scores stay out of `point`, RATED_POINTS and the taste
  // figures, which are all per entry; the entry as a whole is still rated once or not at
  // all. Empty for a film, and for a series logged without per-season detail.
  seasons?: Season[];
  content: string;
  summary?: string;
  // Japanese rendering of `summary`, shown when the language switch is on JA. Optional:
  // an entry without one falls back to the English `summary`.
  summary_ja?: string;
  impression?: string;
  // Watchlist-only: streaming services the film was available on when last checked,
  // as keys into STREAMING_SERVICES. `checked` is the YYYY-MM that availability was
  // verified, surfaced next to the badges so a stale entry reads as stale.
  streaming?: string[];
  checked?: string;
  // Watchlist-only hand-set order, 1 = watch next. Null when unranked, and always null off
  // the watchlist (parseMovie drops a stale one). Unranked entries follow the ranked ones,
  // ordered by recommendWatchlist's predicted score; see src/recommendOrder.ts.
  recommend_rank?: number | null;
  // True when kt asked for the film to be added, rather than it coming from a recommendation
  // pass. Kept after the entry leaves the watchlist (it is provenance), but only the
  // watchlist card shows it. Nothing in the app orders by it: keeping a requested entry
  // through a watchlist refresh is a rule for whoever files the refresh issues.
  requested?: boolean;
  // When the entry first landed in the diary, as a full ISO instant. Machine-set by the
  // issue automation and never displayed: it exists so the lists with no `watch_date` of
  // their own (Watchlist, In Progress, Seen, Dropped) have an order that means something.
  // Full precision because a batch of issues filed in one sitting shares a date.
  added?: string;
}

/** Which language the movie summaries render in. See `useLanguage`. */
export type Language = 'en' | 'ja';

export type View =
  | 'top'
  | 'watched'
  | 'watching'
  | 'watchlist'
  | 'seen'
  | 'dropped'
  | 'history'
  | 'stats';

export type SortKey =
  | 'watch_date_desc'
  | 'watch_date_asc'
  | 'added_desc'
  | 'added_asc'
  | 'dropped_desc'
  | 'release_date_desc'
  | 'release_date_asc'
  | 'point_desc'
  | 'point_asc'
  | 'recommended';
