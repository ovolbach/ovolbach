import { listPublishedElectionContexts, type ElectionContext } from './load-guide-data';
import type { District, GuideData } from './schemas';
import type { AdministrativeDistrict } from './administrative-districts';
import regionalDistrictMap2026 from '../../research/administrative-districts-2026-regional-map.json' with { type: 'json' };
// Published paths are assigned once per identity, including numeric disambiguators.
import registeredProfilePaths from '../data/profile-canonical-paths.json' with { type: 'json' };

const canonicalProfilePaths: Readonly<Record<string, string>> = registeredProfilePaths;

export interface RegionalElectionContext {
  kind: 'regional';
  regionSlug: string;
  regionName: string;
  year: number;
  partialResearch?: true;
  snapshotDate: string;
  basePath: string;
  citySlugs: string[];
  comparisonCandidateIds: string[];
  data: GuideData;
}

export type ProfilePageContext = ElectionContext | RegionalElectionContext;

export function regionalCandidacyUpdates(context: Pick<RegionalElectionContext, 'year' | 'data'>) {
  return context.data.claims.filter((claim) => claim.category === 'basic' && claim.kind === 'official_outcome'
    && claim.period?.startsWith(`${context.year}-`))
    .toSorted((a, b) => (b.period ?? '').localeCompare(a.period ?? '', 'sk'));
}

export interface CityCatalogueGroup {
  regionSlug: string;
  regionName: string;
  year: number;
  basePath: string;
  cities: ElectionContext[];
}

export function groupCityCatalogue(contexts: readonly ElectionContext[]): CityCatalogueGroup[] {
  const groups = new Map<string, CityCatalogueGroup>();
  for (const city of contexts.filter((row) => row.status === 'published')) {
    const key = `${city.regionSlug}/${city.year}`;
    let group = groups.get(key);
    if (!group) {
      group = { regionSlug: city.regionSlug, regionName: city.regionName, year: city.year,
        basePath: `/${city.regionSlug}/${city.year}/`, cities: [] };
      groups.set(key, group);
    }
    group.cities.push(city);
  }
  for (const group of groups.values()) group.cities.sort((a, b) => a.cityName.localeCompare(b.cityName, 'sk'));
  return [...groups.values()].sort((a, b) => a.regionName.localeCompare(b.regionName, 'sk') || b.year - a.year);
}

export function publishedRegionalDistricts(contexts: readonly ElectionContext[]): Array<{ city: ElectionContext; district: District }> {
  const districts = new Map<string, { city: ElectionContext; district: District }>();
  for (const city of contexts.filter((context) => context.status === 'published')) {
    for (const id of city.regionalDistrictIds ?? [city.regionalDistrictId]) {
      const district = city.data.districts.find((row) => row.id === id && row.kind === 'region');
      if (!district) throw new Error(`Missing regional district: ${id}`);
      const previous = districts.get(id);
      if (previous && JSON.stringify(previous.district) !== JSON.stringify(district)) {
        throw new Error(`Conflicting regional district: ${id}`);
      }
      if (!previous) districts.set(id, { city, district });
    }
  }
  return [...districts.values()].sort((left, right) => left.district.number - right.district.number);
}

export function publishedRegionalDistrictsForAdministrativeDistrict(
  administrativeDistrict: AdministrativeDistrict, year: number, contexts: readonly ElectionContext[],
): Array<{ city: ElectionContext; district: District }> {
  if (year !== 2026) return [];
  const mapping = regionalDistrictMap2026.districts.find((row) => row.districtId === administrativeDistrict.id
    && row.regionSlug === administrativeDistrict.regionSlug);
  if (!mapping) throw new Error(`Missing administrative district mapping: ${administrativeDistrict.id}`);
  const numbers = new Set(mapping.regionalElectoralDistricts.map((row) => {
    const number = /^Volebný obvod č\. (\d+)$/u.exec(row.name)?.[1];
    if (!number) throw new Error(`Invalid regional electoral district: ${row.name}`);
    return Number(number);
  }));
  const districts = publishedRegionalDistricts(contexts.filter((city) => city.year === year
    && city.regionSlug === administrativeDistrict.regionSlug))
    .filter(({ district }) => numbers.has(district.number));
  const seen = new Set<number>();
  for (const { district } of districts) {
    if (seen.has(district.number)) throw new Error(`Conflicting regional district number: ${district.number}`);
    seen.add(district.number);
  }
  return districts;
}

