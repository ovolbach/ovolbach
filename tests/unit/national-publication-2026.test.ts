import { expect, it } from 'vitest';
import approvals from '../../research/2026-national-publication-approvals.json';
import { districtsForPublishedCities, publishedCityPartsForDistrict } from '../../src/lib/administrative-districts';
import { electionResult } from '../../src/lib/election-results';
import { listPublishedElectionContexts } from '../../src/lib/load-guide-data';
import { getOfficialCandidacies } from '../../src/lib/official-facts';
import { publishedProfileRoutes, regionalContexts } from '../../src/lib/regional-context';

it('publishes the complete 2026 district-seat, city-part and regional roster with official results', async () => {
  const contexts = (await listPublishedElectionContexts()).filter((row) => row.year === 2026);
  expect(contexts).toHaveLength(110);
  expect(contexts.filter((row) => !row.parentCitySlug)).toHaveLength(71);
  expect(regionalContexts(contexts)).toHaveLength(8);
  const districts = districtsForPublishedCities(contexts);
  expect(districts).toHaveLength(79);
  expect(new Set(districts.flatMap(({ district }) => publishedCityPartsForDistrict(district, contexts)
    .map((part) => part.citySlug))).size).toBe(39);
  expect(publishedProfileRoutes(contexts)).toHaveLength(7465);
  const candidacies = new Map(contexts.flatMap(({ regionSlug, data }) => data.candidacies
    .map((row) => [row.id, { regionSlug, row }] as const)));
  expect(candidacies.size).toBe(9052);
  for (const { regionSlug, row } of candidacies.values()) expect(electionResult(2026, regionSlug, row.id), row.id).toBeDefined();
  expect([...candidacies.values()].filter(({ row }) => row.ballotNumber === undefined).map(({ row }) => row.id).sort())
    .toEqual(approvals.withheldBallotNumbers.map((record) => record.candidacyId).sort());

  const knm = contexts.find((row) => row.citySlug === 'kysucke-nove-mesto')!;
  for (const { candidacyId } of approvals.withheldBallotNumbers) {
    const { row } = candidacies.get(candidacyId)!;
    expect(getOfficialCandidacies(knm.data, row.candidateId).find((fact) => fact.id === candidacyId)?.ballotNumber)
      .toBeUndefined();
  }

  const krupina = contexts.find((row) => row.citySlug === 'krupina')!;
  const municipal = new Set(krupina.data.candidacies.filter((row) => row.electionId === 'mayor' || row.electionId === 'city-council')
    .map((row) => row.candidateId));
  expect(municipal.size).toBeGreaterThan(0);
  expect(krupina.data.researchCoverage.filter((row) => municipal.has(row.candidateId) && row.category !== 'basic')).toEqual([]);
  expect(krupina.data.campaignFinance.filter((row) => municipal.has(row.candidateId))).toEqual([]);
}, 30_000);
