import { describe, expect, it } from 'vitest';
import { isElectionPast } from '../../src/lib/election-time';

describe('election archive status', () => {
  it('switches after the election day in the Slovak timezone', () => {
    expect(isElectionPast('2026-10-24', new Date('2026-10-23T23:00:00Z'))).toBe(false);
    expect(isElectionPast('2026-10-24', new Date('2026-10-24T21:59:59Z'))).toBe(false);
    expect(isElectionPast('2026-10-24', new Date('2026-10-24T22:00:00Z'))).toBe(true);
  });
  it('keeps future elections in future tense', () => {
    expect(isElectionPast('2030-10-26', new Date('2026-12-13T12:00:00Z'))).toBe(false);
  });
});
