import type { Language, SortKey } from './types';
import netflixLogo from './assets/streaming/netflix.svg';
import disneyPlusLogo from './assets/streaming/disneyplus.svg';
import primeVideoLogo from './assets/streaming/primevideo.svg';
import uNextLogo from './assets/streaming/unext.svg';
import huluLogo from './assets/streaming/hulu.svg';

export const RANK_LIMIT = 3;
export const NEW_LIMIT = 2;
// A card starts counting down this many days before it expires: the last third of the time it
// gets on either list. The expiries are in scripts/watchlist-expiry.js.
export const EXPIRY_WARNING_DAYS = { watchlist: 20, watching: 10 };
// Inside this many days the countdown takes the accent.
export const EXPIRY_URGENT_DAYS = 7;
// How many tied films a podium step names before folding the rest into "and N more", from
// the `sm` breakpoint up (a phone gets the count only). Two ran to three lines under a 144px
// flank step on 2026-09-23.
export const PODIUM_TIED_NAMES = 2;

// Posters tiled behind the masthead, highest-rated first. Eight fills the band at desktop
// width while each tile still reads as a poster; below `sm` they are ~40px and are texture.
export const MASTHEAD_POSTER_COUNT = 8;

// Card grid entrance stagger (`.card-enter` in src/index.css) is 50ms per card index, so
// uncapped the last card of a grid of N starts N * 50ms after the grid appears and, because
// the animation is `both`-filled, sits invisible until it does. That was 9.2s when the
// watchlist held 185; the largest grid is Watched at 63 on 2026-09-23, still 3.2s.
// Past the first screenful the stagger is not perceptible anyway, so the index feeding the
// delay is clamped here rather than the list being kept short: 11 gives a 550ms tail, about
// two full rows on the widest layout, whatever the list grows to.
export const MAX_STAGGER_INDEX = 11;

// How long a filter/search change waits before it is mirrored to the query string
// (src/useUrlState.ts). Long enough to collapse a burst of typing into one history write,
// short enough that the URL is shareable as soon as the user stops.
export const URL_SYNC_DEBOUNCE_MS = 150;

// Activity heatmap. GitHub buckets non-zero days into relative quartiles, which is
// unstable for a sparse movie diary (0-3 films/day), so we use fixed absolute cutoffs:
// the minimum film count that reaches level 1..4. `4+` films all land on level 4.
export const ACTIVITY_LEVEL_THRESHOLDS = [1, 2, 3, 4];
// Columns in the trailing-year grid (53 weeks is the GitHub-recognisable width).
export const ACTIVITY_WEEKS = 53;

// Taste analysis (src/taste.ts).
// An affinity built on one film is noise, so anything below MIN_AFFINITY_SAMPLE is shown
// but never used to call a genre a favourite. AFFINITY_PRIOR shrinks a small sample back
// toward the personal baseline when predicting a score: weight = count / (count + prior),
// so a 2-film genre only carries 40% of its measured delta while a 15-film one carries 83%.
export const MIN_AFFINITY_SAMPLE = 2;
export const AFFINITY_PRIOR = 3;
// National is a weaker signal than genre, so it moves a prediction by half as much.
export const COUNTRY_AFFINITY_WEIGHT = 0.5;
// Score histogram bucket width, and the band (± this) counted as "at the baseline".
export const SCORE_BUCKET_STEP = 0.5;
// A rating this many standard deviations from the mean is called out as an outlier.
export const OUTLIER_SIGMA = 2;
export const RECOMMENDATION_LIMIT = 12;
export const REASON_LIMIT = 2;
// A film watched within this many days of release counts as caught on release.
export const NEW_RELEASE_WINDOW_DAYS = 90;
// Below this many rated films, an early-half vs late-half average says nothing.
export const MIN_DRIFT_SAMPLE = 6;
// Below this many rated films, the leave-one-out check on predictions is one fold's noise.
export const MIN_BACKTEST_SAMPLE = 10;

// Score bands (src/scoreBand.ts), as percentile cuts within the diary's own ratings rather
// than fixed points on the 0-10 scale. src/scoreBand.ts has the reason; the short version is
// that the middle half of the diary sits inside a single point, so absolute cuts would put
// almost every card in one band. These four were chosen against the shape the diary had on
// 2026-09-12, where they fell at <7.2 / 7.2-7.9 / 8.0-8.4 / 8.5+ and split 56 rated films
// 13 / 21 / 13 / 9, keeping the loudest treatment rare enough to mean something. Both the
// boundaries and that split move with every film added, which is the intent: the cuts are
// percentiles so that they retune themselves.
export const SCORE_BAND_CUTS = { top: 0.85, high: 0.6, mid: 0.25 } as const;

