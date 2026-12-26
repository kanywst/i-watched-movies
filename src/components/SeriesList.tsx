import React, { useLayoutEffect, useRef } from 'react';
import { clsx } from 'clsx';
import type { Movie } from '../types';
import { seriesState, type SeriesView } from '../series';

interface SeriesListProps {
  series: SeriesView;
  currentId: string;
  onOpenMovie: (movie: Movie) => void;
}

/**
 * Every film of the series the open entry belongs to, each with its own score. Films the
 * diary has no entry for are listed too, so the gaps show. The list scrolls inside itself
 * past about six rows (Bond has 25) and opens on the current film.
 */
export const SeriesList: React.FC<SeriesListProps> = ({ series, currentId, onOpenMovie }) => {
  const listRef = useRef<HTMLUListElement>(null);
  const currentRef = useRef<HTMLLIElement>(null);

  // scrollTop rather than scrollIntoView, which would move the dialog as well.
  useLayoutEffect(() => {
    const list = listRef.current;
    const row = currentRef.current;
    if (!list || !row) return;
    list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, [currentId]);

  return (
    <div className="mt-5">
      <h3 className="flex items-baseline justify-between gap-3 text-xs font-semibold text-stone-500 dark:text-stone-400">
        <span>{series.name} series</span>
        <span className="font-normal tabular-nums">{series.rows.length} films</span>
      </h3>
      <ul
        ref={listRef}
        className="relative mt-2 max-h-60 overflow-y-auto custom-scrollbar border-y border-stone-200 divide-y divide-stone-200 dark:border-stone-800 dark:divide-stone-800"
      >
        {series.rows.map(({ title, year, movie }) => {
          const current = movie?.id === currentId;
          const state = seriesState(movie);
          const row = (
            <>
              <span className="w-9 shrink-0 text-xs tabular-nums text-stone-500 dark:text-stone-400">
                {year}
              </span>
              <span
                className={clsx(
                  'min-w-0 flex-1',
                  current && 'font-semibold',
                  movie
                    ? 'text-stone-900 dark:text-stone-100'
                    : 'text-stone-500 dark:text-stone-400',
                )}
              >
                {title}
              </span>
              {state === null ? (
                <span className="shrink-0 text-base font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                  {movie?.point}
                </span>
              ) : (
                <span className="shrink-0 text-xs text-stone-500 dark:text-stone-400">{state}</span>
              )}
            </>
          );
          const layout = 'flex w-full items-baseline gap-3 px-2 py-2 text-left text-sm';
          return (
            <li
              key={`${year}-${title}`}
              ref={current ? currentRef : undefined}
              aria-current={current ? 'true' : undefined}
              className={clsx(current && 'bg-stone-100 dark:bg-stone-800')}
            >
              {movie && !current ? (
                <button
                  type="button"
                  onClick={() => onOpenMovie(movie)}
                  className={clsx(
                    layout,
                    'transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-400',
                  )}
                >
                  {row}
                </button>
              ) : (
                <div className={layout}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