export function isRegionalContext(context: ProfilePageContext): context is RegionalElectionContext {
  return 'kind' in context && context.kind === 'regional';
}

export function assembleRegionalContext(contexts: ElectionContext[]): RegionalElectionContext {
  const published = contexts.filter((context) => context.status === 'published');
  const first = published[0];
  if (!first) throw new Error('Regional context needs a published municipality');
  if (published.some((context) => context.year !== first.year || context.regionSlug !== first.regionSlug)) {
    throw new Error('Regional context cannot combine different election cycles');
  }
  const merged = {} as GuideData;
  for (const key of Object.keys(first.data) as Array<keyof GuideData>) {
    const rows = new Map<string, GuideData[typeof key][number]>();
    for (const context of published) for (const row of context.data[key]) {
      const id = 'contestId' in row && key === 'elections' ? row.contestId : row.id;
      const previous = rows.get(id);
      if (previous && JSON.stringify(previous) !== JSON.stringify(row)) throw new Error(`Conflicting ${key} record: ${id}`);
      rows.set(id, row);
    }
    (merged as Record<keyof GuideData, unknown[]>)[key] = [...rows.values()];
  }
  const candidateIds = new Set(merged.candidacies.filter((row) => row.electionId === 'region-chair').map((row) => row.candidateId));
  const candidacies = merged.candidacies.filter((row) => candidateIds.has(row.candidateId));
  const contestIds = new Set(candidacies.map((row) => row.contestId));
  const districtIds = new Set(candidacies.flatMap((row) => row.districtId ? [row.districtId] : []));
  const campaignFinance = merged.campaignFinance.filter((row) => candidateIds.has(row.candidateId));
  const partyIds = new Set(campaignFinance.flatMap((row) => row.partyIds));
  const snapshotDate = published.map((context) => context.snapshotDate).sort().at(-1)!;
  const financeParties = merged.financeParties.filter((row) => partyIds.has(row.id));
  for (const row of [...campaignFinance, ...financeParties]) {
    if (row.checkedAt > snapshotDate) throw new Error(`Finance verification exceeds snapshot: ${row.id}`);
  }
  return {
    kind: 'regional', regionSlug: first.regionSlug, regionName: first.regionName, year: first.year,
    ...(published.some((context) => context.partialResearch) ? { partialResearch: true as const } : {}),
    snapshotDate, basePath: `/${first.regionSlug}/${first.year}/`,
    citySlugs: [...new Set(published.map((context) => context.citySlug))].sort(),
    comparisonCandidateIds: merged.candidates.filter((candidate) => candidateIds.has(candidate.id) ||
      canonicalProfilePaths[`${first.year}/${first.regionSlug}/${candidate.id}`]?.startsWith(`/${first.regionSlug}/${first.year}/`))
      .map((candidate) => candidate.id),
    data: {
      candidates: merged.candidates.filter((row) => candidateIds.has(row.id)), candidacies,
      claims: merged.claims.filter((row) => candidateIds.has(row.candidateId)),
      researchCoverage: merged.researchCoverage.filter((row) => candidateIds.has(row.candidateId)),
      campaignFinance, financeParties, sources: merged.sources,
      elections: merged.elections.filter((row) => contestIds.has(row.contestId)),
      districts: merged.districts.filter((row) => districtIds.has(row.id)),
    },
  };
}

export function regionalContexts(contexts: ElectionContext[]): RegionalElectionContext[] {
  const groups = new Map<string, ElectionContext[]>();
  for (const context of contexts.filter((row) => row.status === 'published')) {
    const key = `${context.regionSlug}/${context.year}`;
    const group = groups.get(key) ?? [];
    group.push(context);
    groups.set(key, group);
  }
  return [...groups.values()].map(assembleRegionalContext);
}

