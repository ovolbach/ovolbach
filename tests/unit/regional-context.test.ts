import { describe, expect, it } from 'vitest';
import { listPublishedElectionContexts } from '../../src/lib/load-guide-data';
import { administrativeDistricts } from '../../src/lib/administrative-districts';
import { getOfficialCandidacies } from '../../src/lib/official-facts';
import { validateDataset } from '../../src/lib/validate-dataset';
import { assembleRegionalContext, candidateProfilePath, publishedProfileRoutes, publishedRegionalDistricts, publishedRegionalDistrictsForAdministrativeDistrict } from '../../src/lib/regional-context';

const cities = (await listPublishedElectionContexts()).filter((context) => context.regionSlug === 'zilinsky-kraj' && context.year === 2026 && !context.partialResearch);
const region = assembleRegionalContext(cities);

describe('one regional profile per chair candidate', () => {
  it('publishes 460 unique identities and routes, including seven regional profiles', () => {
    const routes = publishedProfileRoutes(cities);
    expect(routes).toHaveLength(460);
    expect(new Set(routes.map((route) => route.candidateId)).size).toBe(460);
    expect(new Set(routes.map((route) => route.path)).size).toBe(460);
    expect(routes.filter((route) => route.path.startsWith('/zilinsky-kraj/2026/'))).toHaveLength(7);
    expect(routes.find((route) => route.candidateId === 'candidate-85')?.path)
      .toBe('/zilinsky-kraj/2026/kandidat/anna-belousovova/');
  });

  it('links every municipal occurrence of a chair candidate to the same profile', () => {
    for (const city of cities) {
      expect(candidateProfilePath(city, 'candidate-85')).toBe('/zilinsky-kraj/2026/kandidat/anna-belousovova/');
      expect(candidateProfilePath(city, 'candidate-89')).toBe('/zilinsky-kraj/2026/kandidat/martin-kapitulik/');
    }
    const martin = cities.find((city) => city.citySlug === 'martin')!;
    expect(candidateProfilePath(martin, 'mt-marek-belak')).toBe('/martin/2026/kandidat/marek-belak/');
    expect(() => candidateProfilePath(martin, 'unknown')).toThrow('Unknown candidate');
  });

  it('deduplicates published research without losing the dual and triple candidacies', () => {
    expect(region.data.candidates).toHaveLength(7);
    expect(region.data.candidacies).toHaveLength(10);
    expect(region.data.researchCoverage).toHaveLength(56);
    expect(region.snapshotDate).toBe('2026-12-21');
    expect(region.citySlugs).toEqual(['dolny-kubin', 'liptovsky-mikulas', 'martin', 'ruzomberok', 'zilina']);
    expect(validateDataset(region.data, 'release')).toEqual([]);
    expect(getOfficialCandidacies(region.data, 'candidate-89').map((row) => row.election))
      .toContain('Voľby do Mestského zastupiteľstva mesta Žilina');
    for (const collection of ['claims', 'researchCoverage', 'campaignFinance'] as const) {
      const expected = new Map(cities.flatMap<{ id: string; candidateId: string }>((city) => city.data[collection])
        .filter((row) => region.data.candidates.some((candidate) => candidate.id === row.candidateId))
        .map((row) => [row.id, row]));
      expect(new Map(region.data[collection].map((row) => [row.id, row]))).toEqual(expected);
    }
  });

  it('excludes unpublished municipal candidacies and keeps the latest published snapshot', () => {
    const altered = cities.map((city) => city.citySlug === 'zilina' ? { ...city, status: 'draft' as const } : city);
    const published = assembleRegionalContext(altered);
    expect(published.data.candidacies.some((row) => row.contestId === '2026-za-city-council')).toBe(false);
    expect(published.citySlugs).not.toContain('zilina');
    expect(() => assembleRegionalContext([])).toThrow();
    expect(() => assembleRegionalContext([cities[0]!, { ...cities[1]!, year: 2030 }])).toThrow();
    expect(assembleRegionalContext(cities.map((city, index) => index === 0 ? { ...city, snapshotDate: '2026-12-22' } : city)).snapshotDate)
      .toBe('2026-12-22');
  });

  it('rejects contradictory shared identities and finance verified after the snapshot', () => {
    const contradictory = cities.map((city, index) => index === 0 ? {
      ...city, data: { ...city.data, candidates: city.data.candidates.map((candidate) => candidate.id === 'candidate-85'
        ? { ...candidate, slug: 'different-identity' } : candidate) },
    } : city);
    expect(() => assembleRegionalContext(contradictory)).toThrow('Conflicting candidates record: candidate-85');
    const futureFinance = cities.map((city) => ({
      ...city, data: { ...city.data, campaignFinance: city.data.campaignFinance.map((record) => record.candidateId === 'candidate-85'
        ? { ...record, checkedAt: '2026-12-22' } : record) },
    }));
    expect(() => assembleRegionalContext(futureFinance)).toThrow('Finance verification exceeds snapshot');
  });

  it('lists every published regional constituency once even when cities share it', () => {
    const first = cities[0]!;
    const second = cities[1]!;
    const firstDistrict = first.data.districts.find((district) => district.id === first.regionalDistrictId)!;
    const secondDistrict = second.data.districts.find((district) => district.id === second.regionalDistrictId)!;
    const shared = {
      ...first,
      regionalDistrictIds: [firstDistrict.id, secondDistrict.id],
      data: { ...first.data, districts: [...first.data.districts, secondDistrict] },
    };
    const rows = publishedRegionalDistricts([shared, second]);
    expect(rows.map((row) => row.district.id)).toEqual(
      [firstDistrict, secondDistrict].toSorted((left, right) => left.number - right.number).map((district) => district.id),
    );
    expect(rows.find((row) => row.district.id === secondDistrict.id)?.city).toBe(shared);
    expect(publishedRegionalDistricts([{ ...shared, status: 'draft' }])).toEqual([]);
  });


  it('shows only county constituencies overlapping the selected administrative district', () => {
    const source = cities[0]!;
    const template = source.data.districts.find((district) => district.kind === 'region')!;
    const countyDistricts = [1, 5, 6].map((number) => ({ ...template, id: `test-kosice-${number}`, number }));
    const kosice = { ...source, citySlug: 'kosice', regionSlug: 'kosicky-kraj', regionalDistrictId: countyDistricts[0]!.id,
      regionalDistrictIds: countyDistricts.map((district) => district.id), data: { ...source.data, districts: countyDistricts } };
    const outskirts = administrativeDistricts.find((district) => district.id === 'kosice-okolie')!;
    const city = administrativeDistricts.find((district) => district.id === 'kosice-i')!;
    expect(publishedRegionalDistrictsForAdministrativeDistrict(outskirts, 2026, [kosice]).map((row) => row.district.number)).toEqual([5, 6]);
    expect(publishedRegionalDistrictsForAdministrativeDistrict(city, 2026, [kosice]).map((row) => row.district.number)).toEqual([1]);
    expect(publishedRegionalDistrictsForAdministrativeDistrict(outskirts, 2030, [kosice])).toEqual([]);
    expect(publishedRegionalDistrictsForAdministrativeDistrict(outskirts, 2026, [{ ...kosice, status: 'draft' }])).toEqual([]);
    const duplicate = { ...kosice, citySlug: 'other', regionalDistrictId: 'duplicate-five', regionalDistrictIds: ['duplicate-five'],
      data: { ...kosice.data, districts: [{ ...countyDistricts[1]!, id: 'duplicate-five' }] } };
    expect(() => publishedRegionalDistrictsForAdministrativeDistrict(outskirts, 2026, [kosice, duplicate])).toThrow('Conflicting regional district number: 5');
  });

  it('keeps one existing profile when a person also appears in another city', () => {
    const martin = cities.find((city) => city.citySlug === 'martin')!;
    const other = cities.find((city) => city.citySlug === 'dolny-kubin')!;
    const candidate = martin.data.candidates.find((row) => row.id === 'mt-marek-belak')!;
    const template = other.data.candidacies.find((row) => row.electionId === 'region-council')!;
    const additional = { ...template, id: 'test-shared-regional-candidacy', candidateId: candidate.id, ballotNumber: 9999 };
    const shared = {
      ...other,
      data: {
        ...other.data,
        candidates: [...other.data.candidates, candidate],
        candidacies: [...other.data.candidacies, additional],
        claims: [...other.data.claims, ...martin.data.claims.filter((row) => row.candidateId === candidate.id)],
        researchCoverage: [...other.data.researchCoverage, ...martin.data.researchCoverage.filter((row) => row.candidateId === candidate.id)],
        campaignFinance: [...other.data.campaignFinance, ...martin.data.campaignFinance.filter((row) => row.candidateId === candidate.id)],
      },
    };
    const routes = publishedProfileRoutes([martin, shared]);
    const matched = routes.filter((route) => route.candidateId === candidate.id);
    expect(matched).toHaveLength(1);
    expect(matched[0]!.path).toBe('/martin/2026/kandidat/marek-belak/');
    expect(candidateProfilePath(shared, candidate.id)).toBe(matched[0]!.path);
    expect('profileCitySlugs' in matched[0]!.context && matched[0]!.context.profileCitySlugs).toEqual(['dolny-kubin', 'martin']);
    expect(getOfficialCandidacies(matched[0]!.context.data, candidate.id).map((row) => row.id)).toContain(additional.id);
    expect(getOfficialCandidacies(matched[0]!.context.data, candidate.id).length)
      .toBe(martin.data.candidacies.filter((row) => row.candidateId === candidate.id).length + 1);
  });


  it('requires a stable address when a new identity appears in multiple cities', () => {
    const [first, second] = cities;
    const candidate = { ...first!.data.candidates[0]!, id: 'new-shared-person', slug: 'new-shared-person' };
    const contexts = [first!, second!].map((city) => ({
      ...city, data: { ...city.data, candidates: [...city.data.candidates, candidate] },
    }));
    expect(() => publishedProfileRoutes(contexts)).toThrow('Missing canonical profile path: 2026/zilinsky-kraj/new-shared-person');
  });

  it('keeps namesakes with different candidate IDs in separate profiles', () => {
    const [first, second] = cities;
    const template = first!.data.candidates[0]!;
    const contexts = [first!, second!].map((city, index) => ({
      ...city,
      data: { ...city.data, candidates: [...city.data.candidates, { ...template, id: `new-namesake-${index}`, slug: 'new-namesake' }] },
    }));
    const routes = publishedProfileRoutes(contexts).filter((route) => route.candidateId.startsWith('new-namesake-'));
    expect(routes).toHaveLength(2);
    expect(new Set(routes.map((route) => route.path)).size).toBe(2);
  });

});
