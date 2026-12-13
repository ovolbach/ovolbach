import { describe, expect, it } from 'vitest';
import { electionResult } from '../../src/lib/election-results';
import { listElectionContextConfigs, loadElectionCycle } from '../../src/lib/load-guide-data';

describe('2026 election results', () => {
  it('covers every published candidacy with an official dated result', async () => {
    const configs = await listElectionContextConfigs();
    for (const region of new Set(configs.filter((c) => c.year === 2026 && c.status === 'published').map((c) => c.regionSlug))) {
      const data = await loadElectionCycle(2026, region, { baseOnly: true });
      for (const candidacy of data.candidacies) {
        const result = electionResult(2026, region, candidacy.id);
        expect(result, candidacy.id).toBeDefined();
        expect(result?.checkedAt).toMatch(/^2026-\d\d-\d\d$/);
        expect(result!.sourceIds.every((sourceId) => data.sources.some((source) => source.id === sourceId)), candidacy.id).toBe(true);
        expect(result!.sourceIds.some((sourceId) => data.sources.some((source) => source.id === sourceId && source.type === 'official')), candidacy.id).toBe(true);
      }
    }
  });
  it('preserves withdrawn status and missing vote counts and matches the corrected official spelling', () => {
    expect(electionResult(2026, 'zilinsky-kraj', 'candidacy-3')).toMatchObject({ status: 'withdrawn' });
    expect(electionResult(2026, 'zilinsky-kraj', 'candidacy-3')?.votes).toBeUndefined();
    expect(electionResult(2026, 'zilinsky-kraj', 'mt-city-council-4-16')).toMatchObject({ status: 'elected', votes: 1331, percentage: '5.94' });
    expect(electionResult(2022, 'zilinsky-kraj', 'candidacy-3')).toBeUndefined();
  });
});
