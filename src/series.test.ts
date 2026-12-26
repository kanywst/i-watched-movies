// @vitest-environment node
import { describe, expect, it } from 'vitest';
import seriesData from './data/series.json';
import { buildSeriesIndex, findEntry, normalizeTitle, seriesState, type Series } from './series';
import type { Movie } from './types';

const movie = (id: string, title: string, year: number, rest: Partial<Movie> = {}): Movie => ({
  id,
  title,
  published: true,
  tags: [],
  cover_image: '',
  release_date: `${year}-06-01`,
  watch_date: '',
  point: 8,
  content: '',
  ...rest,
});

describe('findEntry', () => {
  it('tells same-name films apart by year', () => {
    const movies = [movie('scream', 'Scream', 1996), movie('scream-2022', 'Scream (2022)', 2022)];
    expect(findEntry({ title: 'Scream', year: 2022 }, movies)?.id).toBe('scream-2022');
    expect(findEntry({ title: 'Scream', year: 1996 }, movies)?.id).toBe('scream');
  });

  it('allows a release one year off but not two', () => {
    const movies = [movie('k', 'Kingsman', 2015)];
    expect(findEntry({ title: 'Kingsman', year: 2014 }, movies)?.id).toBe('k');
    expect(findEntry({ title: 'Kingsman', year: 2013 }, movies)).toBeNull();
  });

  it('prefers the exact year over a neighbouring one, whatever the order', () => {
    const movies = [movie('near', 'Saw', 2005), movie('exact', 'Saw', 2004)];
    expect(findEntry({ title: 'Saw', year: 2004 }, movies)?.id).toBe('exact');
    expect(findEntry({ title: 'Saw', year: 2004 }, [...movies].reverse())?.id).toBe('exact');
  });

  it('matches the English title of a film kept under its original one', () => {
    const movies = [movie('o', '범죄도시', 2017, { title_en: 'The Outlaws' })];
    expect(findEntry({ title: 'The Outlaws', year: 2017 }, movies)?.id).toBe('o');
  });

  it('uses only the id when one is given', () => {
    const movies = [movie('a', 'Same', 2020), movie('b', 'Other', 1990)];
    expect(findEntry({ title: 'Same', year: 2020, id: 'b' }, movies)?.id).toBe('b');
    expect(findEntry({ title: 'Same', year: 2020, id: 'gone' }, movies)).toBeNull();
  });
});

describe('normalizeTitle', () => {
  it('ignores punctuation, width and case but keeps the words', () => {
    expect(normalizeTitle('Mission: Impossible - Fallout')).toBe(normalizeTitle('Mission: Impossible – Fallout'));
    expect(normalizeTitle('The Accountant²')).toBe(normalizeTitle('The Accountant 2'));
    expect(normalizeTitle('Saw II')).not.toBe(normalizeTitle('Saw III'));
  });
});

describe('buildSeriesIndex', () => {
  const series: Series[] = [
    { name: 'S', films: [{ title: 'One', year: 2000 }, { title: 'Two', year: 2003 }, { title: 'Three', year: 2006 }] },
  ];

  it('gives every logged film the whole series, unlogged films included', () => {
    const index = buildSeriesIndex(series, [movie('two', 'Two', 2003), movie('one', 'One', 2000), movie('x', 'X', 2003)]);
    expect([...index.keys()].sort()).toEqual(['one', 'two']);
    expect(index.get('two')?.rows.map(r => [r.title, r.movie?.id ?? null])).toEqual([
      ['One', 'one'],
      ['Two', 'two'],
      ['Three', null],
    ]);
  });
});

describe('seriesState', () => {
  it('is null only for a scored film', () => {
    expect(seriesState(movie('a', 'A', 2000))).toBeNull();
    expect(seriesState(movie('a', 'A', 2000, { point: 0 }))).toBe('Unrated');
    expect(seriesState(movie('a', 'A', 2000, { published: false, point: 0 }))).toBe('Watchlist');
    expect(seriesState(movie('a', 'A', 2000, { seen: true }))).toBe('Seen, unrated');
    expect(seriesState(movie('a', 'A', 2000, { watching: true }))).toBe('In progress');
    expect(seriesState(movie('a', 'A', 2000, { dropped: true }))).toBe('Dropped');
    expect(seriesState(null)).toBe('Not logged');
  });
});

// The list is edited by hand, so its shape is checked here. Deliberately nothing about the
// diary: a movie filed through an issue must not be able to fail on this file.
describe('series.json', () => {
  const list: Series[] = seriesData;

  it('lists at least two films per series, in release order, with none repeated', () => {
    for (const s of list) {
      expect(s.films.length, s.name).toBeGreaterThan(1);
      const years = s.films.map(f => f.year);
      expect(years, s.name).toEqual([...years].sort((a, b) => a - b));
    }
    for (const s of list) {
      const keys = s.films.map(f => `${normalizeTitle(f.title)}-${f.year}`);
      expect(new Set(keys).size, s.name).toBe(keys.length);
    }
    const names = list.map(s => s.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
