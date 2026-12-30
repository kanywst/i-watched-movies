# Development

React 19, Vite 8, Tailwind 4, TypeScript 6, Vitest 5. Animation uses the View Transitions API, with no JS animation library.

Node `>= 22.22.2` is needed because of jsdom; on Node 20 every test worker fails to start.

## What's where

- `scripts/generate-movies.js`: walks `movies/`, writes `src/data/movies.json`, also writes `public/feed.xml`, `public/collection.jsonld`, `public/sitemap.xml` and one page per entry under `public/m/<id>/`
- `scripts/parse-movie.js`: frontmatter to `Movie` object (point coerced to number, dates to ISO)
- `scripts/build-feeds.js`: RSS + JSON-LD builders (covered by tests)
- `scripts/build-pages.js`: the per-entry pages (the link the modal's share button hands out, which unfurls as the film rather than the site) and the sitemap
- `scripts/watchlist-expiry.js`, `scripts/expire-watchlist.js`: the expiry rule for the watchlist and In Progress, and the script that applies it
- `scripts/og-card.html`: source of `public/og.jpg`, the site-wide share card
- `src/App.tsx`: view toggle, filter/sort/tag state mirrored to the URL
- `src/components/MovieCard.tsx`, `MovieDetailModal.tsx`: the grid card and the detail view. Modal hand-off uses the View Transitions API
- `src/activity.ts` + `src/components/ActivityHeatmap.tsx`: the History heatmap, streaks and monthly bars
- `src/taste.ts` + `src/components/TastePanel.tsx`: the Stats view. Affinities, scoring habits and the watchlist ranking, all pure functions over the rated films
- `src/podium.ts` + `src/components/Podium.tsx`: the Top podium and its tie handling
- `src/rankHistory.ts` + `src/components/RankHistory.tsx`: the "Top of the diary" history in Stats
- `src/partition.ts`: splits entries into the five mutually exclusive states (dropped beats watching beats seen beats published)
- `src/recommendOrder.ts`: the watchlist's default order, hand-set ranks first and then the predicted score
- `src/scoreBand.ts`: score bands by percentile of the rated films, which drive the card chip and the modal's score colour
- `src/seasons.ts`: per-season records and the one season score a card shows for an unrated series
- `src/sortMovies.ts`, `src/stats.ts`, `src/views.ts`, `src/useUrlState.ts`, `src/useLanguage.ts`, `src/useTheme.ts`, `src/useDocumentMetadata.ts`: small utilities and hooks, each tested
- `src/constants.ts`: the tunables (rank/NEW limits, score band cuts, country flags, sort options, streaming services, the taste-analysis thresholds)

Tests cover pure logic only, one file per module (`src/*.test.ts`, `scripts/*.test.js`). No component or E2E tests.

## Workflows

- `ci.yml`: lint + Markdown lint + test + audit + build, plus actionlint over the workflows, on every PR and every push to `main`. The audit runs `--audit-level=high --omit=dev`, so a vulnerability that ships in the bundle fails the build while a build-time-only one does not. Every action is pinned to a commit SHA, which Dependabot keeps current
- `claude-code-review.yml`: Claude reviews every non-bot PR. Advisory, never a merge gate. Authenticates with `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`, so it runs on the subscription rather than on API credit) and no-ops while that secret is unset. The action refuses to run when the PR changes this workflow file, so a PR that edits it cannot test it
- `pages.yml`: lints, tests, builds and deploys to GitHub Pages on every push to `main`. Also dispatched by `movie-from-issue.yml` after each merge, because a merge made with `GITHUB_TOKEN` starts no push run
- `movie-from-issue.yml`: turns "Add a movie" issues into PRs and squash-merges them in the same job, then dispatches `pages.yml`. Mirrors progress into `status:*` labels
- `expire-watchlist.yml`: moves stale watchlist and In Progress entries to Dropped, daily
- `sync-labels.yml`: pushes `.github/labels.yml` to the repo's actual labels. Runs on changes to that file or via manual dispatch
- `dependabot-auto-merge.yml`: auto-merges npm Dependabot PRs after CI. GitHub Actions PRs need manual merge (token can't grant `workflows` scope)
- `scorecard.yml`: OpenSSF Scorecard, weekly

## Forking this for your own log

1. Use as template / fork
2. `src/config.ts`: set `USER_NAME` to your GitHub handle
3. `index.html`: replace the `og:*` / `twitter:*` / canonical URLs, and redraw `public/og.jpg` from `scripts/og-card.html`
4. `scripts/build-feeds.js`: update `SITE_URL`, `SITE_NAME`, `SITE_DESC`; `scripts/build-pages.js`: update `AUTHOR` and `AUTHOR_URL` (the byline and Review author on every entry page)
5. Replace the contents of `movies/` with your own
6. Settings > Pages > Source: GitHub Actions. `pages.yml` deploys from there
7. `wrangler.jsonc` and `worker/` only exist to redirect the old Cloudflare host; delete them
