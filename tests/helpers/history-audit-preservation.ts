import { readFileSync } from 'node:fs';

type Row = { id: string; candidateId?: string; [key: string]: unknown };
export type AuditedChange = { path: string; id: string; beforeIndex: number | null; before: Row | null; after: Row | null };
const national = JSON.parse(readFileSync(new URL('../../research/2026-national-publication-approvals.json', import.meta.url), 'utf8')).changesToPreviousPublication;
const audit = JSON.parse(readFileSync(new URL('../../research/four-cities-history-2000-recheck.json', import.meta.url), 'utf8'));
const jedinakAudit = JSON.parse(readFileSync(new URL('../../research/zilina-jan-jedinak-fact-check-2026-12-21.json', import.meta.url), 'utf8'));
const jedinakChanges: AuditedChange[] = jedinakAudit.recordChanges
  .map((change: AuditedChange) => ({ ...change, path: `src/data/${change.path}` }));

export function restoreAuditedRecords<T extends { id: string; candidateId?: string }>(
  path: string, records: T[], changes?: AuditedChange[],
): T[] {
  if (changes) return restoreRecords(path, records, changes);
  const previous = restoreRecords(path, restoreRecords(path, records, jedinakChanges), national.records);
  return restoreRecords(path, previous, historicChanges);
}

const historicChanges: AuditedChange[] = audit.recordChanges
  .map((change: AuditedChange) => ({ ...change, path: `src/data/${change.path}` }));

function restoreRecords<T extends { id: string; candidateId?: string }>(path: string, records: T[], changes: AuditedChange[]): T[] {
  const candidateIds = new Set(records.map((row) => row.candidateId).filter((id) => typeof id === 'string'));
  const applicable = changes.filter((change) => {
    const candidateId = (change.after ?? change.before)?.candidateId;
    return change.path === path && (candidateId === undefined || candidateIds.has(candidateId));
  });
  for (const change of applicable) {
    const current = records.find((row) => row.id === change.id);
    if (JSON.stringify(current ?? null) !== JSON.stringify(change.after)) {
      throw new Error(`${path}:${change.id}: current value differs from the exact audited after value`);
    }
  }
  const byId = new Map(applicable.map((change) => [change.id, change]));
  const restored = records.filter((row) => !byId.has(row.id) || byId.get(row.id)!.before !== null)
    .map((row) => (byId.get(row.id)?.before ?? row) as T);
  for (const change of applicable.filter((row) => row.before !== null && row.after === null)
    .sort((a, b) => a.beforeIndex! - b.beforeIndex!)) {
    if (change.beforeIndex === null) throw new Error(`${path}:${change.id}: missing original index`);
    restored.splice(change.beforeIndex, 0, change.before as T);
  }
  return restored;
}

export function restoreAuditedFile(path: string, raw: string): string {
  const snapshot = jedinakAudit.snapshotChange;
  if (path === snapshot.path) {
    const config = JSON.parse(raw);
    if (config.snapshotDate !== snapshot.after) throw new Error(`${path}: unaudited snapshot date`);
    raw = JSON.stringify({ ...config, snapshotDate: snapshot.before }, null, 2) + '\n';
  }
  const nationalConfig = national.configs.find((row: { path: string }) => row.path === path);
  if (nationalConfig) {
    const config = JSON.parse(raw);
    if (config.snapshotDate !== nationalConfig.after) throw new Error(`${path}: unaudited snapshot date`);
    raw = JSON.stringify({ ...config, snapshotDate: nationalConfig.before }, null, 2) + '\n';
  }
  const configChange = (audit.configChanges ?? []).find((row: { path: string }) => `src/data/${row.path}` === path);
  if (configChange) {
    if (JSON.stringify(JSON.parse(raw)) !== JSON.stringify(configChange.after)) throw new Error(`${path}: unaudited config value`);
    if (JSON.stringify(JSON.parse(configChange.beforeRaw)) !== JSON.stringify(configChange.before)) throw new Error(`${path}: inconsistent original bytes`);
    return configChange.beforeRaw;
  }
  const applicable = [...historicChanges, ...national.records, ...jedinakChanges].some((row: AuditedChange) => row.path === path);
  return applicable ? JSON.stringify(restoreAuditedRecords(path, JSON.parse(raw)), null, 2) + '\n' : raw;
}
