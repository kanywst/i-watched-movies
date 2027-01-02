<img src="assets/logo.png" alt="An owl in red 3D glasses holding a bucket of popcorn" width="150" align="right">

# i-watched-movies

My personal log of movies I've watched. Each entry is a markdown file in `movies/`. The site reads them at build time and is deployed to GitHub Pages.

Live: <https://kanywst.github.io/i-watched-movies/> · [RSS](https://kanywst.github.io/i-watched-movies/feed.xml)

The site has lists for watched, in progress, watchlist, seen and dropped films, a podium of the top 3, a history heatmap and a page of stats. Summaries are in English and Japanese.

## Add a movie

Open a new issue with the "Add a movie" template. A workflow writes `movies/<slug>.md`, runs the checks and merges it. An issue for a slug that already exists updates that entry.

You can also add or edit a file in `movies/` and push to `main`. [docs/entries.md](docs/entries.md) has the frontmatter fields and how the issue form works.

A film left on the watchlist for 60 days, or in progress for 30, moves to Dropped by itself, unless `snooze_until` holds it.

## Run it locally

```bash
npm install
npm run dev      # regenerates movies.json, then starts Vite
npm run check    # lint + audit + test
npm run build
```

Needs Node `>= 22.22.2`. CI pins Node 24.

## Don't forget

- The old `i-watched-movies.edgebox12.workers.dev` address redirects here, so old links and feed subscriptions keep working. The redirect is `worker/redirect.js`, deployed by Cloudflare's GitHub integration; keep it.
- Claude's PR review needs the `CLAUDE_CODE_OAUTH_TOKEN` secret and does nothing without it.

[docs/development.md](docs/development.md) covers the source files, the workflows and how to fork this for your own log.

## License

[MIT](LICENSE)
