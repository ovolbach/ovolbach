import { assembleElectionContext, listElectionContextConfigs, loadElectionCycle } from '../src/lib/load-guide-data';
import { validateDataset } from '../src/lib/validate-dataset';
import { listPublishedRegionalContexts } from '../src/lib/regional-context';
import type { GuideData } from '../src/lib/schemas';
import { electionResult } from '../src/lib/election-results';
import { isApprovedPublicFinance } from '../src/lib/public-finance-approval';
import approvals from '../research/2026-national-publication-approvals.json' with { type: 'json' };

const modeArgument = process.argv.find((argument) => argument.startsWith('--mode='));

if (modeArgument !== '--mode=draft' && modeArgument !== '--mode=release') throw new Error('Expected --mode=draft or --mode=release');
const mode = modeArgument.slice('--mode='.length) as 'draft' | 'release';
const configs = await listElectionContextConfigs();
if (configs.length === 0) throw new Error('No election contexts configured');
if (mode === 'release' && !configs.some((config) => config.status === 'published')) throw new Error('No published election contexts configured');

const cycles = new Map<string, Awaited<ReturnType<typeof loadElectionCycle>>>();
const publishedCycles = new Map<string, Awaited<ReturnType<typeof loadElectionCycle>>>();
const partialCycles = new Set(configs.filter((config) => config.partialResearch).map((config) => `${config.year}/${config.regionSlug}`));
const withheldNumbers = new Set(approvals.withheldBallotNumbers.map((record) => record.candidacyId));
let issueCount = 0;

function checkPublicSupplement(region: string, data: GuideData, base: GuideData) {
  const fullResearch = new Set(base.researchCoverage.filter((row) => row.category !== 'basic').map((row) => row.candidateId));
  const sectionKey = (candidateId: string, category: string) => `${candidateId}/${category}`;
  const approvedSections = new Map<string, Set<string>>();
  for (const row of approvals.additionalSections) {
    if (row.region !== region || !row.candidateId) continue;
    const key = sectionKey(row.candidateId, row.category);
    const approvedClaims = approvedSections.get(key) ?? new Set<string>();
    for (const claimId of row.claimIds ?? []) approvedClaims.add(claimId);
    approvedSections.set(key, approvedClaims);
  }
  const report = (issue: string, id: string) => {
    console.error(region, issue, id);
    issueCount++;
  };
  const supplemental = (row: { candidateId: string; category: string }) =>
    row.category !== 'basic' && !fullResearch.has(row.candidateId);
  for (const row of data.claims.filter(supplemental)) {
    if (!approvedSections.get(sectionKey(row.candidateId, row.category))?.has(row.id)) {
      report('unapproved_public_claim', row.id);
    }
  }
  for (const row of data.researchCoverage.filter(supplemental)) {
    if (!approvedSections.has(sectionKey(row.candidateId, row.category))) {
      report('unapproved_public_coverage', row.id);
    }
  }
  for (const row of data.campaignFinance) {
    if (!fullResearch.has(row.candidateId) && !isApprovedPublicFinance(
      region, row, approvals.additionalFinance, approvals.receiptDigests, undefined, data.sources,
    )) report('unapproved_public_candidate_finance', row.id);
  }
  for (const approval of approvals.additionalFinance.filter((item) => item.region === region)) {
    const record = data.campaignFinance.find((item) => item.id === approval.financeId
      && item.candidateId === approval.candidateId);
    if (!record) report('missing_approved_public_candidate_finance', approval.financeId);
    else if (!isApprovedPublicFinance(region, record, approvals.additionalFinance, approvals.receiptDigests, undefined, data.sources)) {
      report('invalid_public_candidate_finance_approval', approval.financeId);
    }
  }
  const claims = new Map(data.claims.map((row) => [row.id, row]));
  for (const [section, ids] of approvedSections) {
    for (const id of ids) {
      const row = claims.get(id);
      if (!row || section !== sectionKey(row.candidateId, row.category)) report('missing_approved_claim', id);
    }
  }
}
for (const config of configs) {
  const key = `${config.year}/${config.regionSlug}`;
  let cycle = cycles.get(key);
  if (!cycle) {
    cycle = await loadElectionCycle(config.year, config.regionSlug, { allDrafts: true });
    cycles.set(key, cycle);
    for (const issue of validateDataset(cycle, partialCycles.has(key) ? 'public' : 'draft')) {
      console.error([key, issue.code, issue.recordId, issue.referenceId].filter(Boolean).join(' '));
      issueCount++;
    }
  }
  try {
    let contextCycle = config.status === 'published' ? publishedCycles.get(key) : undefined;
    if (!contextCycle) {
      contextCycle = await loadElectionCycle(config.year, config.regionSlug, {
        draftCitySlug: config.status === 'draft' ? config.citySlug : null,
      });
      if (config.status === 'published') {
        publishedCycles.set(key, contextCycle);
        if (mode === 'release' && config.year === 2026 && partialCycles.has(key)) {
          const base = await loadElectionCycle(config.year, config.regionSlug, { baseOnly: true });
          checkPublicSupplement(config.regionSlug, contextCycle, base);
        }
      }
    }
    const context = assembleElectionContext(contextCycle, config);
    const contextMode = config.partialResearch ? 'public' : mode === 'release' && config.status === 'published' ? 'release' : 'draft';
    if (mode === 'release' && config.year === 2026 && config.status === 'published') {
      const official = new Set(context.data.sources.filter((source) => source.type === 'official').map((source) => source.id));
      for (const candidacy of context.data.candidacies) {
        const result = electionResult(config.year, config.regionSlug, candidacy.id);
        const issue = !candidacy.sourceIds.some((id) => official.has(id)) ? 'missing_official_candidacy_source'
          : !result?.sourceIds.some((id) => official.has(id)) ? 'missing_official_result'
          : (candidacy.ballotNumber === undefined) !== withheldNumbers.has(candidacy.id) ? 'unexpected_ballot_number_visibility'
          : undefined;
        if (issue) {
          console.error(context.basePath, issue, candidacy.id);
          issueCount++;
        }
      }
    }
    for (const issue of validateDataset(context.data, contextMode)) {
      console.error([context.basePath, issue.code, issue.recordId, issue.referenceId].filter(Boolean).join(' '));
      issueCount++;
    }
  } catch (error) {
    console.error(`${config.citySlug}/${config.year}: ${error instanceof Error ? error.message : error}`);
    issueCount++;
  }
}
const regions = await listPublishedRegionalContexts();
for (const context of regions) for (const issue of validateDataset(context.data, context.partialResearch ? 'public' : mode)) {
  console.error([context.basePath, issue.code, issue.recordId, issue.referenceId].filter(Boolean).join(' '));
  issueCount++;
}
console.log(`cycles=${cycles.size} contexts=${configs.length} published=${configs.filter((config) => config.status === 'published').length} regional=${regions.length} issues=${issueCount}`);
if (issueCount > 0) process.exitCode = 1;
