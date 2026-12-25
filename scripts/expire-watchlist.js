// Moves watchlist entries past their expiry (scripts/watchlist-expiry.js) to Dropped, recording
// why and when. Run daily by .github/workflows/expire-watchlist.yml.
//
//   node scripts/expire-watchlist.js            list what would move, write nothing
//   node scripts/expire-watchlist.js --apply    write the files
import fs from 'fs';
import path from 'path';
import { formatFile, readExisting } from './build-movie-from-issue.js';
import { watchlistExpiry } from './watchlist-expiry.js';

function expireEntry(movie, now) {
  const due = watchlistExpiry(movie);
  if (!due || new Date(due) > now) return null;
  return {
    ...movie,
    dropped: true,
    drop_reason: 'expired',
    dropped_at: now.toISOString(),
    recommend_rank: null,
    snooze_until: '',
  };
}

export function expireWatchlist(dir, { now = new Date(), apply = false } = {}) {
  const expired = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const filePath = path.join(dir, file);
    const next = expireEntry(readExisting(filePath), now);
    if (!next) continue;
    if (apply) fs.writeFileSync(filePath, formatFile(next));
    expired.push({ slug: file.replace(/\.md$/, ''), title: next.title });
  }
  return expired;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const apply = process.argv.includes('--apply');
  const expired = expireWatchlist('movies', { apply });
  for (const { slug, title } of expired) console.log(`${slug}\t${title}`);
  console.error(`${expired.length} ${apply ? 'moved to Dropped' : 'would move to Dropped'}`);
}
