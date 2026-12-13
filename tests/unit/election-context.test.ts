import { describe, expect, it } from 'vitest';
import * as dataLoader from '../../src/lib/load-guide-data';
import type { GuideData } from '../../src/lib/schemas';
import { getBallotSelectionLimit, getBallotsForDistrict, getRegionalCouncilBallots } from '../../src/lib/selectors';
import { baseCandidate, baseCandidacy, baseClaim, baseElection, baseSource, makeGuideData } from '../fixtures/guide-data';

const assembly = (dataLoader as unknown as {
  assembleElectionContext?: (cycle: GuideData, config: unknown) => {
    basePath: string;
    data: GuideData;
    regionalDistrictId: string;
    municipalityRegionalDistrictIds?: string[];
  };
}).assembleElectionContext;

const candidate = (id: string) => ({ ...baseCandidate, id, slug: id, displayName: id });
const contest = (id: string, kind: typeof baseElection.id, level: 'city' | 'region') => ({
  ...baseElection, id: kind, contestId: id, level,
});
const candidacy = (id: string, candidateId: string, contestId: string, electionId: typeof baseElection.id, districtId?: string) => ({
  ...baseCandidacy, id, candidateId, contestId, electionId, ...(districtId ? { districtId } : {}),
});
const district = (id: string, kind: 'city' | 'region', number: number, seats: number) => ({
  id, kind, number, seats, name: id, areas: [], pollingStations: [], sourceIds: [baseSource.id],
});

const cycle = makeGuideData({
  candidates: ['lm', 'rk', 'chair', 'zsk5', 'zsk8'].map(candidate),
  candidacies: [
    candidacy('lm-mayor', 'lm', '2026-lm-mayor', 'mayor'),
    candidacy('lm-council', 'lm', '2026-lm-council', 'city-council', '2026-lm-city-1'),
    candidacy('rk-mayor', 'rk', '2026-rk-mayor', 'mayor'),
    candidacy('rk-council', 'rk', '2026-rk-council', 'city-council', '2026-rk-city-5'),
    candidacy('region-chair', 'chair', '2026-zsk-chair', 'region-chair'),
    candidacy('region-5', 'zsk5', '2026-zsk-council', 'region-council', '2026-zsk-region-5'),
    candidacy('region-8', 'zsk8', '2026-zsk-council', 'region-council', '2026-zsk-region-8'),
  ],
  claims: [{ ...baseClaim, candidateId: 'lm' }, { ...baseClaim, id: 'rk-claim', candidateId: 'rk' }],
  districts: [
    district('2026-lm-city-1', 'city', 1, 4),
    ...[1, 2, 3, 4, 5].map((number) => district(`2026-rk-city-${number}`, 'city', number, number === 5 ? 12 : 1)),
    district('2026-zsk-region-5', 'region', 5, 6),
    district('2026-zsk-region-8', 'region', 8, 5),
  ],
  elections: [
    contest('2026-lm-mayor', 'mayor', 'city'), { ...contest('2026-lm-council', 'city-council', 'city'), maxSelections: 'district_seats' as const },
    contest('2026-rk-mayor', 'mayor', 'city'), { ...contest('2026-rk-council', 'city-council', 'city'), maxSelections: 'district_seats' as const },
    contest('2026-zsk-chair', 'region-chair', 'region'), { ...contest('2026-zsk-council', 'region-council', 'region'), maxSelections: 'district_seats' as const },
  ],
});

const config: dataLoader.ElectionContextConfig = {
  citySlug: 'ruzomberok', cityName: 'Ružomberok', year: 2026,
  regionSlug: 'zilinsky-kraj', regionName: 'Žilinský samosprávny kraj',
  status: 'draft', snapshotDate: '2026-09-18',
  cityDistrictIds: [1, 2, 3, 4, 5].map((number) => `2026-rk-city-${number}`),
  regionalDistrictId: '2026-zsk-region-8',
  contestIds: {
    mayor: '2026-rk-mayor', 'city-council': '2026-rk-council',
    'region-chair': '2026-zsk-chair', 'region-council': '2026-zsk-council',
  },
};

