// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DROP_ORIGIN_LABEL, DROP_REASON_LABEL, daysToExpiry, dropBadge, expiryLabel } from './expiry';
import type { Movie } from './types';

const due = (expires_at: string | null) => ({ expires_at }) as Movie;
const now = new Date('2026-03-01T12:00:00.000Z');

describe('daysToExpiry', () => {
  it('counts down inside the 20 day window and is silent outside it', () => {
    expect(daysToExpiry(due('2026-03-21T12:00:00.000Z'), now)).toBe(20);
    expect(daysToExpiry(due('2026-03-21T12:00:01.000Z'), now)).toBeNull();
    expect(daysToExpiry(due('2026-03-02T00:00:00.000Z'), now)).toBe(1);
  });

  it('warns for 10 days in progress', () => {
    const watching = (expires_at: string) => ({ expires_at, watching: true }) as Movie;
    expect(daysToExpiry(watching('2026-03-11T12:00:00.000Z'), now)).toBe(10);
    expect(daysToExpiry(watching('2026-03-11T12:00:01.000Z'), now)).toBeNull();
  });

  it('stays at zero once overdue', () => {
    expect(daysToExpiry(due('2026-02-01T00:00:00.000Z'), now)).toBe(0);
  });

  it('is null for an entry that never expires', () => {
    expect(daysToExpiry(due(null), now)).toBeNull();
  });
});

describe('labels', () => {
  it('words the countdown', () => {
    expect([0, 1, 2].map(expiryLabel)).toEqual(['Expires today', '1 day left', '2 days left']);
  });

  it('says on the card whether a dropped entry had been started', () => {
    const badge = (m: Partial<Movie>) => dropBadge({ dropped: true, ...m } as Movie);
    expect(badge({ dropped_from: 'watching', drop_reason: 'expired' })).toBe('Expired unfinished');
    expect(badge({ dropped_from: 'watching', drop_reason: '' })).toBe('Unfinished');
    expect(badge({ dropped_from: 'watching', drop_reason: 'quit' })).toBe('Quit');
    expect(badge({ dropped_from: 'watchlist', drop_reason: 'expired' })).toBe('Expired unwatched');
    expect(badge({ dropped_from: 'watchlist', drop_reason: '' })).toBeNull();
    expect(badge({ dropped: false, drop_reason: 'cut' })).toBeNull();
  });

  it('has a label for every list the scripts can write', () => {
    expect(Object.keys(DROP_ORIGIN_LABEL).sort()).toEqual(['seen', 'watched', 'watching', 'watchlist']);
  });

  it('has a label for every reason the scripts can write', () => {
    expect(Object.keys(DROP_REASON_LABEL).sort()).toEqual(['cut', 'expired', 'quit', 'unavailable']);
  });
});
