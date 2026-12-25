// @vitest-environment node
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { buildMovie, formatFile, mergeMovie, parseIssueBody, readExisting } from './build-movie-from-issue.js';
import { expireWatchlist } from './expire-watchlist.js';
import { parseMovie } from './parse-movie.js';
import { normalizeDropReason, watchlistExpiry } from './watchlist-expiry.js';

const listed = { added: '2026-01-01T00:00:00.000Z', release_date: '2020-01-01' };
const DUE = '2026-03-02T00:00:00.000Z';

describe('watchlistExpiry', () => {
  it('counts 60 days from the day the entry was added', () => {
    expect(watchlistExpiry(listed)).toBe(DUE);
  });

  it('expires a requested entry like any other', () => {
    expect(watchlistExpiry({ ...listed, requested: true })).toBe(DUE);
  });

  it('never expires an entry off the watchlist', () => {
    for (const flag of ['published', 'seen', 'watching', 'dropped']) {
      expect(watchlistExpiry({ ...listed, [flag]: true })).toBeNull();
    }
  });

  it('has nothing to count from without a listing date', () => {
    expect(watchlistExpiry({ release_date: '2020-01-01' })).toBeNull();
    expect(watchlistExpiry({ added: 'nonsense' })).toBeNull();
  });

  it('starts at release for a film that was not out when it was listed', () => {
    expect(watchlistExpiry({ ...listed, release_date: '2026-02-01' })).toBe('2026-04-02T00:00:00.000Z');
  });

  it('counts from listed_at when the entry came back to the watchlist', () => {
    expect(watchlistExpiry({ ...listed, listed_at: '2026-02-01T00:00:00.000Z' })).toBe('2026-04-02T00:00:00.000Z');
  });

  it('lets a snooze push the date later but never earlier', () => {
    expect(watchlistExpiry({ ...listed, snooze_until: '2026-06-01' })).toBe('2026-06-01T00:00:00.000Z');
    expect(watchlistExpiry({ ...listed, snooze_until: '2026-01-15' })).toBe(DUE);
  });
});

describe('normalizeDropReason', () => {
  it('keeps the known reasons and blanks anything else', () => {
    expect(normalizeDropReason(' Expired ')).toBe('expired');
    expect(normalizeDropReason('boring')).toBe('');
    expect(normalizeDropReason(undefined)).toBe('');
  });
});

describe('parseMovie', () => {
  const fm = (extra) =>
    parseMovie(`---\ntitle: 'T'\npublished: false\nadded: '2026-01-01T00:00:00Z'\n${extra}\n---\n`, 't');

  it('bakes expires_at in, honouring the stored snooze and listing dates', () => {
    expect(fm('').expires_at).toBe(DUE);
    expect(fm("snooze_until: '2026-06-01'").expires_at).toBe('2026-06-01T00:00:00.000Z');
    expect(fm("listed_at: '2026-02-01T00:00:00Z'").expires_at).toBe('2026-04-02T00:00:00.000Z');
    expect(fm('requested: true').expires_at).toBe(DUE);
  });

  it('reads the drop fields only on a dropped entry', () => {
    const fields = "drop_reason: 'expired'\ndropped_at: '2026-03-02T00:00:00Z'";
    expect(fm(`dropped: true\n${fields}`)).toMatchObject({ drop_reason: 'expired', dropped_at: DUE });
    expect(fm(fields)).toMatchObject({ drop_reason: '', dropped_at: null });
  });
});