export async function listPublishedRegionalContexts(): Promise<RegionalElectionContext[]> {
  return regionalContexts(await listPublishedElectionContexts());
}

export function candidateProfilePath(context: ProfilePageContext, candidateId: string): string {
  const candidate = context.data.candidates.find((row) => row.id === candidateId);
  if (!candidate) throw new Error(`Unknown candidate: ${candidateId}`);
  const registeredPath = canonicalProfilePaths[`${context.year}/${context.regionSlug}/${candidateId}`];
  if (registeredPath) return registeredPath;
  const regional = context.data.candidacies.some((row) => row.candidateId === candidateId && row.electionId === 'region-chair');
  const base = regional ? `/${context.regionSlug}/${context.year}/` : context.basePath;
  return `${base}kandidat/${candidate.slug}/`;
}

function mergeProfileRows<T>(existing: readonly T[], incoming: readonly T[], key: (row: T) => string): T[] {
  const rows = new Map(existing.map((row) => [key(row), row]));
  for (const row of incoming) {
    const id = key(row);
    const previous = rows.get(id);
    if (previous && JSON.stringify(previous) !== JSON.stringify(row)) throw new Error(`Conflicting profile record: ${id}`);
    if (!previous) rows.set(id, row);
  }
  return [...rows.values()];
}

function mergeCandidateContexts(owner: ElectionContext, contexts: readonly ElectionContext[], candidateId: string): ElectionContext {
  let data = owner.data;
  const candidate = owner.data.candidates.find((row) => row.id === candidateId)!;
  for (const context of contexts) {
    if (context === owner) continue;
    const match = context.data.candidates.find((row) => row.id === candidateId);
    if (!match) continue;
    if (JSON.stringify(match) !== JSON.stringify(candidate)) throw new Error(`Conflicting candidate: ${candidateId}`);
    const candidacies = context.data.candidacies.filter((row) => row.candidateId === candidateId);
    const contestIds = new Set(candidacies.map((row) => row.contestId));
    const districtIds = new Set(candidacies.flatMap((row) => row.districtId ? [row.districtId] : []));
    const finance = context.data.campaignFinance.filter((row) => row.candidateId === candidateId);
    const partyIds = new Set(finance.flatMap((row) => row.partyIds));
    data = {
      ...data,
      candidacies: mergeProfileRows(data.candidacies, candidacies, (row) => row.id),
      claims: mergeProfileRows(data.claims, context.data.claims.filter((row) => row.candidateId === candidateId), (row) => row.id),
      researchCoverage: mergeProfileRows(data.researchCoverage, context.data.researchCoverage.filter((row) => row.candidateId === candidateId), (row) => row.id),
      campaignFinance: mergeProfileRows(data.campaignFinance, finance, (row) => row.id),
      financeParties: mergeProfileRows(data.financeParties, context.data.financeParties.filter((row) => partyIds.has(row.id)), (row) => row.id),
      elections: mergeProfileRows(data.elections, context.data.elections.filter((row) => contestIds.has(row.contestId)), (row) => row.contestId),
      districts: mergeProfileRows(data.districts, context.data.districts.filter((row) => districtIds.has(row.id)), (row) => row.id),
      sources: mergeProfileRows(data.sources, context.data.sources, (row) => row.id),
    };
  }
  if (data === owner.data) return owner;
  return { ...owner, data, profileCitySlugs: [...new Set(contexts.map((context) => context.citySlug))].sort() };
}

