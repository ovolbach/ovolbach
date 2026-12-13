import { getOfficialCandidacies, type OfficialCandidacy } from './official-facts';
import type { Candidate, ElectionId } from './schemas';
import { isRegionalContext, type publishedProfileRoutes } from './regional-context';

const ELECTION_LABELS: Record<ElectionId, string> = {
  mayor: 'voľby primátora mesta',
  'city-council': 'voľby do mestského zastupiteľstva',
  'region-chair': 'voľby predsedu kraja',
  'region-council': 'voľby do krajského zastupiteľstva',
};

const BALLOT_LABELS: Record<ElectionId, string> = {
  mayor: 'primátor',
  'city-council': 'MsZ',
  'region-chair': 'predseda kraja',
  'region-council': 'VÚC',
};

const MAX_TITLE_LENGTH = 60;

function boundedTitle(name: string, city: string, year: number, label = ''): string {
  const place = city.replace(' samosprávny kraj', ' kraj');
  const cityPart = place.split(/ [-–] /u).at(-1) ?? place;
  const suffix = [`${city} ${year}`, `${place} ${year}`, `${cityPart} ${year}`, String(year)]
    .map(location => label ? `${location} · ${label}` : location)
    .find(location => `${name} | ${location}`.length <= MAX_TITLE_LENGTH);
  if (suffix) return `${name} | ${suffix}`;
  const shortest = label ? `${year} · ${label}` : String(year);
  return `${name.slice(0, MAX_TITLE_LENGTH - shortest.length - 4).trimEnd()}… | ${shortest}`;
}

export function candidateSeoMetadata(
  candidate: Candidate,
  allCandidates: Candidate[],
  candidacies: OfficialCandidacy[],
  cityName: string,
  year: number,
): { title: string; description: string } {
  const primary = candidacies[0];
  if (!primary) throw new Error(`${candidate.id}: candidate profile needs an official candidacy`);

  const plainName = `${candidate.givenName} ${candidate.familyName}`;
  const hasNamesake = allCandidates.some((other) => other.id !== candidate.id
    && `${other.givenName} ${other.familyName}` === plainName);
  const displayName = hasNamesake && `${candidate.displayName} | ${cityName} ${year}`.length <= MAX_TITLE_LENGTH
    ? candidate.displayName : plainName;
  const title = boundedTitle(displayName, cityName, year);

  const district = primary.district ? `, ${primary.district.toLowerCase()}` : '';
  const electionContext = `${ELECTION_LABELS[primary.electionId]}, ${cityName} ${year}${district}.`;
  const fullBase = `${candidate.displayName}: ${electionContext}`;
  const base = fullBase.length <= 165 ? fullBase : `${plainName}: ${electionContext}`;
  const subject = primary.affiliation ? ` Navrhujúci subjekt / postavenie: ${primary.affiliation}.` : '';
  const occupation = ` Povolanie v zozname: ${primary.occupationOfficial}.`;
  const description = base.length + subject.length + occupation.length <= 165
    ? base + subject + occupation
    : base.length + subject.length <= 165
      ? base + subject
      : base.length + occupation.length <= 165
        ? base + occupation
        : base;

  return { title, description };
}


export function profileSeoMetadata(routes: ReturnType<typeof publishedProfileRoutes>) {
  const metadata = new Map<string, ReturnType<typeof candidateSeoMetadata>>();
  const byTitle = new Map<string, Array<{ path: string; name: string; city: string; year: number; ballot: OfficialCandidacy }>>();
  for (const { context, candidateId, path } of routes) {
    const candidate = context.data.candidates.find(row => row.id === candidateId);
    if (!candidate) throw new Error(`Unknown candidate: ${candidateId}`);
    const ballots = getOfficialCandidacies(context.data, candidateId);
    if (isRegionalContext(context)) ballots.sort((a, b) => Number(b.electionId === 'region-chair') - Number(a.electionId === 'region-chair'));
    const city = isRegionalContext(context) ? context.regionName : context.cityName;
    const entry = candidateSeoMetadata(candidate, context.data.candidates, ballots, city, context.year);
    metadata.set(path, entry);
    const group = byTitle.get(entry.title) ?? [];
    group.push({ path, name: `${candidate.givenName} ${candidate.familyName}`, city, year: context.year, ballot: ballots[0]! });
    byTitle.set(entry.title, group);
  }
  const used = new Set([...byTitle].filter(([, group]) => group.length === 1).map(([title]) => title));
  for (const group of byTitle.values()) {
    if (group.length === 1) continue;
    for (const { path, name, city, year, ballot } of group.toSorted((a, b) => a.path.localeCompare(b.path, 'sk'))) {
      const district = ballot.district?.match(/\d+/u)?.[0];
      const label = `${BALLOT_LABELS[ballot.electionId]}${district ? ` ${district}` : ''}${ballot.ballotNumber === undefined ? '' : ` č. ${ballot.ballotNumber}`}`;
      let title = boundedTitle(name, city, year, label);
      let suffix = 2;
      while (used.has(title)) title = boundedTitle(name, city, year, `${label} (${suffix++})`);
      used.add(title);
      metadata.set(path, { ...metadata.get(path)!, title });
    }
  }
  return metadata;
}
