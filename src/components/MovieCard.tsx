import React, { useState } from 'react';
import { Image as ImageIcon, Medal, Award, Crown, Heart, Hourglass } from 'lucide-react';
import { Movie } from '../types';
import { clsx } from 'clsx';
import { COUNTRY_FLAGS, EXPIRY_URGENT_DAYS } from '../constants';
import { StreamingBadges } from './StreamingBadges';
import { isWatched, isWatchlist } from '../partition';
import { RATED_POINTS } from '../collections';
import { bandOf, type ScoreBand } from '../scoreBand';
import { cardSeasonScore } from '../seasons';
import { DROP_REASON_LABEL, daysToExpiry, expiryLabel } from '../expiry';
import { tmdbResize, tmdbSrcSet } from '../tmdbImage';

// The grid is 2 / 3 / 4 / 5 columns inside a max-w-7xl container, so a card is about
// 45vw on a phone and settles at ~220px once the container stops growing. Handing the
// browser this plus a srcSet lets it pick w185 on a phone and w342 on a desktop instead
// of downloading the 2000x3000 original for every card.
const CARD_SIZES =
  '(min-width: 1280px) 220px, (min-width: 1024px) 23vw, (min-width: 768px) 30vw, 45vw';

/**
 * The score's ink, by where it stands in the diary (src/scoreBand.ts). One ramp of presence,
 * not a traffic light: contrast climbs with the score and the accent is spent on the
 * top band, so a grid reads as a spread at a glance.
 *
 * It prints under the poster, not on it. As a chip on the artwork it sat on the title lettering
 * of poster after poster; Letterboxd, Rotten Tomatoes and TMDB all keep it off the art too
 * (looked at 2026-12-27). Every step has to clear 4.5:1 on the page ground of its theme.
 */
const SCORE_TEXT: Record<ScoreBand, { className: string; style?: React.CSSProperties }> = {
  low: { className: 'text-stone-500 dark:text-stone-400' },
  mid: { className: 'text-stone-700 dark:text-stone-300' },
  high: { className: 'text-stone-950 dark:text-white' },
  top: { className: '', style: { color: 'var(--accent-a-ink)' } },
};

/** Big enough to be read across the grid: at 16px it was lost beside the title. */
const SCORE_SIZE =
  'shrink-0 font-wordmark text-[26px] sm:text-3xl font-extrabold leading-none tracking-tight tabular-nums';

interface MovieCardProps {
  movie: Movie;
  /** Position feeding the entrance stagger, already clamped by the caller. */
  staggerIndex: number;
  rank?: number;
  /**
   * The film's place in the Watchlist's Recommended order, shown only while the grid is
   * sorted that way. Not `rank`: that is a score place on Watched and wears a medal.
   */
  pick?: number;
  isNew?: boolean;
  isSelected?: boolean;
  /**
   * True only for the card currently being handed to or from the modal. The poster's
   * view-transition-name is set from this rather than unconditionally, so the browser
   * snapshots one element pair per transition instead of one for every card in the grid.
   */
  hasTransitionName?: boolean;
  onClick: (movie: Movie) => void;
}

/**
 * One icon per metal; the fill and ink come from `.medal-N` in index.css. There are three
 * metals, which is a fact about medals rather than about RANK_LIMIT: if the limit is ever
 * raised, places past third fall back to the plain numeral chip below instead of losing
 * their badge.
 */
const RANK_ICON: Partial<Record<number, typeof Crown>> = { 1: Crown, 2: Medal, 3: Award };

