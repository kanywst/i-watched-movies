import React, { Suspense, lazy, useCallback, useMemo } from 'react';
import { flushSync } from 'react-dom';
import { Movie, SortKey, View } from './types';
import { MovieCard } from './components/MovieCard';
import { Podium } from './components/Podium';
import { FilterBar } from './components/FilterBar';
import { MovieDetailModal } from './components/MovieDetailModal';
import { ArrowRight, Sun, Moon } from 'lucide-react';
import { clsx } from 'clsx';
import { CONFIG, PROFILE_URL, avatarUrl } from './config';
import {
  LANGUAGE_OPTIONS,
  MASTHEAD_POSTER_COUNT,
  MAX_STAGGER_INDEX,
  NEW_LIMIT,
} from './constants';
import { tmdbResize } from './tmdbImage';
import { sortMovies } from './sortMovies';
import { computeStats, computeWatchlistStats } from './stats';
import { computeActivity } from './activity';
import {
  ALL_MOVIES,
  EXPIRED_UNFINISHED_COUNT,
  EXPIRED_UNWATCHED_COUNT,
  DROPPED_MOVIES,
  HISTORY_MOVIES,
  MOVIE_RANKS,
  getRecommendOrder,
  PODIUM,
  SEEN_MOVIES,
  TAB_COUNTS,
  WATCHED_GENRE_COUNT,
  WATCHED_MOVIES,
  WATCHING_MOVIES,
  WATCHLIST_MOVIES,
} from './collections';

// The History and Stats panels are the two views the grid never needs, and between them
// they carry the heatmap, the whole of taste.ts and date-fns. Splitting them out keeps the
// entry chunk to what the default view actually renders; both are named exports, hence the
// unwrapping .then.
const ActivityHeatmap = lazy(() =>
  import('./components/ActivityHeatmap').then(m => ({ default: m.ActivityHeatmap })),
);
const TastePanel = lazy(() =>
  import('./components/TastePanel').then(m => ({ default: m.TastePanel })),
);
import { useDocumentMetadata } from './useDocumentMetadata';
import { urlParams, useUrlState } from './useUrlState';
import { useTheme } from './useTheme';
import { useLanguage } from './useLanguage';
import { DEFAULT_VIEW, VIEW_SPECS, type ViewSpec, isView, sortOptionsFor, viewSpec } from './views';

// Stable empty reference so the History and Stats views don't bust the
// allTags/filteredMovies memos.
const EMPTY_MOVIES: Movie[] = [];

// The list each grid view draws from, keyed by `ViewSpec.source`. Keyed rather than a
// ternary ladder so adding a state is one row, and the Record type makes a source declared
// in VIEW_SPECS without a list here a compile error.
const SOURCE_LISTS: Record<NonNullable<ViewSpec['source']>, Movie[]> = {
  watched: WATCHED_MOVIES,
  watching: WATCHING_MOVIES,
  watchlist: WATCHLIST_MOVIES,
  seen: SEEN_MOVIES,
  dropped: DROPPED_MOVIES,
};


/** A figure and its unit in the masthead. Rendered inline, so no size or alignment. */
interface HeaderStat {
  value: React.ReactNode;
  label: string;
}

/** "0 upcoming" is not worth a line in the masthead. */
const nonZero = (items: HeaderStat[]): HeaderStat[] => items.filter(s => s.value !== 0);

const URL_SPECS = {
  view: urlParams.string(DEFAULT_VIEW),
  search: urlParams.string(''),
  // Empty rather than a concrete key: an absent `sort` means "whatever this view opens
  // on", which is per view (see ViewSpec.defaultSort), so the default cannot live here.
  sort: urlParams.string(''),
  tags: urlParams.stringList(),
  selected: urlParams.string(''),
};


interface ViewTransition {
  finished: Promise<void>;
}
type DocumentWithVT = Document & { startViewTransition: (cb: () => void) => ViewTransition };

/**
 * Runs `fn` inside a View Transition, or plainly where the API is missing. flushSync is
 * required so React commits the DOM update inside the transition callback, which is what
 * the browser snapshots as the new state.
 */
const withViewTransition = (fn: () => void): ViewTransition | null => {
  if (typeof document === 'undefined' || !('startViewTransition' in document)) {
    fn();
    return null;
  }
  return (document as DocumentWithVT).startViewTransition(() => flushSync(fn));
};

/**
 * Drop the view-transition-name once the animation is over, or immediately where there was
 * no transition to wait on. `finished` rejects when a transition is skipped (a second one
 * starting on top of it, say), which is not an error here, so both paths just clear.
 */