export function publishedProfileRoutes(contexts: ElectionContext[]) {
  const published = contexts.filter((context) => context.status === 'published');
  const identities = new Map<string, { candidateId: string; path: string; contexts: ElectionContext[] }>();
  for (const context of published) for (const candidate of context.data.candidates) {
    const key = `${context.year}/${context.regionSlug}/${candidate.id}`;
    const path = candidateProfilePath(context, candidate.id);
    const previous = identities.get(key);
    if (previous && previous.path !== path) throw new Error(`Missing canonical profile path: ${key}`);
    if (previous) previous.contexts.push(context);
    else identities.set(key, { candidateId: candidate.id, path, contexts: [context] });
  }

  const regions = regionalContexts(published);
  const result = [] as Array<{ context: ProfilePageContext; candidateId: string; slug: string; path: string; routeSlug: string }>;
  for (const identity of identities.values()) {
    const slug = /\/kandidat\/([a-z0-9]+(?:-[a-z0-9]+)*)\/$/u.exec(identity.path)?.[1];
    if (!slug) throw new Error(`Invalid canonical profile path: ${identity.path}`);
    const region = regions.find((row) => identity.path.startsWith(row.basePath) && row.year === identity.contexts[0]!.year);
    if (region) {
      // An explicitly registered regional URL can also own a shared council profile.
      // Its available municipal contexts supply the person's complete ballot data.
      const regionalCandidate = region.data.candidates.find((row) => row.id === identity.candidateId);
      const owner = identity.contexts[0]!;
      const merged = regionalCandidate ? undefined : mergeCandidateContexts(owner, identity.contexts, identity.candidateId);
      const profileContext = merged ? { ...region, data: merged.data } : region;
      const candidate = profileContext.data.candidates.find((row) => row.id === identity.candidateId);
      if (!candidate) throw new Error(`Missing regional profile: ${identity.candidateId}`);
      if (`${region.basePath}kandidat/${slug}/` !== identity.path) throw new Error(`Invalid canonical profile path: ${identity.path}`);
      result.push({ context: profileContext, candidateId: candidate.id, slug, path: identity.path, routeSlug: region.regionSlug });
      continue;
    }
    const owner = identity.contexts.find((context) => identity.path.startsWith(context.basePath));
    if (!owner) throw new Error(`Missing canonical profile city: ${identity.path}`);
    const candidate = owner.data.candidates.find((row) => row.id === identity.candidateId)!;
    if (`${owner.basePath}kandidat/${slug}/` !== identity.path) throw new Error(`Invalid canonical profile path: ${identity.path}`);
    result.push({ context: mergeCandidateContexts(owner, identity.contexts, candidate.id), candidateId: candidate.id,
      slug, path: identity.path, routeSlug: owner.citySlug });
  }
  if (new Set(result.map((route) => route.path)).size !== result.length) throw new Error('Duplicate profile route');
  return result;
}


// Comparison pages include all profiles deliberately assigned a regional URL,
// while the regional overview continues to list only chair candidates.
export function regionalComparisonData(region: ProfilePageContext, routes: ReturnType<typeof publishedProfileRoutes>): GuideData {
  if (!isRegionalContext(region)) throw new Error('Regional comparison needs a regional context');
  let data = region.data;
  for (const route of routes) {
    if (!isRegionalContext(route.context) || route.context.regionSlug !== region.regionSlug || route.context.year !== region.year) continue;
    const source = route.context.data;
    const id = route.candidateId;
    const candidacies = source.candidacies.filter((row) => row.candidateId === id);
    const districtIds = new Set(candidacies.flatMap((row) => row.districtId ? [row.districtId] : []));
    const contestIds = new Set(candidacies.map((row) => row.contestId));
    const finance = source.campaignFinance.filter((row) => row.candidateId === id);
    const partyIds = new Set(finance.flatMap((row) => row.partyIds));
    data = {
      ...data,
      candidates: mergeProfileRows(data.candidates, source.candidates.filter((row) => row.id === id), (row) => row.id),
      candidacies: mergeProfileRows(data.candidacies, candidacies, (row) => row.id),
      claims: mergeProfileRows(data.claims, source.claims.filter((row) => row.candidateId === id), (row) => row.id),
      researchCoverage: mergeProfileRows(data.researchCoverage, source.researchCoverage.filter((row) => row.candidateId === id), (row) => row.id),
      campaignFinance: mergeProfileRows(data.campaignFinance, finance, (row) => row.id),
      financeParties: mergeProfileRows(data.financeParties, source.financeParties.filter((row) => partyIds.has(row.id)), (row) => row.id),
      elections: mergeProfileRows(data.elections, source.elections.filter((row) => contestIds.has(row.contestId)), (row) => row.contestId),
      districts: mergeProfileRows(data.districts, source.districts.filter((row) => districtIds.has(row.id)), (row) => row.id),
    };
  }
  return data;
}
