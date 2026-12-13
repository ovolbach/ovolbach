import {
  candidateSchema, candidacySchema, claimSchema, districtSchema, electionSchema,
  researchCoverageSchema, sourceSchema,
  campaignFinanceSchema, financePartySchema,
  type ClaimCategory, type GuideData, type ValidationIssue,
} from './schemas';
import { financeSourceIds, partyFinanceSourceIds } from './campaign-finance';

export type { GuideData, ValidationIssue } from './schemas';

const categories: ClaimCategory[] = [
  'basic', 'employment_business', 'public_office', 'previous_elections',
  'programme_statements', 'asset_declarations', 'media', 'controversies',
];

type CollectionName = keyof GuideData;

const schemas = {
  candidates: candidateSchema,
  candidacies: candidacySchema,
  claims: claimSchema,
  sources: sourceSchema,
  districts: districtSchema,
  elections: electionSchema,
  researchCoverage: researchCoverageSchema,
  campaignFinance: campaignFinanceSchema,
  financeParties: financePartySchema,
} as const;

function push(issues: ValidationIssue[], code: string, recordId: string, referenceId?: string) {
  issues.push(referenceId === undefined ? { code, recordId } : { code, recordId, referenceId });
}

function identifiers<T extends { id: string }>(
  records: T[],
  issues: ValidationIssue[],
) {
  const ids = new Set<string>();
  for (const record of records) {
    if (ids.has(record.id)) push(issues, 'duplicate_id', record.id, record.id);
    ids.add(record.id);
  }
  return ids;
}

function checkSourceIds(records: Array<{ id: string; sourceIds: string[] }>, sourceIds: Set<string>, issues: ValidationIssue[]) {
  for (const record of records) {
    for (const sourceId of record.sourceIds) {
      if (!sourceIds.has(sourceId)) push(issues, 'unknown_source', record.id, sourceId);
    }
  }
}

