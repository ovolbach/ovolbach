import { describe, expect, it } from 'vitest';
import paths from '../../src/data/profile-canonical-paths.json';
import { listPublishedElectionContexts } from '../../src/lib/load-guide-data';
import { assignProfilePaths } from '../../src/lib/profile-slugs';
import { publishedProfileRoutes } from '../../src/lib/regional-context';
import candidates from '../../src/data/elections/2026/zilinsky-kraj/candidates.json';

function slugifyName(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');
}

describe('public candidate URLs', () => {
  it('pins the clean URLs of all published profiles independently of input order', async () => {
    const routes = publishedProfileRoutes(await listPublishedElectionContexts());
    const profiles = routes.map(({ context, candidateId, path }) => ({
      key: `${context.year}/${context.regionSlug}/${candidateId}`,
      path,
      candidate: context.data.candidates.find((row) => row.id === candidateId)!,
    }));
    expect(routes).toHaveLength(7465);
    expect(new Set(routes.map((route) => route.path)).size).toBe(routes.length);
    expect(Object.fromEntries(profiles.map(({ key, path }) => [key, path]))).toEqual(paths);
    expect(assignProfilePaths(profiles.toReversed())).toEqual(paths);
    expect(paths['2026/bratislavsky-kraj/draft-bsk-region-chair-0-3'])
      .toBe('/bratislavsky-kraj/2026/kandidat/jan-chalabala/');
    expect(routes.filter((route) => route.path.includes('/kandidat/pavol-krizo-')).map((route) => route.path).sort())
      .toEqual([1, 2, 3].map((number) => `/lucenec/2026/kandidat/pavol-krizo-${number}/`));
  });

  it('numbers collisions by stable ID and reserves existing addresses and literal names', () => {
    const candidate = candidates[0]!;
    const place = '/example/2026/kandidat';
    const records = [
      { key: 'city/c', path: `${place}/jan-draft-3/`, candidate: { ...candidate, givenName: 'Ján', familyName: 'Maly' } },
      { key: 'city/a', path: `${place}/jan-maly/`, candidate: { ...candidate, givenName: 'Ján', familyName: 'Malý' } },
      { key: 'city/b', path: `${place}/jan-draft-2/`, candidate: { ...candidate, givenName: 'Jan', familyName: 'Maly' } },
      { key: 'city/d', path: `${place}/jan-maly-1/`, candidate: { ...candidate, givenName: 'Jan', familyName: 'Maly 1' } },
      { key: 'region/a', path: '/region/2026/kandidat/jan-draft-2/', candidate: { ...candidate, givenName: 'Jan', familyName: 'Maly' } },
    ];
    expect(assignProfilePaths(records)).toEqual({
      'city/a': `${place}/jan-maly/`,
      'city/b': `${place}/jan-maly-2/`,
      'city/c': `${place}/jan-maly-3/`,
      'city/d': `${place}/jan-maly-1/`,
      'region/a': '/region/2026/kandidat/jan-maly/',
    });
  });

  it('uses readable name slugs and disambiguates all namesakes', () => {
    const urbanovic = candidates.filter((candidate) => slugifyName(`${candidate.givenName} ${candidate.familyName}`) === 'rudolf-urbanovic');
    expect(urbanovic.map((candidate) => candidate.slug).sort()).toEqual([
      'rudolf-urbanovic-ing',
      'rudolf-urbanovic-ma',
    ]);
    const stanovsky = candidates.filter((candidate) => slugifyName(`${candidate.givenName} ${candidate.familyName}`) === 'martin-stanovsky');
    expect(stanovsky.map((candidate) => candidate.slug).sort()).toEqual(['martin-stanovsky-30', 'martin-stanovsky-53']);
    const groups = new Map<string, typeof candidates>();
    for (const candidate of candidates) {
      const name = slugifyName(`${candidate.givenName} ${candidate.familyName}`);
      groups.set(name, [...(groups.get(name) ?? []), candidate]);
    }
    for (const [name, people] of groups) {
      if (people.length === 1) expect(people[0]!.slug, people[0]!.id).toBe(name);
      else {
        expect(new Set(people.map((row) => row.slug)).size).toBe(people.length);
        for (const person of people) expect(person.slug, person.id).toMatch(new RegExp(`^${name}(?:-[a-z0-9-]+)?$`));
      }
    }
  });
});
