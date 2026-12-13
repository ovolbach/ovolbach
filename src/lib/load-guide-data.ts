import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import {
  campaignFinanceSchema, candidateSchema, candidacySchema, claimSchema, districtSchema,
  electionSchema, financePartySchema, isoDate, researchCoverageSchema,
  type ElectionId, type GuideData,
} from './schemas';
import { financeSourceIds, partyFinanceSourceIds } from './campaign-finance';
import { electionResult } from './election-results';
import { administrativeDistricts } from './administrative-districts';
import municipalityRegionalMap2026 from '../../research/administrative-districts-2026-seat-regional-map.json' with { type: 'json' };

const DATA_ROOT = resolve(process.cwd(), 'src/data');
const ELECTIONS_ROOT = join(DATA_ROOT, 'elections');
const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
const municipalDataSchema = z.object({
  candidates: z.array(candidateSchema).default([]),
  candidacies: z.array(candidacySchema).default([]),
  claims: z.array(claimSchema).default([]),
  districts: z.array(districtSchema).default([]),
  elections: z.array(electionSchema).default([]),
  researchCoverage: z.array(researchCoverageSchema).default([]),
  campaignFinance: z.array(campaignFinanceSchema).default([]),
  financeParties: z.array(financePartySchema).default([]),
}).strict();
const regionalManifestSchema = z.object({
  regionName: z.string().min(1),
  contestIds: z.object({
    'region-chair': z.string().min(1),
    'region-council': z.string().min(1),
  }).strict(),
}).strict();
export const municipalManifestSchema = z.object({
  cityName: z.string().min(1),
  parentCitySlug: slugSchema.optional(),
  cityPartName: z.string().trim().min(1).optional(),
  status: z.enum(['draft', 'published']),
  partialResearch: z.literal(true).optional(),
  snapshotDate: isoDate,
  cityDistrictIds: z.array(z.string().min(1)).min(1),
  regionalDistrictId: z.string().min(1).optional(),
  regionalDistrictIds: z.array(z.string().min(1)).min(1).optional(),
  municipalityRegionalDistrictIds: z.array(z.string().min(1)).min(1).optional(),
  contestIds: z.object({
    mayor: z.string().min(1),
    'city-council': z.string().min(1),
  }).strict(),
}).strict().superRefine((manifest, context) => {
  if ((manifest.parentCitySlug === undefined) !== (manifest.cityPartName === undefined)) {
    context.addIssue({ code: 'custom', message: 'City part requires both parent city and city-part name' });
  }
  const ids = manifest.regionalDistrictIds;
  if ((manifest.regionalDistrictId === undefined) === (ids === undefined)) {
    context.addIssue({ code: 'custom', message: 'Specify one regional district field' });
  }
  if (ids && new Set(ids).size !== ids.length) {
    context.addIssue({ code: 'custom', message: 'Duplicate regional district' });
  }
  const assigned = ids ?? (manifest.regionalDistrictId ? [manifest.regionalDistrictId] : []);
  const municipality = manifest.municipalityRegionalDistrictIds;
  if (assigned.length > 1 && !municipality) {
    context.addIssue({ code: 'custom', message: 'Municipality regional districts required' });
  }
  if (municipality && (new Set(municipality).size !== municipality.length
    || municipality.some((id) => !assigned.includes(id)) || !municipality.includes(assigned[0]!))) {
    context.addIssue({ code: 'custom', message: 'Invalid municipality regional districts' });
  }
});

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T;
}

export async function loadGlobalSources(): Promise<GuideData['sources']> {
  return readJson<GuideData['sources']>(join(DATA_ROOT, 'sources.json'));
}

