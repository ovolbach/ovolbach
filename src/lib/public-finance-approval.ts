import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export interface FinanceApproval {
  region: string;
  candidateId: string;
  financeId: string;
  receipt: string;
  reviewState?: string;
  sourceAlias?: { originalId: string; canonicalId: string };
}

type FinanceRecord = { id: string; candidateId: string };
type SourceReference = { id: string; url: string };

function recoverOriginalSourceIds(record: FinanceRecord, alias: NonNullable<FinanceApproval['sourceAlias']>): FinanceRecord | undefined {
  let replacements = 0;
  let originalPresent = false;
  function visit(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(visit);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => {
      if (key === 'sourceIds' && Array.isArray(entry)) {
        return [key, entry.map((id) => {
          if (id === alias.originalId) originalPresent = true;
          if (id === alias.canonicalId) { replacements++; return alias.originalId; }
          return id;
        })];
      }
      return [key, visit(entry)];
    }));
  }
  const result = visit(record) as FinanceRecord;
  return replacements > 0 && !originalPresent ? result : undefined;
}

function containsRecord(value: unknown, record: FinanceRecord): boolean {
  if (Array.isArray(value)) return value.some((entry) => containsRecord(entry, record));
  if (value === null || typeof value !== 'object') return false;
  if (isDeepStrictEqual(value, record)) return true;
  return Object.values(value).some((entry) => containsRecord(entry, record));
}

export function isApprovedPublicFinance(
  region: string,
  record: FinanceRecord,
  approvals: readonly FinanceApproval[],
  digests: Readonly<Record<string, string>>,
  researchRoot = resolve('research'),
  sources: readonly SourceReference[] = [],
): boolean {
  const matching = approvals.filter((item) => item.region === region
    && item.candidateId === record.candidateId && item.financeId === record.id);
  if (matching.length !== 1) return false;
  const { receipt, reviewState, sourceAlias } = matching[0]!;
  if (reviewState !== undefined && reviewState !== 'draft_verified' && reviewState !== 'identity_and_account_reviewed') return false;
  if (!/^[a-z0-9][a-z0-9-]*\.json$/u.test(receipt)) return false;
  const expected = digests[receipt];
  if (!expected || !/^[a-f0-9]{64}$/u.test(expected)) return false;
  try {
    const bytes = readFileSync(resolve(researchRoot, receipt));
    if (createHash('sha256').update(bytes).digest('hex') !== expected) return false;
    const evidence = JSON.parse(bytes.toString('utf8')) as unknown;
    if (evidence === null || typeof evidence !== 'object' || Array.isArray(evidence)
      || !('state' in evidence) || evidence.state !== (reviewState ?? 'draft_independently_reviewed')) return false;
    if (!sourceAlias) return containsRecord(evidence, record);
    if (!sourceAlias.originalId || !sourceAlias.canonicalId || sourceAlias.originalId === sourceAlias.canonicalId) return false;
    const sourceRows = 'freshCandidateSources' in evidence && Array.isArray(evidence.freshCandidateSources)
      ? evidence.freshCandidateSources.filter((row: unknown): row is { sourceId: string; url: string } =>
        row !== null && typeof row === 'object' && 'sourceId' in row && row.sourceId === sourceAlias.originalId
          && 'url' in row && typeof row.url === 'string') : [];
    const canonicalSources = sources.filter((source) => source.id === sourceAlias.canonicalId);
    if (sourceRows.length !== 1 || canonicalSources.length !== 1 || sourceRows[0]!.url !== canonicalSources[0]!.url) return false;
    const url = new URL(sourceRows[0]!.url);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const originalRecord = recoverOriginalSourceIds(record, sourceAlias);
    return originalRecord !== undefined && containsRecord(evidence, originalRecord);
  } catch {
    return false;
  }
}
