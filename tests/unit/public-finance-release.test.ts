import { describe, expect, it } from 'vitest';
import approvals from '../../research/2026-national-publication-approvals.json';
import { assembleElectionContext, listElectionContextConfigs, loadElectionCycle } from '../../src/lib/load-guide-data';
import { isApprovedPublicFinance } from '../../src/lib/public-finance-approval';

describe('reviewed public finance records', () => {
  it('exposes each approved record once in at least one published city context', async () => {
    expect(approvals.additionalFinance.length).toBeGreaterThan(0);
    const configs = await listElectionContextConfigs();
    const regions = [...new Set(approvals.additionalFinance.map((row) => row.region))];
    for (const region of regions) {
      const cycle = await loadElectionCycle(2026, region, { draftCitySlug: null });
      const expected = approvals.additionalFinance.filter((row) => row.region === region);
      for (const approval of expected) {
        const records = cycle.campaignFinance.filter((row) => row.candidateId === approval.candidateId);
        expect(records).toHaveLength(1);
        const record = records[0]!;
        expect(record.id).toBe(approval.financeId);
        expect(isApprovedPublicFinance(region, record, approvals.additionalFinance, approvals.receiptDigests)).toBe(true);
        expect(record.ownExpenses).toBe('unknown');
        expect(record.campaignOperator).toBe('unknown');
        expect(record.otherCandidacies).toBe('not_exhaustive');
        const inCity = configs.filter((config) => config.year === 2026 && config.regionSlug === region && config.status === 'published')
          .some((config) => assembleElectionContext(cycle, config).data.campaignFinance.some((row) => row.id === record.id));
        expect(inCity).toBe(true);
      }
    }
  }, 30_000);
});
