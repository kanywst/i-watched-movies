import type { Movie } from './types';
import { isDropped, isSeen, isWatched, isWatching } from './partition';

/** One film of a series as listed in src/data/series.json. */
export interface SeriesFilm {
  title: string;
  /** Release year, which tells Scream (1996) from Scream (2022). */
  year: number;
  /** Entry id, only for a film whose diary title the matcher below cannot recognise. */
  id?: string;
}

export interface Series {
  name: string;
  /** In release order, including the films the diary has no entry for. */
  films: SeriesFilm[];
}

/** A film of a series with its diary entry, or null where there is none. */
export interface SeriesRow {
  title: string;
  year: number;
  movie: Movie | null;
}

export interface SeriesView {
  name: string;
  rows: SeriesRow[];
}

/** Case, punctuation, width and a "(2022)" disambiguator are not part of a film's name. */
export const normalizeTitle = (title: string): string =>
  title
    .trim()
    .replace(/\s*\(\d{4}\)$/, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

/**
 * The diary entry for a listed film. Matched by name and year at render time rather than
 * stored in the list, so a sequel filed later joins its series by itself. The year may be
 * one off, because a festival premiere and the general release often straddle New Year.
 */
export function findEntry(film: SeriesFilm, movies: Movie[]): Movie | null {
  if (film.id) return movies.find(m => m.id === film.id) ?? null;
  const name = normalizeTitle(film.title);
  let best: Movie | null = null;
  let bestGap = 2;
  for (const m of movies) {
    const gap = Math.abs(Number((m.release_date ?? '').slice(0, 4)) - film.year);
    if (gap >= bestGap) continue;
    if (![m.title, m.title_en ?? ''].some(t => t && normalizeTitle(t) === name)) continue;
    best = m;
    bestGap = gap;
  }
  return best;
}

/** Every entry that belongs to a series, by entry id. */
export function buildSeriesIndex(series: Series[], movies: Movie[]): Map<string, SeriesView> {
  const index = new Map<string, SeriesView>();
  for (const s of series) {
    const rows = s.films.map(film => {
      const movie = findEntry(film, movies);
      return { title: movie?.title.trim() ?? film.title, year: film.year, movie };
    });
    for (const { movie } of rows) if (movie) index.set(movie.id, { name: s.name, rows });
  }
  return index;
}

/** What a row says in place of a score. Null when the film has one. */
export function seriesState(movie: Movie | null): string | null {
  if (!movie) return 'Not logged';
  if (isDropped(movie)) return 'Dropped';
  if (isWatching(movie)) return 'In progress';
  if (isSeen(movie)) return 'Seen, unrated';
  if (!isWatched(movie)) return 'Watchlist';
  return movie.point > 0 ? null : 'Unrated';
}