const MovieCardImpl: React.FC<MovieCardProps> = ({ movie, staggerIndex, rank, pick, isNew, isSelected, hasTransitionName, onClick }) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isError, setIsError] = useState(false);
  const [isPortrait, setIsPortrait] = useState(true);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    setIsPortrait(img.naturalHeight > img.naturalWidth);
    setIsLoaded(true);
  };

  const displayFlag = movie.national ? COUNTRY_FLAGS[movie.national] : null;
  // Only a rated entry has a score worth printing. isWatched is the same rule the grid was
  // partitioned with, so a card can never disagree with the tab it is sitting under.
  const hasScore = isWatched(movie);
  // Watchlist only: the mark separates what I asked for from what a recommendation pass put
  // there. The field itself outlives the watchlist (it is provenance), the mark does not.
  const requested = Boolean(movie.requested) && isWatchlist(movie);
  const daysLeft = daysToExpiry(movie, new Date());
  // One slot for both ends of the clock: the countdown on the watchlist, then the reason on
  // Dropped. An entry dropped before reasons were recorded has none and shows nothing.
  const expiringSoon = daysLeft !== null && daysLeft <= EXPIRY_URGENT_DAYS;
  const expired = Boolean(movie.dropped) && movie.drop_reason === 'expired';
  const dropBadge = movie.dropped && movie.drop_reason ? DROP_REASON_LABEL[movie.drop_reason].badge : null;
  const clockLabel = daysLeft !== null ? expiryLabel(daysLeft) : dropBadge;
  const score = hasScore ? SCORE_TEXT[bandOf(RATED_POINTS, movie.point)] : null;
  // The fallback for a series watched partway, which has no entry score at all. Only one
  // season reaches the card; see src/seasons.ts for which and why.
  const seasonScore = cardSeasonScore(movie, hasScore);
  // The year the film was watched, falling back to the year it came out. Watchlist and
  // in-progress entries have no watch_date, and printing "N/A" under a poster tells the
  // reader nothing; the release year is the fact that is actually known about them.
  const year = (() => {
    for (const iso of [movie.watch_date, movie.release_date]) {
      if (!iso) continue;
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) return String(d.getUTCFullYear());
    }
    return null;
  })();
  // getUTCFullYear rather than date-fns `format(d, 'yyyy')`: this runs once per card in the
  // grid, and `format` pulls the whole token parser and the en-US locale in for one field
  // read. UTC rather than local because parseMovie writes midnight-UTC ISO strings, so
  // reading them locally shows the previous year for an early-January date west of UTC.
  // When this card's modal is open, the modal owns the shared poster name. Keeping it here
  // too would make two live elements share one view-transition-name, which aborts the
  // transition.
  const posterStyle: React.CSSProperties =
    hasTransitionName && !isSelected ? { viewTransitionName: `poster-${movie.id}` } : {};

  return (
    <div
      onClick={() => onClick(movie)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(movie);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${rank ? `Number ${rank}, ` : pick ? `Pick ${pick}, ` : ''}${movie.title}${requested ? ', requested' : ''}${clockLabel ? `, ${clockLabel}` : ''}${
        hasScore
          ? `, rated ${movie.point} out of 10`
          : seasonScore
            ? `, season ${seasonScore.season} rated ${seasonScore.point} out of 10`
            : ''
      }`}
      className="card-enter group relative flex flex-col bg-transparent cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-stone-400 focus-visible:ring-offset-stone-50 dark:focus-visible:ring-stone-300 dark:focus-visible:ring-offset-stone-950"
      style={{ '--card-index': staggerIndex } as React.CSSProperties}
    >
      {/* Image Container */}
      <div
        style={posterStyle}
        className="aspect-[2/3] w-full overflow-hidden relative rounded-lg shadow-sm transition-all duration-500 group-hover:shadow-2xl bg-stone-100 border border-stone-200 group-hover:border-stone-300 dark:bg-dark-card dark:border-white/5 dark:group-hover:border-white/20"
      >
        {/* Badges sit inside the poster frame. Hung outside it on negative offsets they were
            clipped by the top of the scroll container on the first row and collided with the
            neighbouring card's artwork everywhere else. Rank goes left, score right, so the
            two never meet. */}
        {/* The place, as the medal it is: crown, medal or award on an opaque gold, silver or
            bronze fill (`.medal-N` in index.css) with the numeral beside it. It was briefly a
            bare "No.1" numeral chip on black glass, which read as a label rather than a
            place. The fill is opaque with its own dark ink, so the poster behind it does not
            enter the contrast sum; the measured ratios live with the gradients in index.css.
            Kept alongside the podium because sorted by date or scrolled past it, this is the
            only thing that says which card it is. */}
        {rank && RANK_ICON[rank] && (
          <div
            className={clsx(
              `medal-${rank} medal-shine`,
              'absolute top-2 left-2 z-40 flex items-center gap-1 rounded-full pl-2 pr-2.5 py-1 font-wordmark text-base font-extrabold tabular-nums leading-none',
            )}
            style={{
              boxShadow: '0 0 0 1px rgb(255 255 255 / 0.35) inset, 0 4px 14px var(--medal-glow)',
              '--shine-delay': `${rank * 0.6}s`,
            } as React.CSSProperties}
          >
            {React.createElement(RANK_ICON[rank]!, {
              className: rank === 1 ? 'w-[18px] h-[18px]' : 'w-4 h-4',
              strokeWidth: 2.5,
              'aria-hidden': true,
            })}
            {rank}
          </div>
        )}
        {/* Past the three metals: the score chip's black/65 over any poster, white numeral
            6.98:1 against a pure-white poster (measured 2026-09-23). */}
        {rank && !RANK_ICON[rank] && (
          <div className="absolute top-2 left-2 z-40 rounded-full px-2 py-1 bg-black/65 text-white text-sm font-extrabold tabular-nums font-wordmark leading-none border border-white/10 backdrop-blur-md">
            {rank}
          </div>
        )}

        {/* The place in the Recommended order, as a tab set into the poster's own corner: it
            covers less of the artwork than a floating pill, and does not look like the medals.
            White on black/75 clears 4.5:1 over a pure-white poster. */}
        {pick && (
          <div className="absolute top-0 left-0 z-40 min-w-7 rounded-br-lg px-2 py-1.5 bg-black/75 text-white text-center text-sm font-bold tabular-nums leading-none">
            {pick}
          </div>
        )}

        {/* A bookmark ribbon hung from the top edge on the right, where a watchlist card has
            no score chip. Opaque accent fill under a white heart (4.9:1, see --accent-a-solid
            in index.css), so the poster behind it never enters the contrast sum. The shadow
            sits on the wrapper because clip-path cuts a box-shadow off with the corners. */}
        {requested && (
          <div
            className="absolute top-0 right-3 z-40"
            style={{ filter: 'drop-shadow(0 3px 6px rgb(0 0 0 / 0.35))' }}
            title="Requested"
          >
            <div
              className="flex w-7 h-9 justify-center pt-2"
              style={{
                backgroundColor: 'var(--accent-a-solid)',
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)',
              }}
            >
              <Heart className="w-3.5 h-3.5 text-white fill-white" strokeWidth={2.5} aria-hidden="true" />
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {!isLoaded && !isError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center animate-pulse bg-stone-100 dark:bg-dark-card">
            <ImageIcon className="w-8 h-8 text-stone-400 dark:text-stone-700" />
          </div>
        )}

        {isError ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-stone-500 p-4 text-center bg-stone-100 dark:bg-dark-card">
            <ImageIcon className="w-8 h-8 mb-2 opacity-50" />
            <span className="text-xs">No Image</span>
          </div>
        ) : (
          <>
            {/* Background Blur Layer (Visible if landscape or transparent). It is behind a
                blur-2xl at 30% opacity, so the smallest published width is indistinguishable
                from the original, and it must carry loading="lazy" of its own: without it
                this layer eagerly fetched the full-size poster for every card in the grid and
                the lazy attribute on the main image below bought nothing. */}
            <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
              <img
                src={tmdbResize(movie.cover_image, 'w154')}
                alt=""
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover blur-2xl scale-125 opacity-30 grayscale-[0.2]"
              />
            </div>

            {/* Main Image Layer */}
            <img
              src={tmdbResize(movie.cover_image, 'w342')}
              srcSet={tmdbSrcSet(movie.cover_image, ['w185', 'w342', 'w500'])}
              sizes={CARD_SIZES}
              alt={movie.title}
              onLoad={handleImageLoad}
              onError={() => setIsError(true)}
              className={clsx(
                'relative z-10 w-full h-full transition-all duration-700 ease-out',
                // The film that ran out of time loses its colour, and gets it back on hover.
                expired && 'grayscale group-hover:grayscale-0 group-focus-visible:grayscale-0',
                isLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-95',
                isPortrait
                  ? 'object-cover group-hover:scale-105'
                  : 'object-contain shadow-2xl scale-90 group-hover:scale-95',
              )}
              loading="lazy"
            />
          </>
        )}

        {/* Posters are printed to the edge of the frame, so the frame's own border sits
            behind them and does nothing. This hairline rides on top, which is the only thing
            separating a white-bordered poster from a light background. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 rounded-lg ring-1 ring-inset ring-black/10 dark:ring-white/10"
        />

      </div>

      {/* Content - Minimalist below card */}
      <div className="pt-3 flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="min-w-0 text-sm font-medium leading-snug transition-colors line-clamp-2 text-stone-800 group-hover:text-stone-950 dark:text-stone-200 dark:group-hover:text-white">
              {movie.title}
            </h2>

            {/* Year and country, then whatever state the card has to report. The states are text
                here rather than badges on the poster: a pill over the artwork covered the title
                lettering of the poster under it. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-stone-500 dark:text-stone-400">
              {year && <span className="tabular-nums">{year}</span>}
              {displayFlag && (
                <span className="text-sm leading-none" title={movie.national}>{displayFlag}</span>
              )}
              {isNew && (
                <span
                  className="rounded px-1.5 py-1 font-bold leading-none text-white"
                  style={{ backgroundColor: 'var(--accent-a-solid)' }}
                >
                  NEW
                </span>
              )}
              {/* Amber is the clock's colour and nothing else's: outlined while the days count
                  down, filled for the last week and once the time has run out. As plain grey text it
                  was missed (the user, 2026-12-27). */}
              {clockLabel && (
                <span
                  className={clsx(
                    'inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-1 font-semibold leading-none tabular-nums',
                    expired || expiringSoon
                      ? 'bg-amber-400 text-stone-950'
                      : daysLeft !== null
                        ? 'text-amber-800 ring-1 ring-inset ring-amber-600 dark:text-amber-300 dark:ring-amber-400/60'
                        : 'bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-200',
                  )}
                >
                  {(expired || daysLeft !== null) && (
                    <Hourglass className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                  )}
                  {clockLabel}
                </span>
              )}
            </div>
          </div>

          {/* Nothing at all where there is no score: an unrated entry has point 0, and a card
              announcing "0" says something false about a film nobody has rated yet. */}
          {score && (
            <span
              style={score.style}
              className={clsx(SCORE_SIZE, score.className)}
            >
              {movie.point}
            </span>
          )}

          {/* A season score, for a series with no entry score of its own. Off the SCORE_TEXT
              ramp on purpose: that ramp states a standing in RATED_POINTS, and season scores
              are not in that population. */}
          {seasonScore && (
            <span className={clsx(SCORE_SIZE, 'text-stone-700 dark:text-stone-300')}>
              <span className="mr-1 font-sans text-xs font-semibold">S{seasonScore.season}</span>
              {seasonScore.point}
            </span>
          )}
        </div>

        <StreamingBadges movie={movie} variant="card" />
      </div>
    </div>
  );
};

/**
 * Memoized because the grid renders up to ~185 of these and every keystroke in the search
 * box rebuilds the list. All five props are primitives or stable references (`movie` comes
 * off the module-constant partitions, `onClick` is a useCallback in App, and `staggerIndex`
 * is clamped before it is passed), so the default shallow compare is enough.
 */
export const MovieCard = React.memo(MovieCardImpl);