export function validateDataset(data: GuideData, mode: 'draft' | 'release' | 'public'): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const validated = {} as GuideData;

  for (const collection of Object.keys(schemas) as CollectionName[]) {
    const schema = schemas[collection];
    const rawRecords = data[collection];
    if (!Array.isArray(rawRecords)) {
      push(issues, 'invalid_schema', collection, collection);
      (validated as Record<CollectionName, unknown[]>)[collection] = [];
      continue;
    }
    const records: unknown[] = rawRecords;
    const validRecords: unknown[] = [];
    records.forEach((record, index) => {
      const result = schema.safeParse(record);
      if (!result.success) {
        const rawId = typeof record === 'object' && record !== null && 'id' in record && typeof record.id === 'string'
          ? record.id : `${collection}:${index}`;
        push(issues, 'invalid_schema', rawId, collection);
      } else {
        validRecords.push(result.data);
      }
    });
    (validated as Record<CollectionName, unknown[]>)[collection] = validRecords;
  }

  const sourceIds = identifiers(validated.sources, issues);
  const sourceByUrl = new Map<string, string>();
  for (const source of validated.sources) {
    const url = new URL(source.url).href;
    const prior = sourceByUrl.get(url);
    if (prior) push(issues, 'duplicate_source_url', source.id, prior);
    else sourceByUrl.set(url, source.id);
  }
  const candidateIds = identifiers(validated.candidates, issues);
  const districtIds = identifiers(validated.districts, issues);
  const contestIds = identifiers(validated.elections.map((election) => ({ id: election.contestId })), issues);
  identifiers(validated.candidacies, issues);
  identifiers(validated.claims, issues);
  identifiers(validated.researchCoverage, issues);
  identifiers(validated.campaignFinance, issues);
  const financePartyIds = identifiers(validated.financeParties, issues);

  const slugs = new Set<string>();
  for (const candidate of validated.candidates) {
    if (slugs.has(candidate.slug)) push(issues, 'duplicate_slug', candidate.id, candidate.slug);
    slugs.add(candidate.slug);
  }

  checkSourceIds(validated.candidates, sourceIds, issues);
  checkSourceIds(validated.candidacies, sourceIds, issues);
  checkSourceIds(validated.claims, sourceIds, issues);
  checkSourceIds(validated.districts, sourceIds, issues);
  checkSourceIds(validated.elections, sourceIds, issues);
  checkSourceIds(validated.researchCoverage, sourceIds, issues);
  checkSourceIds(validated.campaignFinance.map((record) => ({ id: record.id, sourceIds: financeSourceIds(record) })), sourceIds, issues);
  checkSourceIds(validated.financeParties.map((party) => ({ id: party.id, sourceIds: partyFinanceSourceIds(party) })), sourceIds, issues);
  const financeCandidateIds = new Set<string>();
  for (const record of validated.campaignFinance) {
    if (!candidateIds.has(record.candidateId)) push(issues, 'unknown_candidate', record.id, record.candidateId);
    if (financeCandidateIds.has(record.candidateId)) push(issues, 'duplicate_campaign_finance', record.id, record.candidateId);
    financeCandidateIds.add(record.candidateId);
    if (record.account.status === 'verified' && record.account.verificationMethod === 'register_exclusion' && record.account.exclusionEvidence) {
      const registerUrls = {
        mayor: 'https://www.minv.sk/swift_data/source/verejna_sprava/volby_a_referendum/150_oso/OSO26_ZZK-Starosta.xlsx',
        'city-council': 'https://www.minv.sk/swift_data/source/verejna_sprava/volby_a_referendum/150_oso/OSO26_ZZK-Poslanci.xlsx',
        'region-chair': 'https://www.minv.sk/swift_data/source/verejna_sprava/volby_a_referendum/140_vuc/VUC26_ZZK-Predseda.xlsx',
        'region-council': 'https://www.minv.sk/swift_data/source/verejna_sprava/volby_a_referendum/140_vuc/VUC26_ZZK-Poslanci.xlsx',
      };
      const evidence = record.account.exclusionEvidence;
      for (const register of evidence.registers) {
        const source = validated.sources.find((item) => item.id === register.sourceId);
        if (!source || source.type !== 'official' || source.url !== registerUrls[register.kind]) {
          push(issues, 'invalid_exclusion_register', record.id, register.sourceId);
        }
      }
      const candidate = validated.candidates.find((item) => item.id === record.candidateId);
      const retained = evidence.matches.find((item) => item.decision === 'retained');
      const nameKey = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('sk').replace(/\s+/g, ' ').trim();
      const ballotAges = validated.candidacies.filter((item) => item.candidateId === record.candidateId).map((item) => item.ageAtElection);
      if (candidate && retained && (nameKey(retained.name) !== nameKey(`${candidate.givenName} ${candidate.familyName}`)
        || ballotAges.some((age) => age !== retained.ageAtElection))) {
        push(issues, 'exclusion_identity_mismatch', record.id, record.candidateId);
      }
      const registerIds = new Set(evidence.registers.map((item) => item.sourceId));
      for (const match of evidence.matches) {
        if (!match.sourceIds.some((sourceId) => registerIds.has(sourceId))) push(issues, 'invalid_exclusion_match', record.id, match.candidateId);
      }
    }
    for (const partyId of record.partyIds) {
      const party = validated.financeParties.find((item) => item.id === partyId);
      if (!financePartyIds.has(partyId)) push(issues, 'unknown_finance_party', record.id, partyId);
      if (party && party.electionDate !== record.electionDate) push(issues, 'wrong_finance_cycle', record.id, partyId);
    }
    const candidacies = validated.candidacies.filter((item) => item.candidateId === record.candidateId);
    const nominationNames = new Set(candidacies.flatMap((item) => item.affiliations.flatMap((affiliation) => affiliation.split(',').map((name) => name.trim().toLocaleLowerCase('sk')))));
    const partyNames = new Set(validated.financeParties.filter((party) => record.partyIds.includes(party.id)).map((party) => party.name.toLocaleLowerCase('sk')));
    for (const name of nominationNames) {
      if (!partyNames.has(name)) push(issues, 'missing_finance_nomination', record.id, name);
    }
    for (const candidacy of candidacies) {
      const election = validated.elections.find((item) => item.contestId === candidacy.contestId);
      if (election && election.electionDate !== record.electionDate) push(issues, 'wrong_finance_cycle', record.id, candidacy.id);
      if ((candidacy.electionId === 'mayor' || candidacy.electionId === 'region-chair') && !record.headCandidacies.some((head) => head.office === candidacy.electionId && head.independent === candidacy.independent && candidacy.sourceIds.every((id) => head.sourceIds.includes(id)))) push(issues, 'missing_finance_head_candidacy', record.id, candidacy.id);
    }
    for (const legalId of record.legalSourceIds) {
      const source = validated.sources.find((item) => item.id === legalId);
      if (source && source.type !== 'official') push(issues, 'non_official_finance_rule', record.id, legalId);
    }
  }
  if (mode === 'release') for (const candidate of validated.candidates) {
    if (!financeCandidateIds.has(candidate.id)) push(issues, 'missing_campaign_finance', candidate.id);
  }
  for (const candidate of validated.candidates) {
    for (const image of candidate.images ?? []) {
      if (!sourceIds.has(image.licenseSourceId)) push(issues, 'unknown_image_license_source', candidate.id, image.licenseSourceId);
      if (image.permissionSourceId && !sourceIds.has(image.permissionSourceId)) push(issues, 'unknown_image_permission_source', candidate.id, image.permissionSourceId);
    }
  }
  for (const district of validated.districts) {
    for (const station of district.pollingStations) {
      if (!sourceIds.has(station.sourceId)) push(issues, 'unknown_source', district.id, station.sourceId);
    }
  }

  for (const claim of validated.claims) {
    if (!candidateIds.has(claim.candidateId)) push(issues, 'unknown_candidate', claim.id, claim.candidateId);
  }
  for (const coverage of validated.researchCoverage) {
    if (!candidateIds.has(coverage.candidateId)) push(issues, 'unknown_candidate', coverage.id, coverage.candidateId);
    if (mode !== 'draft' && coverage.status === 'pending') push(issues, 'pending_research', coverage.id);
  }

  const ballots = new Map<string, string>();
  for (const candidacy of validated.candidacies) {
    if (!candidateIds.has(candidacy.candidateId)) push(issues, 'unknown_candidate', candidacy.id, candidacy.candidateId);
    if (!contestIds.has(candidacy.contestId)) push(issues, 'unknown_election', candidacy.id, candidacy.contestId);
    const contest = validated.elections.find((election) => election.contestId === candidacy.contestId);
    if (contest && contest.id !== candidacy.electionId) push(issues, 'wrong_contest_kind', candidacy.id, candidacy.contestId);
    if (candidacy.districtId && !districtIds.has(candidacy.districtId)) push(issues, 'unknown_district', candidacy.id, candidacy.districtId);

    if (candidacy.electionId === 'city-council' || candidacy.electionId === 'region-council') {
      if (!candidacy.districtId) {
        push(issues, 'missing_district', candidacy.id);
      } else {
        const district = validated.districts.find(({ id }) => id === candidacy.districtId);
        const requiredKind = candidacy.electionId === 'city-council' ? 'city' : 'region';
        if (district && district.kind !== requiredKind) push(issues, 'wrong_district_kind', candidacy.id, candidacy.districtId);
      }
    } else if (candidacy.districtId) {
      push(issues, 'unexpected_district', candidacy.id, candidacy.districtId);
    }

    if (candidacy.ballotNumber === undefined) {
      if (mode !== 'public') push(issues, 'missing_ballot_number', candidacy.id);
      continue;
    }
    const ballotKey = `${candidacy.contestId}:${candidacy.districtId ?? ''}:${candidacy.ballotNumber}`;
    if (ballots.has(ballotKey)) push(issues, 'duplicate_ballot_number', candidacy.id, ballots.get(ballotKey));
    else ballots.set(ballotKey, candidacy.id);
  }

  const coverageKeys = new Set<string>();
  const coverageByKey = new Map<string, GuideData['researchCoverage'][number]>();
  for (const coverage of validated.researchCoverage) {
    const key = `${coverage.candidateId}:${coverage.category}`;
    if (coverageKeys.has(key)) push(issues, 'duplicate_research_coverage', coverage.id, key);
    coverageKeys.add(key);
    coverageByKey.set(key, coverage);
  }
  for (const candidate of validated.candidates) {
    for (const category of categories) {
      if (mode === 'public' && category !== 'basic') continue;
      const key = `${candidate.id}:${category}`;
      if (!coverageKeys.has(key)) push(issues, 'missing_research_coverage', candidate.id, category);
      else if (mode === 'public' && coverageByKey.get(key)?.status !== 'found') {
        push(issues, 'unverified_public_basic', candidate.id, category);
      }
    }
  }

  const claimKeys = new Set<string>();
  for (const claim of validated.claims) {
    if (claim.category === 'basic') continue;
    const key = `${claim.candidateId}:${claim.category}`;
    claimKeys.add(key);
    const coverage = coverageByKey.get(key);
    if ((!coverage && mode === 'public') || (coverage && coverage.status !== 'found')) {
      push(issues, 'claim_conflicts_with_coverage', claim.id, coverage?.id);
    }
  }
  for (const coverage of validated.researchCoverage) {
    if (coverage.category === 'basic' || coverage.status !== 'found') continue;
    const key = `${coverage.candidateId}:${coverage.category}`;
    if (!claimKeys.has(key)) push(issues, 'found_coverage_without_claim', coverage.id, key);
  }

  return issues.sort((left, right) =>
    left.code.localeCompare(right.code) || left.recordId.localeCompare(right.recordId) || (left.referenceId ?? '').localeCompare(right.referenceId ?? ''),
  );
}