async function directoryNames(path: string): Promise<string[]> {
  return (await readdir(path, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function cyclePath(year: number, regionSlug: string): string {
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !slugSchema.safeParse(regionSlug).success) {
    throw new Error(`Invalid election cycle: ${year}/${regionSlug}`);
  }
  return join(ELECTIONS_ROOT, String(year), regionSlug);
}

export interface ElectionContextConfig {
  citySlug: string;
  cityName: string;
  parentCitySlug?: string;
  cityPartName?: string;
  year: number;
  regionSlug: string;
  regionName: string;
  status: 'draft' | 'published';
  partialResearch?: true;
  snapshotDate: string;
  cityDistrictIds: string[];
  regionalDistrictId: string;
  regionalDistrictIds?: string[];
  municipalityRegionalDistrictIds?: string[];
  contestIds: Record<ElectionId, string>;
}

export interface ElectionContext extends ElectionContextConfig {
  basePath: string;
  profileCitySlugs?: string[];
  data: GuideData;
}

export function assertUniqueContextRoutes(configs: readonly ElectionContextConfig[]): void {
  const routes = new Set<string>();
  for (const config of configs) {
    const route = `${config.citySlug}/${config.year}`;
    if (routes.has(route)) throw new Error(`Duplicate city/year route: ${route}`);
    routes.add(route);
  }
}

export function assertValidCityParts(configs: readonly ElectionContextConfig[]): void {
  const parts = new Set<string>();
  for (const config of configs) {
    if (!config.parentCitySlug || !config.cityPartName) continue;
    if (config.year !== 2026) throw new Error(`Missing city-part boundaries for ${config.year}`);
    const matchingDistricts = administrativeDistricts.filter((district) => district.regionSlug === config.regionSlug
      && district.citySlug === config.parentCitySlug && district.cityParts.includes(config.cityPartName!));
    if (matchingDistricts.length !== 1) throw new Error(`Unknown city part: ${config.cityPartName}`);
    const key = `${config.year}/${config.regionSlug}/${config.parentCitySlug}/${config.cityPartName}`;
    if (parts.has(key)) throw new Error(`Duplicate city part: ${key}`);
    parts.add(key);
    const parent = configs.find((item) => item.year === config.year && item.regionSlug === config.regionSlug
      && item.citySlug === config.parentCitySlug && !item.parentCitySlug);
    if (config.status === 'published' && parent?.status !== 'published') {
      throw new Error(`Missing published parent city: ${config.parentCitySlug}`);
    }
  }
}

export async function listElectionContextConfigs(): Promise<ElectionContextConfig[]> {
  const configs: ElectionContextConfig[] = [];
  for (const yearName of await directoryNames(ELECTIONS_ROOT)) {
    const year = Number(yearName);
    if (!/^\d{4}$/u.test(yearName) || year < 2000 || year > 2100) throw new Error(`Invalid election year directory: ${yearName}`);
    for (const regionSlug of await directoryNames(join(ELECTIONS_ROOT, yearName))) {
      cyclePath(year, regionSlug);
      const regionPath = cyclePath(year, regionSlug);
      const region = regionalManifestSchema.parse(await readJson(join(regionPath, 'regional', 'config.json')));
      for (const citySlug of await directoryNames(join(regionPath, 'municipalities'))) {
        slugSchema.parse(citySlug);
        const city = municipalManifestSchema.parse(await readJson(join(regionPath, 'municipalities', citySlug, 'config.json')));
        const regionalDistrictIds = city.regionalDistrictIds ?? [city.regionalDistrictId!];
        configs.push({
          citySlug, cityName: city.cityName,
          ...(city.parentCitySlug ? { parentCitySlug: city.parentCitySlug, cityPartName: city.cityPartName! } : {}),
          year, regionSlug, regionName: region.regionName,
          status: city.status, snapshotDate: city.snapshotDate,
          ...(city.partialResearch ? { partialResearch: true as const } : {}),
          cityDistrictIds: city.cityDistrictIds, regionalDistrictId: regionalDistrictIds[0]!, regionalDistrictIds,
          municipalityRegionalDistrictIds: city.municipalityRegionalDistrictIds ?? regionalDistrictIds,
          contestIds: { ...city.contestIds, ...region.contestIds },
        });
      }
    }
  }
  assertUniqueContextRoutes(configs);
  assertValidCityParts(configs);
  return configs;
}

export async function loadElectionCycle(
  year: number, regionSlug: string, scope?: { draftCitySlug: string | null } | { allDrafts: true } | { baseOnly: true },
): Promise<GuideData> {
  const path = cyclePath(year, regionSlug);
  const [candidates, candidacies, claims, districts, elections, researchCoverage, campaignFinance, financeParties, sources] = await Promise.all([
    readJson<GuideData['candidates']>(join(path, 'candidates.json')),
    readJson<GuideData['candidacies']>(join(path, 'candidacies.json')),
    readJson<GuideData['claims']>(join(path, 'claims.json')),
    readJson<GuideData['districts']>(join(path, 'districts.json')),
    readJson<GuideData['elections']>(join(path, 'elections.json')),
    readJson<GuideData['researchCoverage']>(join(path, 'research-coverage.json')),
    readJson<GuideData['campaignFinance']>(join(path, 'campaign-finance.json')),
    readJson<GuideData['financeParties']>(join(path, 'campaign-finance-parties.json')),
    loadGlobalSources(),
  ]);
  const data = { candidates, candidacies, claims, districts, elections, researchCoverage, campaignFinance, financeParties, sources };
  const appendOverlay = (raw: unknown) => {
    // JSON removes undefined optional properties before applying the stricter GuideData interfaces.
    const overlay = JSON.parse(JSON.stringify(municipalDataSchema.parse(raw))) as Omit<GuideData, 'sources'>;
    data.candidates.push(...overlay.candidates);
    data.candidacies.push(...overlay.candidacies);
    data.claims.push(...overlay.claims);
    data.districts.push(...overlay.districts);
    data.elections.push(...overlay.elections);
    data.researchCoverage.push(...overlay.researchCoverage);
    data.campaignFinance.push(...overlay.campaignFinance);
    data.financeParties.push(...overlay.financeParties);
  };
  const allDrafts = scope !== undefined && 'allDrafts' in scope;
  const draftCitySlug = scope !== undefined && 'draftCitySlug' in scope ? scope.draftCitySlug : null;
  const baseOnly = scope !== undefined && 'baseOnly' in scope;
  if (baseOnly) return data;
  try {
    appendOverlay(await readJson(join(path, 'regional', 'published-data.json')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  if (allDrafts || draftCitySlug !== null) {
    try {
      appendOverlay(await readJson(join(path, 'regional', 'draft-data.json')));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  const municipalitiesPath = join(path, 'municipalities');
  for (const citySlug of await directoryNames(municipalitiesPath)) {
    slugSchema.parse(citySlug);
    let raw: unknown;
    try {
      raw = await readJson(join(municipalitiesPath, citySlug, 'data.json'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    const manifest = municipalManifestSchema.parse(await readJson(join(municipalitiesPath, citySlug, 'config.json')));
    if (manifest.status === 'draft' && !allDrafts && citySlug !== draftCitySlug) continue;
    appendOverlay(raw);
  }
  return data;
}

export async function loadAllElectionCycles(): Promise<GuideData[]> {
  const configs = await listElectionContextConfigs();
  const unique = new Map(configs.map((config) => [`${config.year}/${config.regionSlug}`, config]));
  return Promise.all([...unique.values()].map((config) => loadElectionCycle(config.year, config.regionSlug, { allDrafts: true })));
}

export function assembleElectionContext(cycle: GuideData, config: ElectionContextConfig): ElectionContext {
  const regionalDistrictIds = config.regionalDistrictIds ?? [config.regionalDistrictId];
  if (new Set(regionalDistrictIds).size !== regionalDistrictIds.length) throw new Error('Duplicate regional district');
  if (!regionalDistrictIds.includes(config.regionalDistrictId)) throw new Error(`Missing primary regional district: ${config.regionalDistrictId}`);
  const regionalDistricts = regionalDistrictIds.map((id) => {
    const district = cycle.districts.find((item) => item.id === id && item.kind === 'region');
    if (!district) throw new Error(`Unknown regional district: ${id}`);
    return district;
  });
  const municipalityRegionalDistrictIds = config.municipalityRegionalDistrictIds ?? (regionalDistrictIds.length === 1 ? regionalDistrictIds : undefined);
  if (!municipalityRegionalDistrictIds) throw new Error('Municipality regional districts required');
  if (!municipalityRegionalDistrictIds.length || new Set(municipalityRegionalDistrictIds).size !== municipalityRegionalDistrictIds.length
    || municipalityRegionalDistrictIds.some((id) => !regionalDistrictIds.includes(id))
    || !municipalityRegionalDistrictIds.includes(config.regionalDistrictId)) {
    throw new Error('Municipality regional district is not assigned');
  }
  const regionalNumbers = new Set<number>();
  for (const district of regionalDistricts) {
    if (regionalNumbers.has(district.number)) throw new Error(`Duplicate regional district number: ${district.number}`);
    regionalNumbers.add(district.number);
  }
  if (config.year === 2026) {
    const municipalityName = config.parentCitySlug && config.cityPartName
      ? `${config.parentCitySlug === 'bratislava' ? 'Bratislava' : 'Košice'} - ${config.cityPartName}` : config.cityName;
    const official = municipalityRegionalMap2026.areas.find((area) => area.regionSlug === config.regionSlug
      && area.municipalityName === municipalityName);
    if (official) {
      const expected = official.regionalDistrictCodes.map((code) => Number(code.slice(1))).sort((a, b) => a - b);
      const actual = regionalDistricts.filter((district) => municipalityRegionalDistrictIds.includes(district.id))
        .map((district) => district.number).sort((a, b) => a - b);
      if (expected.length !== actual.length || expected.some((number, index) => number !== actual[index])) {
        throw new Error(`Municipality regional districts do not match official map: ${config.citySlug}/${config.year}`);
      }
    }
  }
  const cityDistricts = config.cityDistrictIds.map((id) => {
    const district = cycle.districts.find((item) => item.id === id && item.kind === 'city');
    if (!district) throw new Error(`Unknown city district: ${id}`);
    return district;
  });
  if (new Set(config.cityDistrictIds).size !== cityDistricts.length) throw new Error(`Duplicate city district in ${config.citySlug}/${config.year}`);

  const elections = (Object.entries(config.contestIds) as Array<[ElectionId, string]>).map(([kind, contestId]) => {
    const matches = cycle.elections.filter((election) => election.contestId === contestId && election.id === kind);
    if (matches.length !== 1) throw new Error(`Expected exactly one ${kind} contest: ${contestId}`);
    return matches[0]!;
  });
  if (new Set(elections.map((election) => election.contestId)).size !== 4) throw new Error(`Duplicate contest in ${config.citySlug}/${config.year}`);
  for (const election of elections) {
    if (!election.electionDate.startsWith(`${config.year}-`)) {
      throw new Error(`Election date ${election.electionDate} does not match context year ${config.year}`);
    }
  }

  const cityDistrictIds = new Set(config.cityDistrictIds);
  for (const candidacy of cycle.candidacies.filter((item) => item.contestId === config.contestIds['city-council'])) {
    if (!cityDistrictIds.has(candidacy.districtId ?? '')) {
      throw new Error(`Unlisted city district in ${candidacy.contestId}: ${candidacy.districtId ?? '<missing>'}`);
    }
  }
  const candidacies = cycle.candidacies.filter((candidacy) => {
    if (candidacy.contestId !== config.contestIds[candidacy.electionId]) return false;
    if (candidacy.electionId === 'city-council') return cityDistrictIds.has(candidacy.districtId ?? '');
    if (candidacy.electionId === 'region-council') return regionalDistrictIds.includes(candidacy.districtId ?? '');
    return candidacy.districtId === undefined;
  });
  const candidateIds = new Set(candidacies.map((candidacy) => candidacy.candidateId));
  const candidates = cycle.candidates.filter((candidate) => candidateIds.has(candidate.id));
  if (candidates.length !== candidateIds.size) throw new Error(`Unknown candidate in ${config.citySlug}/${config.year}`);
  const claims = cycle.claims.filter((claim) => candidateIds.has(claim.candidateId));
  const researchCoverage = cycle.researchCoverage.filter((coverage) => candidateIds.has(coverage.candidateId));
  const campaignFinance = cycle.campaignFinance.filter((record) => candidateIds.has(record.candidateId));
  const partyIds = new Set(campaignFinance.flatMap((record) => record.partyIds));
  const financeParties = cycle.financeParties.filter((party) => partyIds.has(party.id));
  for (const record of [...campaignFinance, ...financeParties]) {
    if (record.checkedAt > config.snapshotDate) throw new Error(`Finance verification exceeds snapshot: ${record.id}`);
  }
  const districts = [...cityDistricts, ...regionalDistricts];
  const referencedSourceIds = new Set([
    ...candidates.flatMap((candidate) => [
      ...candidate.sourceIds,
      ...(candidate.images ?? []).flatMap((image) => [image.licenseSourceId, ...(image.permissionSourceId ? [image.permissionSourceId] : [])]),
    ]),
    ...candidacies.flatMap((candidacy) => [...candidacy.sourceIds, ...(electionResult(config.year, config.regionSlug, candidacy.id)?.sourceIds ?? [])]),
    ...claims.flatMap((claim) => claim.sourceIds),
    ...researchCoverage.flatMap((coverage) => coverage.sourceIds),
    ...campaignFinance.flatMap(financeSourceIds),
    ...financeParties.flatMap(partyFinanceSourceIds),
    ...districts.flatMap((district) => [...district.sourceIds, ...district.pollingStations.map((station) => station.sourceId)]),
    ...elections.flatMap((election) => election.sourceIds),
  ]);
  const parentCity = config.parentCitySlug ?? config.citySlug;
  const metropolitan = config.year === 2026 && (
    (config.regionSlug === 'bratislavsky-kraj' && parentCity === 'bratislava')
    || (config.regionSlug === 'kosicky-kraj' && parentCity === 'kosice')
  );
  if (metropolitan) {
    if (!cycle.sources.some((source) => source.id === 'metropolitan-ballots-2026')) throw new Error('Missing metropolitan voting instructions');
    referencedSourceIds.add('metropolitan-ballots-2026');
  }
  if (metropolitan && !config.parentCitySlug) {
    const sourceId = `metropolitan-city-districts-${config.citySlug}-2026`;
    if (!cycle.sources.some((source) => source.id === sourceId)) throw new Error(`Missing city council district source: ${sourceId}`);
    referencedSourceIds.add(sourceId);
  }
  if (config.year === 2026 && config.regionSlug === 'kosicky-kraj' && config.citySlug === 'kosice') {
    if (!cycle.sources.some((source) => source.id === 'kosice-okolie-district-seat-2023')) throw new Error('Missing district seat source');
    referencedSourceIds.add('kosice-okolie-district-seat-2023');
  }
  const scopedSources = cycle.sources.filter((source) => referencedSourceIds.has(source.id));
  return {
    ...config,
    regionalDistrictIds, municipalityRegionalDistrictIds,
    basePath: `/${config.citySlug}/${config.year}/`,
    data: { candidates, candidacies, claims, sources: scopedSources, districts, elections, researchCoverage, campaignFinance, financeParties },
  };
}

export async function loadElectionContext({ citySlug, year }: { citySlug: string; year: number }): Promise<ElectionContext> {
  const matches = (await listElectionContextConfigs()).filter((config) => config.citySlug === citySlug && config.year === year);
  if (matches.length !== 1) throw new Error(`Unknown or ambiguous election context: ${citySlug}/${year}`);
  const config = matches[0]!;
  return assembleElectionContext(await loadElectionCycle(year, config.regionSlug, {
    draftCitySlug: config.status === 'draft' ? config.citySlug : null,
  }), config);
}

export async function listPublishedElectionContexts(): Promise<ElectionContext[]> {
  const published = (await listElectionContextConfigs()).filter((config) => config.status === 'published');
  const cycles = new Map<string, Promise<GuideData>>();
  return Promise.all(published.map((config) => {
    const key = `${config.year}/${config.regionSlug}`;
    let cycle = cycles.get(key);
    if (!cycle) {
      cycle = loadElectionCycle(config.year, config.regionSlug, { draftCitySlug: null });
      cycles.set(key, cycle);
    }
    return cycle.then((data) => assembleElectionContext(data, config));
  }));
}

// Transitional API for existing editorial tests; public pages use loadElectionContext.
export async function loadGuideData(): Promise<GuideData> {
  return (await loadElectionContext({ citySlug: 'liptovsky-mikulas', year: 2026 })).data;
}
