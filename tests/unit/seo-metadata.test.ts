import { describe, expect, it } from 'vitest';
import { listElectionContextConfigs, assembleElectionContext, loadElectionCycle, loadElectionContext } from '../../src/lib/load-guide-data';
import { getOfficialCandidacies } from '../../src/lib/official-facts';
import { candidateSeoMetadata, profileSeoMetadata }  from '../../src/lib/seo-metadata';

import { publishedProfileRoutes } from '../../src/lib/regional-context';

describe('source-grounded candidate SEO descriptions', () => {
  it('omits titles when the complete election and district exceed the description limit', async () => {
    const context = await loadElectionContext({ citySlug: 'zilina', year: 2026 });
    for (const id of ['za-jozef-augustin', 'za-veronika-barcikova']) {
      const candidate = context.data.candidates.find((row) => row.id === id)!;
      const candidacies = getOfficialCandidacies(context.data, id);
      const metadata = candidateSeoMetadata(candidate, context.data.candidates, candidacies, context.cityName, context.year);
      expect(metadata.description.length).toBeLessThanOrEqual(165);
      expect(metadata.description).toContain(`${candidate.givenName} ${candidate.familyName}:`);
      expect(metadata.description).toContain(candidacies[0]!.district!.toLowerCase());
      expect(metadata.title).toBe(`${candidate.givenName} ${candidate.familyName} | Žilina 2026`);
    }
  });
});


it('keeps bounded, unique titles across every planned 2026 profile route', async () => {
  const configs = (await listElectionContextConfigs()).filter(config => config.year === 2026);
  const regions = new Set(configs.map(config => config.regionSlug));
  const cycles = new Map(await Promise.all([...regions].map(async region =>
    [region, await loadElectionCycle(2026, region, { allDrafts: true })] as const)));
  const contexts = configs.map(config => assembleElectionContext(cycles.get(config.regionSlug)!, { ...config, status: 'published' }));
  const routes = publishedProfileRoutes(contexts);
  const metadata = profileSeoMetadata(routes);
  expect(metadata.size).toBe(routes.length);
  expect(new Set([...metadata.values()].map(entry => entry.title)).size).toBe(routes.length);
  expect([...metadata.values()].filter(entry => entry.title.length > 60)).toEqual([]);
  const sameNames = routes.filter(({ path }) => /^\/banovce-nad-bebravou\/2026\/kandidat\/milan-duracka-[1-3]\/$/u.test(path))
    .map(({ path }) => metadata.get(path)!);
  expect(sameNames).toHaveLength(3);
  expect(sameNames.map(entry => entry.title).join(' ')).toContain('primátor');
  expect(sameNames.map(entry => entry.title).join(' ')).toContain('MsZ');
  expect(sameNames.map(entry => entry.title).join(' ')).toContain('Ing. Milan ĎURAČKA');
}, 30_000);