describe('election context', () => {
  it('loads the shared source register independently of one city view', async () => {
    const loader = dataLoader as unknown as { loadGlobalSources?: () => Promise<GuideData['sources']> };
    const sources = await loader.loadGlobalSources?.();
    expect(sources?.some((source) => source.id === 'rk-mayor-roster-2026')).toBe(true);
    expect(new Set(sources?.map((source) => source.url)).size).toBe(sources?.length);
  });

  it('loads only published city/year contexts from election manifests', async () => {
    const loader = dataLoader as unknown as {
      listPublishedElectionContexts?: () => Promise<Array<{ citySlug: string; year: number; basePath: string; data: GuideData }>>;
    };
    const published = await loader.listPublishedElectionContexts?.();
    expect(published).toHaveLength(110);
    expect(published?.map((context) => context.basePath)).toEqual(expect.arrayContaining([
      '/banska-bystrica/2026/', '/dolny-kubin/2026/', '/liptovsky-mikulas/2026/', '/martin/2026/',
      '/nitra/2026/', '/poprad/2026/', '/presov/2026/', '/ruzomberok/2026/',
      '/trencin/2026/', '/trnava/2026/', '/zilina/2026/',
    ]));
    const originalCity = published?.find((context) => context.citySlug === 'liptovsky-mikulas');
    expect(originalCity?.data.candidates).toHaveLength(91);
    expect(originalCity?.data.candidacies).toHaveLength(109);
    expect(originalCity?.data.claims).toHaveLength(632);
    const zilina = published?.find((context) => context.citySlug === 'zilina');
    expect(zilina?.data.candidates).toHaveLength(135);
    expect(zilina?.data.candidacies).toHaveLength(192);
  });

  it('scopes Ružomberok to its five city districts and regional district 8', () => {
    const context = assembly?.(cycle, config);
    expect(context?.basePath).toBe('/ruzomberok/2026/');
    expect(context?.data.districts.filter((item) => item.kind === 'city').map((item) => item.seats)).toEqual([1, 1, 1, 1, 12]);
    expect(context?.data.districts.filter((item) => item.kind === 'region').map((item) => item.number)).toEqual([8]);
    expect(context?.data.candidates.map((item) => item.id)).toEqual(['rk', 'chair', 'zsk8']);
    expect(context?.data.candidacies.map((item) => item.id)).toEqual(['rk-mayor', 'rk-council', 'region-chair', 'region-8']);
    expect(context?.data.claims.map((item) => item.id)).toEqual(['rk-claim']);
  });

  it('loads all assigned regional constituencies for one municipal context', () => {
    const context = assembly?.(cycle, {
      ...config, regionalDistrictIds: ['2026-zsk-region-8', '2026-zsk-region-5'],
      municipalityRegionalDistrictIds: ['2026-zsk-region-8'],
    });
    expect(context?.data.districts.filter((item) => item.kind === 'region').map((item) => item.id))
      .toEqual(['2026-zsk-region-8', '2026-zsk-region-5']);
    expect(context?.data.candidacies.filter((item) => item.electionId === 'region-council').map((item) => item.id))
      .toEqual(['region-5', 'region-8']);
    expect(context?.municipalityRegionalDistrictIds).toEqual(['2026-zsk-region-8']);
    expect(() => assembly?.(cycle, { ...config, regionalDistrictIds: ['2026-zsk-region-8', '2026-zsk-region-5'] }))
      .toThrow('Municipality regional districts required');
    expect(() => assembly?.(cycle, { ...config, regionalDistrictIds: ['2026-zsk-region-8', '2026-zsk-region-5'],
      municipalityRegionalDistrictIds: ['not-assigned'] })).toThrow('Municipality regional district is not assigned');
    expect(() => assembly?.(cycle, { ...config, regionalDistrictIds: ['2026-zsk-region-8', 'unknown'] }))
      .toThrow('Unknown regional district: unknown');
    expect(() => assembly?.(cycle, { ...config, regionalDistrictIds: ['2026-zsk-region-8', '2026-zsk-region-8'] }))
      .toThrow('Duplicate regional district');
  });

  it('checks the municipality vote against the official municipality-to-region map', () => {
    expect(() => assembly?.(cycle, { ...config, regionalDistrictId: '2026-zsk-region-5',
      regionalDistrictIds: ['2026-zsk-region-5', '2026-zsk-region-8'], municipalityRegionalDistrictIds: ['2026-zsk-region-5'] }))
      .toThrow('Municipality regional districts do not match official map: ruzomberok/2026');
  });

  it('rejects regional constituencies with the same public number', () => {
    const conflicting = { ...cycle, districts: cycle.districts.map((district) =>
      district.id === '2026-zsk-region-5' ? { ...district, number: 8 } : district) };
    expect(() => assembly?.(conflicting, {
      ...config, regionalDistrictIds: ['2026-zsk-region-8', '2026-zsk-region-5'],
      municipalityRegionalDistrictIds: ['2026-zsk-region-8'],
    })).toThrow('Duplicate regional district number: 8');
  });

  it('shows each regional constituency as its own ballot', () => {
    const context = assembly?.(cycle, {
      ...config, regionalDistrictIds: ['2026-zsk-region-8', '2026-zsk-region-5'],
      municipalityRegionalDistrictIds: ['2026-zsk-region-8'],
    });
    const ballots = getRegionalCouncilBallots(context!.data, '2026-rk-city-1', ['2026-zsk-region-8', '2026-zsk-region-5']);
    expect(ballots.map((ballot) => ballot.district?.id)).toEqual(['2026-zsk-region-8', '2026-zsk-region-5']);
    expect(ballots.map((ballot) => ballot.candidates.map((candidate) => candidate.id))).toEqual([['zsk8'], ['zsk5']]);
    expect(ballots.map(getBallotSelectionLimit)).toEqual([5, 6]);
  });

  it('accepts a manifest with multiple regional constituencies and rejects ambiguous configuration', () => {
    const manifest = {
      cityName: config.cityName, status: config.status, snapshotDate: config.snapshotDate,
      cityDistrictIds: config.cityDistrictIds,
      regionalDistrictIds: ['2026-zsk-region-8', '2026-zsk-region-5'],
      municipalityRegionalDistrictIds: ['2026-zsk-region-8'],
      contestIds: { mayor: config.contestIds.mayor, 'city-council': config.contestIds['city-council'] },
    };
    expect(dataLoader.municipalManifestSchema.safeParse(manifest).success).toBe(true);
    const { municipalityRegionalDistrictIds, ...withoutMunicipality } = manifest;
    expect(municipalityRegionalDistrictIds).toEqual(['2026-zsk-region-8']);
    expect(dataLoader.municipalManifestSchema.safeParse(withoutMunicipality).success).toBe(false);
    expect(dataLoader.municipalManifestSchema.safeParse({ ...manifest, municipalityRegionalDistrictIds: ['wrong'] }).success).toBe(false);
    expect(dataLoader.municipalManifestSchema.safeParse({ ...manifest, regionalDistrictId: '2026-zsk-region-8' }).success).toBe(false);
    expect(dataLoader.municipalManifestSchema.safeParse({ ...manifest, regionalDistrictIds: ['a', 'a'] }).success).toBe(false);
  });

  it('derives both council ballot limits from their own districts in Ružomberok', () => {
    const context = assembly?.(cycle, config);
    expect(context).toBeDefined();
    const ballots = getBallotsForDistrict(context!.data, '2026-rk-city-5', context!.regionalDistrictId);
    expect(getBallotSelectionLimit(ballots[1]!)).toBe(12);
    expect(getBallotSelectionLimit(ballots[3]!)).toBe(5);
  });

  it('rejects two regions claiming the same city and year URL', () => {
    expect(() => dataLoader.assertUniqueContextRoutes([
      config,
      { ...config, regionSlug: 'another-region' },
    ])).toThrow('Duplicate city/year route: ruzomberok/2026');
  });

  it('rejects copied contests whose election dates belong to an older year', () => {
    expect(() => assembly?.(cycle, { ...config, year: 2030 }))
      .toThrow('Election date 2026-10-24 does not match context year 2030');
  });

  it('rejects impossible snapshot calendar dates in municipal config', () => {
    const manifest = {
      cityName: config.cityName, status: config.status, snapshotDate: '2030-99-99',
      cityDistrictIds: config.cityDistrictIds, regionalDistrictId: config.regionalDistrictId,
      contestIds: { mayor: config.contestIds.mayor, 'city-council': config.contestIds['city-council'] },
    };
    expect(dataLoader.municipalManifestSchema.safeParse(manifest).success).toBe(false);
  });

  it('accepts a city-part manifest only with both parent city and city-part name', () => {
    const manifest = {
      cityName: 'Bratislava – Lamač', status: 'draft', snapshotDate: '2026-12-08',
      cityDistrictIds: ['local-1'], regionalDistrictId: 'region-1',
      contestIds: { mayor: 'part-mayor', 'city-council': 'part-council' },
    };
    expect(dataLoader.municipalManifestSchema.safeParse({ ...manifest, parentCitySlug: 'bratislava', cityPartName: 'Lamač' }).success).toBe(true);
    expect(dataLoader.municipalManifestSchema.safeParse({ ...manifest, parentCitySlug: 'bratislava' }).success).toBe(false);
    expect(dataLoader.municipalManifestSchema.safeParse({ ...manifest, cityPartName: 'Lamač' }).success).toBe(false);
  });

  it('validates city parts against the official district and a published parent city', () => {
    const capital = { ...config, citySlug: 'bratislava', cityName: 'Bratislava', regionSlug: 'bratislavsky-kraj', status: 'published' as const };
    const part = { ...capital, citySlug: 'bratislava-lamac', cityName: 'Bratislava – Lamač', parentCitySlug: 'bratislava', cityPartName: 'Lamač' };
    expect(() => dataLoader.assertValidCityParts([capital, part])).not.toThrow();
    expect(() => dataLoader.assertValidCityParts([part])).toThrow('Missing published parent city: bratislava');
    expect(() => dataLoader.assertValidCityParts([capital, { ...part, cityPartName: 'Neexistuje' }])).toThrow('Unknown city part');
    expect(() => dataLoader.assertValidCityParts([capital, part, { ...part, citySlug: 'bratislava-lamac-duplicate' }])).toThrow('Duplicate city part');
  });

  it('keeps the official metropolitan voting source in city-part source registers', async () => {
    const source = (await dataLoader.loadGlobalSources()).find((row) => row.id === 'metropolitan-ballots-2026')!;
    const metropolitanCycle = { ...cycle, sources: [...cycle.sources, source], districts: cycle.districts.map((district) =>
      district.id === config.regionalDistrictId ? { ...district, number: 10 } : district) };
    const part = assembly?.(metropolitanCycle, {
      ...config, citySlug: 'bratislava-lamac', cityName: 'Bratislava – Lamač', regionSlug: 'bratislavsky-kraj',
      parentCitySlug: 'bratislava', cityPartName: 'Lamač',
    });
    expect(part?.data.sources.some((row) => row.id === source.id)).toBe(true);
    expect(assembly?.({ ...cycle, sources: [...cycle.sources, source] }, config)?.data.sources.some((row) => row.id === source.id)).toBe(false);
  });

  it('shares the regional chair without adding another city or district council roster', () => {
    const lm = assembly?.(cycle, {
      ...config, citySlug: 'liptovsky-mikulas', cityName: 'Liptovský Mikuláš',
      cityDistrictIds: ['2026-lm-city-1'], regionalDistrictId: '2026-zsk-region-5',
      contestIds: { ...config.contestIds, mayor: '2026-lm-mayor', 'city-council': '2026-lm-council' },
    });
    expect(lm?.data.candidates.map((item) => item.id)).toEqual(['lm', 'chair', 'zsk5']);
    expect(lm?.data.candidacies.filter((item) => item.electionId === 'region-chair')).toHaveLength(1);
    expect(lm?.data.candidacies.some((item) => item.id === 'region-8')).toBe(false);
  });

  it('rejects a missing assigned regional district instead of falling back to another one', () => {
    expect(() => assembly?.(cycle, { ...config, regionalDistrictId: 'unknown' }))
      .toThrow('Unknown regional district: unknown');
  });

  it('rejects an omitted city district with registered council candidates', () => {
    expect(() => assembly?.(cycle, { ...config, cityDistrictIds: config.cityDistrictIds.slice(0, 4) }))
      .toThrow('Unlisted city district in 2026-rk-council: 2026-rk-city-5');
  });

  it('keeps the 2026 context intact when a later year changes district boundaries', () => {
    const archive = assembly?.(cycle, config);
    const futureCycle = makeGuideData({
      ...cycle,
      districts: [district('2027-rk-city-1', 'city', 1, 6), district('2027-rk-city-2', 'city', 2, 10), district('2027-zsk-region-8', 'region', 8, 5)],
      elections: cycle.elections.filter((item) => ['2026-rk-mayor', '2026-rk-council', '2026-zsk-chair', '2026-zsk-council'].includes(item.contestId))
        .map((item) => ({ ...item, contestId: item.contestId.replace('2026-', '2027-'), electionDate: '2027-10-24' })),
      candidacies: cycle.candidacies.filter((item) => ['rk-mayor', 'rk-council', 'region-chair', 'region-8'].includes(item.id))
        .map((item) => ({ ...item, contestId: item.contestId.replace('2026-', '2027-'),
          ...(item.districtId ? { districtId: item.districtId === '2026-rk-city-5' ? '2027-rk-city-2' : '2027-zsk-region-8' } : {}),
        })),
    });
    const future = assembly?.(futureCycle, {
      ...config, year: 2027, snapshotDate: '2027-09-18', cityDistrictIds: ['2027-rk-city-1', '2027-rk-city-2'],
      regionalDistrictId: '2027-zsk-region-8',
      contestIds: Object.fromEntries(Object.entries(config.contestIds).map(([kind, id]) => [kind, id.replace('2026-', '2027-')])),
    });
    expect(future?.data.districts.filter((item) => item.kind === 'city').map((item) => item.seats)).toEqual([6, 10]);
    expect(archive?.data.districts.filter((item) => item.kind === 'city').map((item) => item.seats)).toEqual([1, 1, 1, 1, 12]);
  });
});
