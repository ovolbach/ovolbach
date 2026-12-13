import { writeFile } from 'node:fs/promises';
import { listPublishedElectionContexts } from '../src/lib/load-guide-data';
import { publishedProfileRoutes } from '../src/lib/regional-context';
import { assignProfilePaths } from '../src/lib/profile-slugs';

const routes = publishedProfileRoutes(await listPublishedElectionContexts());
const profiles = routes.map(({ context, candidateId, path }) => ({
  key: `${context.year}/${context.regionSlug}/${candidateId}`,
  path,
  candidate: context.data.candidates.find((row) => row.id === candidateId)!,
}));
const paths = assignProfilePaths(profiles);
const changed = profiles.filter((profile) => paths[profile.key] !== profile.path).length;

await writeFile('src/data/profile-canonical-paths.json', `${JSON.stringify(paths, null, 2)}\n`);
console.log(`${profiles.length} canonical profile paths, ${changed} URLs updated`);