const clearAfter = (transition: ViewTransition | null, clear: (id: string) => void) => {
  if (!transition) {
    clear('');
    return;
  }
  transition.finished.then(() => clear(''), () => clear(''));
};

const App: React.FC = () => {
  const [urlState, setUrlState] = useUrlState(URL_SPECS);
  // Which card, if any, currently owns the shared poster view-transition-name.
  const [transitioningId, setTransitioningId] = React.useState('');
  // Which copy of that poster owns it. The podium (Top) and the grid (every list view) are
  // never on screen together any more, but a tied film named under a step still morphs from
  // no poster at all, so the origin is kept rather than inferred from the view. Left alone
  // when the id clears, so closing hands the name back to the poster it was opened from.
  const [transitionOrigin, setTransitionOrigin] = React.useState<'grid' | 'podium'>('grid');
  const view: View = isView(urlState.view) ? urlState.view : DEFAULT_VIEW;
  const spec = viewSpec(view);
  const sortOptions = sortOptionsFor(spec.source);
  const sort: SortKey =
    sortOptions.find(o => o.value === urlState.sort)?.value ?? spec.defaultSort;
  const search = urlState.search;
  const selectedTags = urlState.tags;

  const setSearch = (search: string) => setUrlState({ search });
  const setSort = (sort: SortKey) => setUrlState({ sort });

  useDocumentMetadata(
    `The Movies ${CONFIG.USER_NAME} Watched`,
    avatarUrl(460),
  );

  const selectedMovie: Movie | null = useMemo(
    () => ALL_MOVIES.find(m => m.id === urlState.selected) ?? null,
    [urlState.selected],
  );

  // Masthead backdrop. Read off the full watched list, not the current view, so filtering
  // or switching tabs does not reshuffle the header behind you.
  const bandPosters = useMemo(
    () =>
      WATCHED_MOVIES.filter(m => m.cover_image)
        .sort((a, b) => b.point - a.point)
        .slice(0, MASTHEAD_POSTER_COUNT),
    [],
  );

  const stats = useMemo(() => computeStats(WATCHED_MOVIES), []);
  const watchlistStats = useMemo(() => computeWatchlistStats(WATCHLIST_MOVIES), []);
  const activity = useMemo(() => computeActivity(HISTORY_MOVIES), []);

  // A `null` source is a view that renders its own panel rather than the grid.
  const viewMovies = spec.source ? SOURCE_LISTS[spec.source] : EMPTY_MOVIES;

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    viewMovies.forEach(m => m.tags.forEach(t => tags.add(t)));
    return Array.from(tags).sort();
  }, [viewMovies]);

  // NEW badges, like the rank markers (MOVIE_RANKS in collections.ts), are computed over the
  // full watched list, not the filtered/sorted index, so they keep tracking the same films
  // when filters change.
  const newMovieIds = useMemo(
    () => new Set(sortMovies(WATCHED_MOVIES, 'watch_date_desc').slice(0, NEW_LIMIT).map(m => m.id)),
    [],
  );

  // One row of counters per view. Data, not JSX, so adding a view means adding a case here
  // rather than another near-identical block of markup.
  //
  // The list's own size is deliberately absent from every case except Stats: the tab strip
  // sits directly below the header and already carries it as a badge, so a lead figure here
  // was printing the same number twice within a couple of centimetres. Stats is the one tab
  // with no badge (its figure would only repeat Watched's), so it states the count itself.
  const headerStats: HeaderStat[] = useMemo(() => {
    switch (view) {
      case 'top':
        return [
          { value: stats.total, label: 'rated' },
          { value: stats.averagePoint.toFixed(1), label: 'avg score' },
        ];
      case 'watched':
        return [
          { value: stats.averagePoint.toFixed(1), label: 'avg score' },
          { value: stats.thisYearCount, label: `in ${stats.currentYear}` },
        ];
      // Nothing to say that the tab's own count and the genre filter do not already.
      case 'watching':
      case 'seen':
        return [];
      case 'dropped':
        return nonZero([
          { value: EXPIRED_UNWATCHED_COUNT, label: 'expired unwatched' },
          { value: EXPIRED_UNFINISHED_COUNT, label: 'expired unfinished' },
        ]);
      // The panel opens on its own row of figures, "in the last year" first among them.
      case 'history':
        return [];
      // Deliberately read off `stats` rather than the taste profile: the profile's `total`
      // and `baseline` are the same count and mean over the same list, and its `genres` has
      // one entry per distinct tag, so the header needs none of taste.ts. (The module is in
      // the main chunk anyway since the Watchlist's Recommended order, getRecommendOrder in
      // collections.ts, is built from it.)
      case 'stats':
        return [
          { value: stats.total, label: 'rated' },
          { value: stats.averagePoint.toFixed(1), label: 'average' },
          { value: WATCHED_GENRE_COUNT, label: 'genres' },
        ];
      case 'watchlist':
        return nonZero([
          { value: watchlistStats.expiring, label: 'expiring soon' },
          { value: watchlistStats.upcoming, label: 'upcoming' },
        ]);
    }
  }, [view, stats, watchlistStats]);

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = viewMovies.filter((movie) => {
      const matchesSearch =
        q === '' ||
        movie.title.toLowerCase().includes(q) ||
        // Original-language titles (부산행) have to stay findable as "Train to Busan" and
        // as 新感染. The slug is the fallback for an entry filed without an English title:
        // it is usually the English title in kebab case.
        (movie.title_en?.toLowerCase().includes(q) ?? false) ||
        (movie.title_ja?.toLowerCase().includes(q) ?? false) ||
        movie.id.replace(/-/g, ' ').includes(q) ||
        (movie.summary?.toLowerCase().includes(q) ?? false) ||
        (movie.summary_ja?.toLowerCase().includes(q) ?? false) ||
        (movie.national?.toLowerCase().includes(q) ?? false) ||
        movie.content.toLowerCase().includes(q) ||
        movie.tags.some(tag => tag.toLowerCase().includes(q));
      const matchesTags = selectedTags.length === 0 || selectedTags.every(t => movie.tags.includes(t));
      return matchesSearch && matchesTags;
    });
    return sort === 'recommended' ? sortMovies(filtered, sort, getRecommendOrder()) : sortMovies(filtered, sort);
  }, [viewMovies, search, sort, selectedTags]);

  const clearFilters = useCallback(
    () => setUrlState({ search: '', tags: [] }),
    [setUrlState],
  );

  const toggleTag = (tag: string) => {
    const next = selectedTags.includes(tag)
      ? selectedTags.filter((t: string) => t !== tag)
      : [...selectedTags, tag];
    setUrlState({ tags: next });
  };

  const getRank = (movieId: string) =>
    view === 'watched' ? MOVIE_RANKS.get(movieId) : undefined;

  const switchView = (next: View) => {
    setUrlState({ view: next, tags: [] });
  };

  // Stable identities: MovieCard is memoized, and a fresh onClick closure on every render
  // would defeat that for every card on each keystroke in the search box. `setUrlState`
  // is itself stable (useCallback with no deps in useUrlState).
  //
  // Only the card being handed to or from the modal carries a view-transition-name, and
  // `transitioningId` is what says which one. Naming every card meant the browser captured
  // a snapshot pair for all of them on every open, when exactly one element morphs.
  const openMovieFrom = useCallback(
    (movie: Movie, origin: 'grid' | 'podium') => {
      // The old state is snapshotted the moment startViewTransition is called, so the card
      // has to be wearing the name already: commit that first, synchronously.
      flushSync(() => {
        setTransitionOrigin(origin);
        setTransitioningId(movie.id);
      });
      const transition = withViewTransition(() =>
        setUrlState({ selected: movie.id }, { history: 'push' }),
      );
      clearAfter(transition, setTransitioningId);
    },
    [setUrlState],
  );
  const openMovie = useCallback((movie: Movie) => openMovieFrom(movie, 'grid'), [openMovieFrom]);
  // A tied film named in text under a step has no poster on the podium, so its morph starts
  // from its grid card like any other.
  const openFromPodium = useCallback(
    (movie: Movie, fromPoster: boolean) => openMovieFrom(movie, fromPoster ? 'podium' : 'grid'),
    [openMovieFrom],
  );

  // From one film of a series to another, with the dialog already open. No transition: both
  // posters would be the dialog's own, so there is no card for the morph to start from.
  const openInSeries = useCallback(
    (movie: Movie) => setUrlState({ selected: movie.id }, { history: 'push' }),
    [setUrlState],
  );

  // Closing runs the other way: the modal already holds the name in the old state, and the
  // card takes it back in the new one. Both happen in the same commit, so the name is never
  // on two live elements at once, which is what aborts a transition.
  const closeMovie = useCallback(() => {
    const closingId = urlState.selected;
    const transition = withViewTransition(() => {
      setTransitioningId(closingId);
      setUrlState({ selected: '' }, { history: 'push' });
    });
    clearAfter(transition, setTransitioningId);
  }, [setUrlState, urlState.selected]);

  // Keeps the current tab in sight in the scrolling strip, for a link straight to Stats as much
  // as for a tap. scrollLeft rather than scrollIntoView, which would move the page as well.
  const tabStripRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const strip = tabStripRef.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !tab) return;
    const s = strip.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    strip.scrollLeft += t.left + t.width / 2 - (s.left + s.width / 2);
  }, [view]);

  const [theme, toggleTheme] = useTheme();
  const [lang, setLanguage] = useLanguage();

  return (
    <div className="min-h-screen p-4 sm:p-6 md:p-12 max-w-7xl mx-auto">
      {/* Header. One band, not a masthead block: a past version (eyebrow label, 112px
          avatar, 60px two-line heading, 48px counter row) pushed the first poster 633px
          down a 600px viewport, so the page opened on chrome and no films. The band is
          ~160px, twice its first size: at 78px the tiled posters read as noise rather
          than artwork. Everything still sits on one row, which is what keeps it cheap. */}
      <header className="relative mb-6 overflow-hidden rounded-xl">
        {bandPosters.length > 0 && (
          <div aria-hidden className="absolute inset-0 flex">
            {bandPosters.map(m => (
              <img
                key={m.id}
                src={tmdbResize(m.cover_image, 'w185')}
                alt=""
                loading="lazy"
                decoding="async"
                /* Focus above centre: a poster's title block sits in its lower third, and
                   a centred crop would tile eight competing wordmarks behind ours. */
                className="min-w-0 flex-1 h-full object-cover object-[center_30%]"
              />
            ))}
          </div>
        )}
        <div aria-hidden className="masthead-scrim absolute inset-0" />

        {/* Not `justify-between`: at 1280px that leaves a void down the middle. The
            counters follow the title; only the theme switch is pushed out, via `ml-auto`. */}
        <div className="relative flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-5 sm:gap-x-5 sm:px-7 sm:py-12">
          {/* White hairline, not an accent: the avatar is an illustration on a near-white
              ground and needs an edge against the artwork behind it. */}
          <a
            href={PROFILE_URL}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-full shadow-[0_0_0_2px_rgba(255,255,255,0.9)] transition-opacity hover:opacity-85"
          >
            {/* width/height reserve the space before the picture lands. GitHub's `?size=`
                is the square edge, so 92 is the 2x asset. */}
            <img
              src={avatarUrl(60)}
              srcSet={`${avatarUrl(60)} 1x, ${avatarUrl(120)} 2x`}
              width={60}
              height={60}
              alt={`${CONFIG.USER_NAME} on GitHub`}
              className="block h-11 w-11 sm:h-[60px] sm:w-[60px] rounded-full"
            />
          </a>
          {/* The one coloured word on the page. */}
          {/* A plain link to the bare page, not a state reset: a full load lands on the
              default view with no query, and middle-click / copy link work as on any site. */}
          <h1 className="font-wordmark font-extrabold leading-[1.15] sm:leading-none tracking-[-0.025em] basis-[calc(100%-4rem)] sm:basis-auto text-[21px] sm:text-[32px] md:text-[38px] text-stone-50">
            <a href="./" className="transition-opacity hover:opacity-85">
              The Movies{' '}
              <span style={{ color: 'var(--accent-a)' }}>{CONFIG.USER_NAME}</span> Watched
            </a>
          </h1>

          {headerStats.length > 0 && (
            <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1 sm:gap-x-6">
              {headerStats.map(s => (
                <div key={s.label} className="flex items-baseline gap-1.5 whitespace-nowrap">
                  <dd className="text-[17px] font-semibold tabular-nums text-stone-50">
                    {s.value}
                  </dd>
                  <dt className="text-xs text-stone-300">{s.label}</dt>
                </div>
              ))}
            </dl>
          )}

          {/* In the header rather than floating over the page. Fixed at top-right they
              overlapped this very row, and both are switches you reach for once. */}
          <div className="ml-auto flex items-center gap-1.5">
            {/* Both languages are on screen with the active one filled, rather than one
                button showing the language you would switch to: two letters give no clue
                whether they name the current state or the action. */}
            <div
              role="group"
              aria-label="Summary language"
              className="flex items-center rounded-full p-0.5 bg-black/70 ring-1 ring-inset ring-white/15"
            >
              {LANGUAGE_OPTIONS.map(o => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => setLanguage(o.value)}
                  aria-pressed={lang === o.value}
                  title={o.title}
                  className={clsx(
                    'px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide transition-colors',
                    lang === o.value
                      ? 'bg-stone-50 text-stone-900'
                      : 'text-stone-300 hover:text-stone-50',
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-full transition-colors bg-black/70 ring-1 ring-inset ring-white/15 text-stone-200 hover:bg-black/85 hover:text-stone-50"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* View Toggle */}
      {/* One row at every width. It used to wrap, which on a phone was four ragged lines and
          165px between the masthead and the first poster; now the strip scrolls sideways inside
          itself, bled to the screen edges so a cut-off tab says there is more. */}
      <div
        ref={tabStripRef}
        className="no-scrollbar -mx-4 mb-5 overflow-x-auto px-4 sm:-mx-6 sm:mb-6 sm:px-6 md:-mx-12 md:px-12"
      >
        <div className="flex w-max gap-1 p-1 rounded-full bg-stone-100 border border-stone-200 dark:bg-white/5 dark:border-white/5">
          {VIEW_SPECS.map(s => (
            <ViewTab
              key={s.key}
              active={view === s.key}
              onClick={() => switchView(s.key)}
              icon={s.icon}
              label={s.label}
              count={s.showCount ? TAB_COUNTS[s.key] : undefined}
            />
          ))}
        </div>
      </div>

      {view === 'top' ? (
        <section className="flex flex-col items-center">
          <div className="w-full">
            <Podium
              steps={PODIUM}
              total={WATCHED_MOVIES.length}
              transitioningId={transitionOrigin === 'podium' ? transitioningId : ''}
              selectedId={urlState.selected}
              onOpen={openFromPodium}
            />
          </div>
          {/* The way into everything else. The tab strip above does the same job, but the
              front page ending on three posters reads as the whole diary without it. */}
          <button
            type="button"
            onClick={() => switchView('watched')}
            className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors bg-stone-900 text-stone-50 hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300"
          >
            See all {WATCHED_MOVIES.length} rated films
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      ) : view === 'history' ? (
        <Suspense fallback={<PanelFallback />}>
          <ActivityHeatmap summary={activity} onOpenMovie={openMovie} />
        </Suspense>
      ) : view === 'stats' ? (
        <Suspense fallback={<PanelFallback />}>
          <TastePanel
            watched={WATCHED_MOVIES}
            watchlist={WATCHLIST_MOVIES}
            onOpenMovie={openMovie}
          />
        </Suspense>
      ) : (
        <>
          {/* Filters */}
          <FilterBar
            search={search}
            setSearch={setSearch}
            sort={sort}
            setSort={setSort}
            sortOptions={sortOptions}
            selectedTags={selectedTags}
            toggleTag={toggleTag}
            clearTags={() => setUrlState({ tags: [] })}
            allTags={allTags}
          />

          {/* Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10">
            {filteredMovies.map((movie, index) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                // Clamped here rather than inside the card so the prop itself is stable:
                // past the first dozen cards every card gets the same value, so filtering
                // the grid does not invalidate the memo for the long tail just because the
                // positions shifted.
                staggerIndex={Math.min(index, MAX_STAGGER_INDEX)}
                rank={getRank(movie.id)}
                pick={view === 'watchlist' && sort === 'recommended' ? getRecommendOrder().get(movie.id) : undefined}
                isNew={view === 'watched' && newMovieIds.has(movie.id)}
                isSelected={movie.id === urlState.selected}
                hasTransitionName={movie.id === transitioningId && transitionOrigin === 'grid'}
                onClick={openMovie}
              />
            ))}
          </div>

          {filteredMovies.length === 0 && (
            <EmptyGrid
              view={view}
              search={search}
              tagCount={selectedTags.length}
              total={viewMovies.length}
              onClearFilters={clearFilters}
            />
          )}
        </>
      )}

      {/* Footer */}
      {/* "Minimalist Cinema Tracker" used to sit on the right. It described the software
          rather than the diary, to a reader who is already looking at it, and the 20px
          avatar beside the copyright was the same illegible thumbnail the masthead dropped.
          What is actually useful here is the feed. */}
      <footer className="mt-24 py-10 border-t flex flex-wrap justify-between items-center gap-3 text-sm border-stone-200 text-stone-500 dark:border-white/5 dark:text-stone-500">
        <p>© {new Date().getFullYear()} The Movies {CONFIG.USER_NAME} Watched</p>
        <a
          href="./feed.xml"
          className="transition-colors hover:text-stone-800 dark:hover:text-stone-300"
        >
          RSS
        </a>
      </footer>

      {/* Detail Modal */}
      {/* Keyed so moving along a series opens the next film from the top, focus included. */}
      <MovieDetailModal
        key={selectedMovie?.id ?? ''}
        movie={selectedMovie}
        lang={lang}
        setLanguage={setLanguage}
        onClose={closeMovie}
        onOpenMovie={openInSeries}
      />
    </div>
  );
};

/**
 * Placeholder while a lazily-loaded panel arrives. Sized to roughly the height of the panel
 * it stands in for, so switching to History or Stats does not collapse the page and bounce
 * the footer up before the chunk lands.
 */
const PanelFallback: React.FC = () => (
  <div className="py-32 text-center text-stone-400 dark:text-stone-600" aria-busy="true">
    <p className="text-sm">Loading…</p>
  </div>
);

/**
 * What the grid says when it has nothing to draw.
 *
 * Two different situations were sharing one line of copy. A filter that matched nothing is
 * recoverable and the reader is the one holding the filter, so it says what was searched,
 * how much is behind it, and offers the way back in a button. A section that is genuinely
 * empty is not a failure at all, so it explains what the section is for instead of
 * reporting an absence. The old wording, "No movies found matching your criteria", did
 * neither: it described the reader's search in the software's vocabulary and left them on a
 * dead end.
 */
interface EmptyGridProps {
  view: View;
  search: string;
  tagCount: number;
  /** Size of the unfiltered list for this view, which is what "show all" would restore. */
  total: number;
  onClearFilters: () => void;
}

const EMPTY_SECTION: Partial<Record<View, string>> = {
  watchlist: 'Nothing queued to watch.',
  watching: 'Nothing in progress. Series being watched right now live here.',
  seen: 'Nothing here. This is for films watched but left unrated.',
  dropped: 'Nothing dropped. Films started and given up on partway live here.',
  watched: 'Nothing rated yet.',
};

const EmptyGrid: React.FC<EmptyGridProps> = ({ view, search, tagCount, total, onClearFilters }) => {
  // `total > 0` is load-bearing, not belt-and-braces. switchView clears the tags but keeps
  // the search term, so a search can be carried onto a tab whose unfiltered list is empty
  // (In Progress, the moment the last series is finished). Without this the filtered branch
  // wins and offers "Show all 0", which is both nonsense and a lie: clearing the filter
  // would show nothing either. With nothing behind the filter, the section's own message is
  // the honest one.
  const filtered = total > 0 && (search.trim() !== '' || tagCount > 0);

  if (!filtered) {
    return (
      <div className="py-28 text-center text-stone-500 dark:text-stone-400">
        <p className="text-base">{EMPTY_SECTION[view] ?? 'Nothing here.'}</p>
      </div>
    );
  }

  return (
    <div className="py-28 flex flex-col items-center gap-4 text-center">
      <p className="text-base text-stone-500 dark:text-stone-400">
        {search.trim() !== ''
          ? <>No match for &ldquo;<span className="text-stone-800 dark:text-stone-200">{search.trim()}</span>&rdquo;{tagCount > 0 && ' in the selected genres'}.</>
          : 'No film carries every selected genre.'}
      </p>
      <button
        type="button"
        onClick={onClearFilters}
        className="text-sm px-4 py-2 rounded-full transition-colors bg-stone-900 text-stone-50 hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300"
      >
        Show all {total}
      </button>
    </div>
  );
};

interface ViewTabProps {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  /** Omitted where a count would only repeat another tab's, as on Stats. */
  count?: number;
}

const ViewTab: React.FC<ViewTabProps> = ({ active, onClick, icon: Icon, label, count }) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={clsx(
      'flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 sm:px-4 py-2 rounded-full text-sm font-medium transition-all',
      active
        ? 'bg-stone-900 text-stone-50 shadow-sm dark:bg-stone-100 dark:text-stone-900'
        : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200',
    )}
  >
    <Icon className="w-4 h-4" />
    <span>{label}</span>
    {count !== undefined && (
      <span className={clsx('text-xs', 'tabular-nums', active ? 'text-stone-300 dark:text-stone-600' : 'text-stone-500 dark:text-stone-400')}>{count}</span>
    )}
  </button>
);

export default App;