describe('expireWatchlist', () => {
  const setup = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'expire-'));
    const write = (slug, extra) =>
      fs.writeFileSync(
        path.join(dir, `${slug}.md`),
        `---\ntitle: '${slug}'\npublished: false\nadded: '2026-01-01T00:00:00.000Z'\n${extra}---\n\nBody\n`,
      );
    write('stale', "recommend_rank: 3\nsnooze_until: '2026-01-20'\n");
    write('asked-for', 'requested: true\n');
    write('snoozed', "snooze_until: '2026-06-01'\n");
    write('already', 'dropped: true\n');
    return dir;
  };
  const read = (dir, slug) => fs.readFileSync(path.join(dir, `${slug}.md`), 'utf8');

  it('drops only what is due, with the reason and date', () => {
    const dir = setup();
    const others = () => ['snoozed', 'already'].map((s) => read(dir, s));
    const before = others();
    const now = new Date('2026-03-03T00:00:00.000Z');
    expect(expireWatchlist(dir, { now, apply: true }).map((e) => e.slug)).toEqual(['asked-for', 'stale']);
    expect(read(dir, 'asked-for')).toContain('requested: true');
    const out = read(dir, 'stale');
    expect(out).toContain("dropped: true\ndrop_reason: 'expired'\ndropped_at: '2026-03-03T00:00:00.000Z'\n");
    expect(out).toContain("added: '2026-01-01T00:00:00.000Z'");
    expect(out).toContain('Body');
    expect(out).not.toMatch(/recommend_rank|snooze_until/);
    expect(others()).toEqual(before);
    // A second run finds nothing left to do.
    expect(expireWatchlist(dir, { now, apply: true })).toEqual([]);
  });

  it('is not due the moment before', () => {
    expect(expireWatchlist(setup(), { now: new Date('2026-03-01T23:59:59.000Z') })).toEqual([]);
  });

  it('writes nothing without apply', () => {
    const dir = setup();
    const before = read(dir, 'stale');
    expect(expireWatchlist(dir, { now: new Date(DUE) }).map((e) => e.slug)).toEqual(['asked-for', 'stale']);
    expect(read(dir, 'stale')).toBe(before);
  });
});

describe('mergeMovie and the watchlist clock', () => {
  const now = new Date('2026-05-01T00:00:00.000Z');
  const file = (list, extra = '') =>
    buildMovie(parseIssueBody(`### Title\n\nZzz Clock\n\n### List\n\n${list}\n${extra}`), { now }).movie;
  const onList = { title: 'Zzz Clock', published: false, tags: [], streaming: [], added: listed.added };
  const gone = { ...onList, dropped: true, drop_reason: 'expired', dropped_at: DUE };

  it('stamps the drop date and reason when an entry is dropped', () => {
    expect(mergeMovie(onList, file('Dropped', '\n### Drop reason\n\nquit\n'))).toMatchObject({
      drop_reason: 'quit',
      dropped_at: now.toISOString(),
    });
  });

  it('keeps the first drop date and reason on a later edit, blank ones included', () => {
    expect(mergeMovie(gone, file('Dropped'))).toMatchObject({ drop_reason: 'expired', dropped_at: DUE });
    expect(mergeMovie({ ...onList, dropped: true }, file('Dropped')).dropped_at).toBe('');
  });

  it('starts a new clock when an entry returns to the watchlist, keeping added', () => {
    expect(mergeMovie({ ...gone, snooze_until: '2026-09-01' }, file('Watchlist'))).toMatchObject({
      added: listed.added,
      listed_at: now.toISOString(),
      drop_reason: '',
      dropped_at: '',
      snooze_until: '',
    });
  });

  it('leaves the clock and snooze alone on any other watchlist edit', () => {
    const kept = mergeMovie({ ...onList, snooze_until: '2026-07-01' }, file('Watchlist'));
    expect(kept).toMatchObject({ listed_at: '', snooze_until: '2026-07-01' });
    const moved = mergeMovie(onList, file('Watchlist', '\n### Snooze until\n\n2026-08-01\n'));
    expect(moved.snooze_until).toBe('2026-08-01');
  });

  it('round-trips the fields through the file', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'clock-')), 'x.md');
    const trip = (m) => {
      fs.writeFileSync(f, formatFile(m));
      return readExisting(f);
    };
    expect(trip(mergeMovie(gone, file('Dropped')))).toMatchObject({ drop_reason: 'expired', dropped_at: DUE });
    const back = mergeMovie(gone, file('Watchlist', '\n### Snooze until\n\n2026-08-01\n'));
    expect(trip(back)).toMatchObject({ listed_at: now.toISOString(), snooze_until: '2026-08-01' });
  });
});
