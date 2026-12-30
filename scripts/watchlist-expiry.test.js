// @vitest-environment node
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { buildMovie, formatFile, mergeMovie, parseIssueBody, readExisting } from './build-movie-from-issue.js';
import { expireEntries } from './expire-watchlist.js';
import { parseMovie } from './parse-movie.js';
import { entryExpiry, entryState, normalizeDropOrigin, normalizeDropReason } from './watchlist-expiry.js';

const listed = { added: '2026-01-01T00:00:00.000Z', release_date: '2020-01-01' };
const DUE = '2026-03-02T00:00:00.000Z';

describe('entryExpiry', () => {
  it('counts 60 days from the day the entry was added', () => {
    expect(entryExpiry(listed)).toBe(DUE);
  });

  it('expires a requested entry like any other', () => {
    expect(entryExpiry({ ...listed, requested: true })).toBe(DUE);
  });

  it('never expires an entry off the watchlist and In Progress', () => {
    for (const flag of ['published', 'seen', 'dropped']) {
      expect(entryExpiry({ ...listed, [flag]: true })).toBeNull();
    }
  });

  it('has nothing to count from without a listing date', () => {
    expect(entryExpiry({ release_date: '2020-01-01' })).toBeNull();
    expect(entryExpiry({ added: 'nonsense' })).toBeNull();
  });

  it('starts at release for a film that was not out when it was listed', () => {
    expect(entryExpiry({ ...listed, release_date: '2026-02-01' })).toBe('2026-04-02T00:00:00.000Z');
  });

  it('counts from listed_at when the entry came back to the watchlist', () => {
    expect(entryExpiry({ ...listed, listed_at: '2026-02-01T00:00:00.000Z' })).toBe('2026-04-02T00:00:00.000Z');
  });

  it('lets a snooze push the date later but never earlier', () => {
    expect(entryExpiry({ ...listed, snooze_until: '2026-06-01' })).toBe('2026-06-01T00:00:00.000Z');
    expect(entryExpiry({ ...listed, snooze_until: '2026-01-15' })).toBe(DUE);
  });
});

describe('entryExpiry in progress', () => {
  const started = { ...listed, watching: true, progress_at: '2026-02-01T00:00:00.000Z' };

  it('counts 30 days from progress_at, not from the listing', () => {
    expect(entryExpiry(started)).toBe('2026-03-03T00:00:00.000Z');
    expect(entryExpiry({ ...started, progress_at: '' })).toBeNull();
  });

  it('honours release and snooze', () => {
    expect(entryExpiry({ ...started, release_date: '2026-02-11' })).toBe('2026-03-13T00:00:00.000Z');
    expect(entryExpiry({ ...started, snooze_until: '2026-06-01' })).toBe('2026-06-01T00:00:00.000Z');
  });

  it('exempts a series with a scored season, a zero included, but not an unscored one', () => {
    const season = (point) => ({ ...started, seasons: [{ season: 1, point, status: 'watched' }] });
    expect(entryExpiry(season(7.1))).toBeNull();
    expect(entryExpiry(season(0))).toBeNull();
    expect(entryExpiry(season(null))).toBe('2026-03-03T00:00:00.000Z');
  });
});

describe('entryExpiry on a rated entry', () => {
  const clocks = { ...listed, progress_at: '2026-02-01T00:00:00.000Z' };

  it('never drops one, on either list', () => {
    for (const watching of [true, false]) {
      expect(entryExpiry({ ...clocks, watching, point: 7.2 })).toBeNull();
      expect(entryExpiry({ ...clocks, watching, seasons: [{ season: 1, point: 7 }] })).toBeNull();
      expect(entryExpiry({ ...clocks, watching, point: 0 })).not.toBeNull();
    }
  });
});

describe('entryState', () => {
  it('follows the precedence of partitionMovies', () => {
    const all = { dropped: true, watching: true, seen: true, published: true };
    expect(entryState(all)).toBe('dropped');
    expect(entryState({ ...all, dropped: false })).toBe('watching');
    expect(entryState({ seen: true, published: true })).toBe('seen');
    expect(entryState({ published: true })).toBe('watched');
    expect(entryState({})).toBe('watchlist');
  });
});

