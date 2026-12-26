import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, ArrowUpDown, ChevronDown, X } from 'lucide-react';
import { clsx } from 'clsx';
import type { SortKey } from '../types';

interface FilterBarProps {
  search: string;
  setSearch: (value: string) => void;
  sort: SortKey;
  setSort: (value: SortKey) => void;
  /** The sorts this list offers; `recommended` exists only on the Watchlist. */
  sortOptions: { value: SortKey; label: string }[];
  selectedTags: string[];
  toggleTag: (tag: string) => void;
  clearTags: () => void;
  allTags: string[];
}

export const FilterBar: React.FC<FilterBarProps> = ({
  search,
  setSearch,
  sort,
  setSort,
  sortOptions,
  selectedTags,
  toggleTag,
  clearTags,
  allTags,
}) => {
  const [tagQuery, setTagQuery] = useState('');
  const [tagsOpen, setTagsOpen] = useState(false);

  const visibleTags = useMemo(() => {
    if (!tagQuery) return allTags;
    const q = tagQuery.toLowerCase();
    return allTags.filter(t => t.toLowerCase().includes(q));
  }, [allTags, tagQuery]);

  return (
    <div className="flex flex-col gap-3 mb-6 sm:mb-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-stone-300 focus-within:border-stone-500 dark:border-stone-800 dark:focus-within:border-stone-600">
        {/* Search */}
        <div className="relative w-full md:w-auto md:flex-1 group">
          <Search className="absolute left-0.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-500 group-focus-within:text-stone-800 dark:text-stone-400 dark:group-focus-within:text-stone-200 transition-colors" />
          <input
            type="text"
            placeholder="Search title, tags, summary..."
            aria-label="Search movies by title, tags, summary or country"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent py-3 pl-8 pr-10 text-base sm:text-sm focus:outline-none rounded-none text-stone-800 placeholder-stone-500 dark:text-stone-200 dark:placeholder-stone-400"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full transition-colors text-stone-400 hover:text-stone-700 dark:text-stone-500 dark:hover:text-stone-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Genres. Closed by default: open, this is some twenty pills between the reader and the
            first poster. What is selected stays visible in the toggle, so collapsing it never
            hides an active filter. */}
        {allTags.length > 0 && (
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setTagsOpen(o => !o)}
              aria-expanded={tagsOpen}
              aria-controls="genre-filter"
              className="flex items-center gap-1.5 py-3 text-sm transition-colors text-stone-700 hover:text-stone-950 dark:text-stone-300 dark:hover:text-stone-200"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {selectedTags.length > 0 ? selectedTags.join(', ') : 'All genres'}
              </span>
              <ChevronDown className={clsx('h-3.5 w-3.5 transition-transform', tagsOpen && 'rotate-180')} />
            </button>
            {selectedTags.length > 0 && (
              <button
                onClick={clearTags}
                className="text-sm transition-colors flex items-center gap-1 text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
              >
                <X className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}

        {/* Sort */}
        <div className="relative ml-auto md:ml-0 group">
          <ArrowUpDown className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-500 group-focus-within:text-stone-800 dark:text-stone-400 dark:group-focus-within:text-stone-200 transition-colors" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Sort movies"
            className="[field-sizing:content] bg-transparent py-3 pl-6 pr-6 text-sm appearance-none cursor-pointer rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 text-stone-800 dark:text-stone-200"
          >
            {sortOptions.map(({ value, label }) => (
              <option key={value} value={value} className="bg-white dark:bg-dark-bg">{label}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-500 dark:text-stone-400" />
        </div>
      </div>

      {allTags.length > 0 && tagsOpen && (
        <div id="genre-filter" className="flex flex-col gap-3">
          <input
            type="text"
            value={tagQuery}
            onChange={(e) => setTagQuery(e.target.value)}
            placeholder={`Search ${allTags.length} genres...`}
            aria-label="Search genres"
            className="min-w-[160px] max-w-xs bg-transparent border-b py-1.5 px-2 text-xs focus:outline-none transition-colors rounded-none border-stone-300 text-stone-800 placeholder-stone-500 focus:border-stone-500 dark:border-stone-700 dark:text-stone-200 dark:placeholder-stone-400"
          />
          <div className="flex flex-wrap gap-2">
            {visibleTags.map((tag) => (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                aria-pressed={selectedTags.includes(tag)}
                className={clsx(
                  'px-3 py-1 text-xs transition-colors border rounded-full',
                  selectedTags.includes(tag)
                    ? 'font-medium bg-stone-900 border-stone-900 text-stone-50 dark:bg-stone-100 dark:border-stone-100 dark:text-stone-900'
                    : 'bg-transparent border-stone-300 text-stone-600 hover:border-stone-400 hover:text-stone-900 dark:border-stone-700 dark:text-stone-300 dark:hover:border-stone-500 dark:hover:text-stone-300',
                )}
              >
                {tag}
              </button>
            ))}
            {visibleTags.length === 0 && (
              <span className="text-xs text-stone-500 dark:text-stone-600">
                No genre matches &ldquo;{tagQuery}&rdquo;
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
