import { buildCoverageReport, parseCoverageCliFilter, RESEARCH_CATEGORIES } from '../src/lib/research-report';
import { assembleElectionContext, listElectionContextConfigs, listPublishedElectionContexts, loadElectionCycle } from '../src/lib/load-guide-data';

try {
  const args = process.argv.slice(2);
  const includeDrafts = args.includes('--include-drafts');
  const summary = args.includes('--summary');
  if (args.filter((arg) => arg === '--include-drafts').length > 1 || args.filter((arg) => arg === '--summary').length > 1) {
    throw new Error('Flags may each appear only once');
  }
  const cityArgs = args.filter((arg) => arg.startsWith('--city='));
  const yearArgs = args.filter((arg) => arg.startsWith('--year='));
  if (cityArgs.length > 1 || yearArgs.length > 1) throw new Error('City and year filters may each appear only once');
  const city = cityArgs[0]?.slice('--city='.length);
  const year = yearArgs[0] ? Number(yearArgs[0].slice('--year='.length)) : undefined;
  if (city !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(city)) throw new Error(`Invalid city filter: ${city}`);
  if (yearArgs.length && (!Number.isInteger(year) || year! < 2000 || year! > 2100)) throw new Error(`Invalid year filter: ${yearArgs[0]}`);
  const filter = parseCoverageCliFilter(args.filter((arg) => !arg.startsWith('--city=') && !arg.startsWith('--year=')
    && arg !== '--include-drafts' && arg !== '--summary'));
  const matches = (context: { citySlug: string; year: number }) =>
    (city === undefined || context.citySlug === city) && (year === undefined || context.year === year);
  const configs = includeDrafts ? (await listElectionContextConfigs()).filter(matches) : [];
  const cycleKeys = new Map(configs.map((config) => [`${config.year}/${config.regionSlug}`, config]));
  const cycles = new Map(await Promise.all([...cycleKeys.entries()].map(async ([key, config]) =>
    [key, await loadElectionCycle(config.year, config.regionSlug, { allDrafts: true })] as const)));
  const contexts = includeDrafts
    ? configs.map((config) => assembleElectionContext(cycles.get(`${config.year}/${config.regionSlug}`)!, config))
    : (await listPublishedElectionContexts()).filter(matches);
  if (contexts.length === 0) throw new Error(`No ${includeDrafts ? 'published or draft' : 'published'} contexts match city/year filters`);

  let pending = 0;
  for (const context of contexts) {
    const report = buildCoverageReport(context.data, filter, Boolean(context.partialResearch) && !includeDrafts);
    if (summary) {
      const pendingByCategory = RESEARCH_CATEGORIES.map((category) => {
        const count = report.candidates.filter((candidate) => candidate.pendingCategories.includes(category)).length;
        return `${category}:${count}`;
      }).join(',');
      console.log(`${context.basePath} status=${context.status} candidates=${report.candidates.length} pending=${report.totals.pending} pendingByCategory=${pendingByCategory}`);
    } else {
      console.log(context.basePath);
      console.table(report.candidates.map((candidate) => ({
        candidate: candidate.displayName,
        found: candidate.totals.found,
        searched_none: candidate.totals.searched_none,
        not_applicable: candidate.totals.not_applicable,
        pending: candidate.totals.pending,
        pending_categories: candidate.pendingCategories.join(', '),
      })));
    }
    pending += report.totals.pending;
  }
  if (includeDrafts) console.log('scope=context-category coverageOnly=true sharedCandidatesMayRepeat=true');
  console.log(`${includeDrafts ? 'coverageReady' : 'releaseReady'}=${pending === 0} pending=${pending}`);
  if (pending > 0) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