// Keyed by the value written to a movie's `national` frontmatter. A country with no entry
// here renders no flag, so the list only has to cover what the diary actually holds plus
// the production countries the watchlist is reaching into.
export const COUNTRY_FLAGS: Record<string, string> = {
  Japan: '🇯🇵',
  USA: '🇺🇸',
  UK: '🇬🇧',
  France: '🇫🇷',
  Korea: '🇰🇷',
  China: '🇨🇳',
  'Hong Kong': '🇭🇰',
  Taiwan: '🇹🇼',
  India: '🇮🇳',
  Thailand: '🇹🇭',
  Indonesia: '🇮🇩',
  Philippines: '🇵🇭',
  Vietnam: '🇻🇳',
  Germany: '🇩🇪',
  Austria: '🇦🇹',
  Spain: '🇪🇸',
  Italy: '🇮🇹',
  Ireland: '🇮🇪',
  Netherlands: '🇳🇱',
  Belgium: '🇧🇪',
  Sweden: '🇸🇪',
  Norway: '🇳🇴',
  Denmark: '🇩🇰',
  Finland: '🇫🇮',
  Iceland: '🇮🇸',
  Poland: '🇵🇱',
  Turkey: '🇹🇷',
  Iran: '🇮🇷',
  Israel: '🇮🇱',
  Canada: '🇨🇦',
  Mexico: '🇲🇽',
  Brazil: '🇧🇷',
  Argentina: '🇦🇷',
  Chile: '🇨🇱',
  Australia: '🇦🇺',
  'New Zealand': '🇳🇿',
};

// Streaming badges shown on watchlist entries. Keyed by the value written to a movie's
// `streaming` frontmatter. Like COUNTRY_FLAGS, a service with no entry here renders no
// badge. Each badge is a solid brand-colour pill; `logo`, when present, is a bundled SVG
// repainted to a flat white silhouette at render time (so the source colours never fight
// the pill and it reads identically in light and dark), otherwise the label is white text.
// `search`, when present, is a verified per-service search URL; services without a
// crawlable search page (e.g. Disney+, whose search is an auth-gated SPA route) fall back
// to justWatchSearchUrl so every badge still links somewhere current.
export interface StreamingService {
  label: string;
  // Solid pill background; white content is chosen to stay legible on it.
  brandBg: string;
  // Bundled SVG logo, repainted to white at render time (brightness(0) invert(1)).
  logo?: string;
  search?: (title: string) => string;
}

export const STREAMING_SERVICES: Record<string, StreamingService> = {
  Netflix: {
    label: 'Netflix',
    brandBg: '#E50914',
    logo: netflixLogo,
    search: (t) => `https://www.netflix.com/search?q=${encodeURIComponent(t)}`,
  },
  'Disney+': {
    label: 'Disney+',
    brandBg: '#113CCF',
    logo: disneyPlusLogo,
  },
  'Prime Video': {
    label: 'Prime Video',
    brandBg: '#146EB4',
    logo: primeVideoLogo,
    search: (t) => `https://www.amazon.co.jp/s?k=${encodeURIComponent(t)}&i=prime-instant-video`,
  },
  'U-NEXT': {
    label: 'U-NEXT',
    brandBg: '#000000',
    logo: uNextLogo,
  },
  Hulu: {
    label: 'Hulu',
    brandBg: '#00778B',
    logo: huluLogo,
  },
};

// JustWatch JP search for a title: always current, region-correct, and the fallback link
// for both unmapped services and the "re-check availability" affordance.
export function justWatchSearchUrl(title: string): string {
  return `https://www.justwatch.com/jp/検索?q=${encodeURIComponent(title)}`;
}

// The summary language switch in the masthead. `label` is what the segment reads; `title`
// is the hover/aria wording, in the language the segment selects.
export const LANGUAGE_OPTIONS: { value: Language; label: string; title: string }[] = [
  { value: 'en', label: 'EN', title: 'Summaries in English' },
  { value: 'ja', label: 'JA', title: '概要を日本語で表示' },
];

// `recommended` is the watchlist's own order (src/recommendOrder.ts) and means nothing on
// the other lists, so App offers it only where the grid shows the watchlist.
export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'dropped_desc', label: 'Dropped (Newest)' },
  { value: 'watch_date_desc', label: 'Watch Date (Newest)' },
  { value: 'watch_date_asc', label: 'Watch Date (Oldest)' },
  { value: 'added_desc', label: 'Added (Newest)' },
  { value: 'added_asc', label: 'Added (Oldest)' },
  { value: 'point_desc', label: 'Score (High to Low)' },
  { value: 'point_asc', label: 'Score (Low to High)' },
  { value: 'release_date_desc', label: 'Release Date (Newest)' },
  { value: 'release_date_asc', label: 'Release Date (Oldest)' },
];

// An entry's static page (scripts/build-pages.js writes one per movie at m/<id>/). This is
// the link to hand out rather than the app's `?selected=` URL: the host serves the same
// <head> for every query string, so only the page unfurls as the film on X, Slack or LINE.
// Resolved against the document rather than a hard-coded site URL, so it is right on the
// live site, a preview deploy and the dev server alike (vite.config.ts serves m/<id>/ there).
export function moviePageUrl(id: string, base: string): string {
  return new URL(`m/${encodeURIComponent(id)}/`, base).href;
}
