# Entries

Each film is one file, `movies/<slug>.md`.

## Frontmatter

```markdown
---
title: 'Title'                # the original-language title: 기생충, 無間道, Les Traducteurs
title_en: 'Parasite'         # optional, shown under the title when it differs
title_ja: 'パラサイト 半地下の家族'  # optional, the Japanese release title, same
published: true              # false = lives on the Watchlist tab instead
seen: true                   # optional, watched through but unrated: own tab, no score
watching: true               # optional, started but not finished: own tab, wins over the two above
dropped: true                # optional, started and given up on partway: own tab, wins over all three above
tags: ['Sci-fi', 'Action']
national: 'Japan'            # optional, shows a flag emoji
streaming: ['Netflix']       # optional: Netflix, Disney+, Prime Video, U-NEXT, Hulu
checked: '2026-09'           # optional, when streaming availability was last checked
cover_image: 'https://...'
release_date: '2025-01-01'
watch_date: '2026-01-12'     # leave empty for watchlist, in-progress and dropped entries
point: 9.5                   # 0..10
seasons:                     # optional, per-season records for a series
  - season: 1
    point: 7.3
    status: 'watched'          # watched | watching | dropped
    watch_date: '2026-09-06'
summary: 'Plot summary.'
summary_ja: 'あらすじ。'       # optional, shown under the JA switch
impression: 'One-liner you want pulled out as a quote.'
recommend_rank: 1            # optional, watchlist only: 1 = watch next
requested: true              # optional, a film I asked for myself; marked on the card
snooze_until: '2027-03-01'   # optional, watchlist or in progress: holds off the expiry
drop_reason: 'quit'          # optional, dropped only: quit | cut | unavailable | expired
dropped_at: '2026-12-25T19:36:07.969Z'   # stamped when it is dropped
dropped_from: 'watchlist'    # stamped with it, the list it left: watchlist | watching | seen | watched
progress_at: '2026-12-20T15:09:04.000Z'  # in progress only: when it was started, or a season last logged
added: '2026-09-23T13:07:35.977Z'  # when the entry first landed; the issue form stamps it
---

Free-form notes here.
```

Push to `main` and `pages.yml` redeploys.

## The issue form

The List dropdown picks the state: Watched, In Progress, Watchlist, Seen or Dropped. An issue for a slug that already exists updates that entry, which is also how a film moves between tabs. The form can add or change fields but not blank them (an empty field keeps the old value), and it cannot delete an entry; deletions are a plain PR.

The `movie-from-issue` workflow parses the form, writes the file, runs lint, tests and a build, opens a PR and merges it. The issue carries the state in labels: `status: queued` → `processing` → `pr-opened` → `merged`. If anything fails the issue flips to `status: failed` and gets a comment linking the run; edit the issue to retry. A batch of issues runs in parallel, and a merge that loses the race to `main` retries with backoff.

## Views

Eight tabs, each linkable through `?view=`. Filters, search, sort and the open film are kept in the query string too.

| Tab | `?view=` | Shows |
| --- | --- | --- |
| Top | `top`, or none | A podium of the top 3 by score. Ties share a step |
| Watched | `watched` | Rated films. The top 3 carry a badge, and NEW marks the 2 most recent |
| In Progress | `watching` | `watching: true`: started but not finished. No score yet |
| Watchlist | `watchlist` | `published: false`: not seen yet |
| Seen | `seen` | `seen: true`: watched through but left unrated, so it does not affect the average |
| Dropped | `dropped` | `dropped: true`: given up on, or taken off the watchlist. No score |
| History | `history` | A heatmap of the last 53 weeks, streaks and films per month |
| Stats | `stats` | Taste analysis over the rated films, a watchlist ranking by predicted score, and "Top of the diary" |

An entry has one state. `dropped` wins over `watching`, which wins over `seen`, which wins over `published`. In Progress and Dropped entries stay out of History. The feeds carry rated films only.

"Top of the diary" lists every #1 with how long it held the spot, and each change to the top 3. It replays today's scores in watch order, so a film re-scored later counts at its new score from the day it was watched.

The language switch is kept in `localStorage`, not the URL. `summary_ja` falls back to `summary`.

A film that belongs to a series lists every film of it in the detail view, each with its own score, or "Not logged". The lists are in `src/data/series.json`. Entries are matched by title and year, so a sequel logged later joins its series by itself.

## Expiry

`expire-watchlist.yml` runs daily and moves entries that sat unwatched for 60 days to Dropped, marked `expired`. The clock starts when the film was listed, or on its release date if that is later. The card counts down for the last 20 days. `snooze_until` holds an entry until the date given. The rule is in `scripts/watchlist-expiry.js`.

In Progress works the same way with 30 days, counted from when the entry was started or a season was last logged (`progress_at`), and a countdown over the last 10. An entry added by hand needs that field to expire.

An entry with a score, its own or a season's, never expires from either list, since it was watched and rated: log it as Watched instead.

A dropped entry records the list it left in `dropped_from`. The detail view shows it beside the reason and date.