describe('normalizeDropOrigin', () => {
  it('keeps the known lists and blanks anything else', () => {
    expect(normalizeDropOrigin(' Watching ')).toBe('watching');
    expect(normalizeDropOrigin('dropped')).toBe('');
    expect(normalizeDropOrigin(undefined)).toBe('');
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

  it('bakes in the In Progress expiry', () => {
    expect(fm("watching: true\nprogress_at: '2026-02-01T00:00:00Z'").expires_at).toBe('2026-03-03T00:00:00.000Z');
  });

  it('reads the drop fields only on a dropped entry', () => {
    const fields = "drop_reason: 'expired'\ndropped_at: '2026-03-02T00:00:00Z'\ndropped_from: 'watching'";
    expect(fm(`dropped: true\n${fields}`)).toMatchObject({ drop_reason: 'expired', dropped_at: DUE, dropped_from: 'watching' });
    expect(fm(fields)).toMatchObject({ drop_reason: '', dropped_at: null, dropped_from: '' });
  });
});

describe('expireEntries', () => {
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
    expect(expireEntries(dir, { now, apply: true }).map((e) => e.slug)).toEqual(['asked-for', 'stale']);
    expect(read(dir, 'asked-for')).toContain('requested: true');
    const out = read(dir, 'stale');
    expect(out).toContain("dropped: true\ndrop_reason: 'expired'\ndropped_at: '2026-03-03T00:00:00.000Z'\ndropped_from: 'watchlist'\n");
    expect(out).toContain("added: '2026-01-01T00:00:00.000Z'");
    expect(out).toContain('Body');
    expect(out).not.toMatch(/recommend_rank|snooze_until/);
    expect(others()).toEqual(before);
    // A second run finds nothing left to do.
    expect(expireEntries(dir, { now, apply: true })).toEqual([]);
  });

  it('drops a stale In Progress entry, recording that it had been started', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'expire-'));
    const write = (slug, at) =>
      fs.writeFileSync(
        path.join(dir, `${slug}.md`),
        `---\ntitle: '${slug}'\npublished: false\nwatching: true\nprogress_at: '${at}'\nseasons:\n  - season: 1\n    status: 'watching'\nadded: '2025-01-01T00:00:00.000Z'\n---\n`,
      );
    write('stalled', '2026-01-01T00:00:00.000Z');
    write('current', '2026-02-20T00:00:00.000Z');
    const now = new Date('2026-03-01T00:00:00.000Z');
    expect(expireEntries(dir, { now, apply: true })).toEqual([{ slug: 'stalled', title: 'stalled', from: 'watching' }]);
    const out = read(dir, 'stalled');
    expect(out).toContain("dropped: true\ndrop_reason: 'expired'");
    expect(out).toContain("dropped_from: 'watching'");
    expect(out).toContain("status: 'dropped'");
    expect(out).not.toMatch(/^(watching|progress_at):/m);
  });

  it('is not due the moment before', () => {
    expect(expireEntries(setup(), { now: new Date('2026-03-01T23:59:59.000Z') })).toEqual([]);
  });

  it('writes nothing without apply', () => {
    const dir = setup();
    const before = read(dir, 'stale');
    expect(expireEntries(dir, { now: new Date(DUE) }).map((e) => e.slug)).toEqual(['asked-for', 'stale']);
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

  const started = { ...onList, watching: true, progress_at: '2026-04-01T00:00:00.000Z' };

  it('records the list an entry was dropped from, once', () => {
    const from = (existing) => mergeMovie(existing, file('Dropped')).dropped_from;
    expect(from(onList)).toBe('watchlist');
    expect(from(started)).toBe('watching');
    expect(from({ ...onList, seen: true })).toBe('seen');
    expect(from({ ...onList, published: true })).toBe('watched');
    expect(from({ ...gone, dropped_from: 'watching' })).toBe('watching');
    expect(from(gone)).toBe('');
    expect(mergeMovie({ ...gone, dropped_from: 'watching' }, file('Watched')).dropped_from).toBe('');
  });

  it('closes a season in progress when the entry is dropped by hand', () => {
    const seasons = [{ season: 1, point: null, status: 'watching', watch_date: '' }];
    const status = (list) => mergeMovie({ ...started, seasons }, file(list)).seasons[0].status;
    expect(status('Dropped')).toBe('dropped');
    expect(status('In Progress')).toBe('watching');
  });

  it('writes the clock fields where an expiry commit would conflict with them', () => {
    const lines = formatFile({ ...started, snooze_until: '2026-08-01' }).split('\n');
    const at = lines.indexOf('watching: true');
    expect(lines.slice(at + 1, at + 3).map((l) => l.split(':')[0])).toEqual(['snooze_until', 'progress_at']);
  });

  it('starts the In Progress clock on entry and clears it on the way out', () => {
    expect(file('In Progress').progress_at).toBe(now.toISOString());
    const stale = { ...onList, progress_at: '2026-04-01T00:00:00.000Z', snooze_until: '2026-09-01' };
    for (const existing of [stale, gone]) {
      expect(mergeMovie(existing, file('In Progress'))).toMatchObject({
        progress_at: now.toISOString(),
        snooze_until: '',
      });
    }
    expect(mergeMovie(started, file('Watched')).progress_at).toBe('');
  });

  it('restarts the In Progress clock only when a season changes', () => {
    const s1 = { season: 1, point: null, status: 'watched', watch_date: '' };
    const at = (existing, extra) => mergeMovie(existing, file('In Progress', extra)).progress_at;
    expect(at({ ...started, seasons: [s1] }, '')).toBe(started.progress_at);
    expect(at({ ...started, seasons: [s1] }, '\n### Seasons\n\n1 watched\n')).toBe(started.progress_at);
    expect(at({ ...started, seasons: [s1] }, '\n### Seasons\n\n2 watched\n')).toBe(now.toISOString());
    expect(at({ ...started, progress_at: '' }, '')).toBe(now.toISOString());
  });

  it('keeps a snooze on In Progress', () => {
    const snoozed = mergeMovie(started, file('In Progress', '\n### Snooze until\n\n2026-08-01\n'));
    expect(snoozed.snooze_until).toBe('2026-08-01');
    expect(mergeMovie(snoozed, file('In Progress')).snooze_until).toBe('2026-08-01');
  });

  it('round-trips the fields through the file', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'clock-')), 'x.md');
    const trip = (m) => {
      fs.writeFileSync(f, formatFile(m));
      return readExisting(f);
    };
    expect(trip(mergeMovie(gone, file('Dropped')))).toMatchObject({ drop_reason: 'expired', dropped_at: DUE });
    expect(trip({ ...gone, dropped_from: 'watching' }).dropped_from).toBe('watching');
    expect(trip(mergeMovie(started, file('In Progress'))).progress_at).toBe(started.progress_at);
    const back = mergeMovie(gone, file('Watchlist', '\n### Snooze until\n\n2026-08-01\n'));
    expect(trip(back)).toMatchObject({ listed_at: now.toISOString(), snooze_until: '2026-08-01' });
  });
});
