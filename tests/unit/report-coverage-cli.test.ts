import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { listElectionContextConfigs } from '../../src/lib/load-guide-data';

describe('coverage report CLI', () => {
  it('counts unfinished editorial coverage only when explicitly requested', () => {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', 'scripts/report-coverage.ts', '--include-drafts', '--summary', '--city=bratislava', '--year=2026',
    ], { cwd: process.cwd(), encoding: 'utf8', timeout: 30_000 });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(1);
    expect(result.stdout).toMatch(/\/bratislava\/2026\/ status=published candidates=\d+ pending=[1-9]\d*/);
    expect(result.stdout).toMatch(/coverageReady=false pending=[1-9]\d*/);
    expect(result.stdout).toMatch(/pendingByCategory=basic:\d+,employment_business:\d+/);
    expect(result.stdout).toContain('scope=context-category coverageOnly=true sharedCandidatesMayRepeat=true');
  });

  it('covers every configured 2026 city and city part in the draft audit', async () => {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', 'scripts/report-coverage.ts', '--include-drafts', '--summary', '--year=2026',
    ], { cwd: process.cwd(), encoding: 'utf8', timeout: 60_000 });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(1);
    const expected = (await listElectionContextConfigs()).filter((config) => config.year === 2026)
      .map((config) => `/${config.citySlug}/${config.year}/ status=${config.status}`).sort();
    const actual = result.stdout.split('\n').filter((line) => line.startsWith('/'))
      .map((line) => line.split(' candidates=')[0]!).sort();
    expect(actual).toEqual(expected);
  }, 70_000);

  it('keeps the approved legacy cohort unchanged when including unfinished coverage', async () => {
    const run = (extra: string[]) => spawnSync(process.execPath, [
      '--import', 'tsx', 'scripts/report-coverage.ts', '--summary', '--year=2026', ...extra,
    ], { cwd: process.cwd(), encoding: 'utf8', timeout: 60_000 });
    const published = run([]);
    const all = run(['--include-drafts']);
    const publishedSummary = published.stdout.match(/releaseReady=(true|false) pending=(\d+)/);
    expect(publishedSummary).not.toBeNull();
    const pending = Number(publishedSummary![2]);
    expect(publishedSummary![1]).toBe(pending === 0 ? 'true' : 'false');
    expect(published.status, published.stderr).toBe(pending === 0 ? 0 : 1);
    expect(all.status, all.stderr).toBe(1);
    const publishedRows = published.stdout.split('\n').filter((line) => line.startsWith('/'));
    const allPublishedRows = all.stdout.split('\n').filter((line) => line.startsWith('/') && line.includes(' status=published '));
    expect(publishedRows.length).toBeGreaterThan(0);
    const legacy = new Set((await listElectionContextConfigs()).filter((config) => !config.partialResearch)
      .map((config) => `/${config.citySlug}/${config.year}/`));
    const legacyRows = (rows: string[]) => rows.filter((line) => legacy.has(line.split(' ')[0]!));
    expect(legacyRows(allPublishedRows)).toEqual(legacyRows(publishedRows));
    expect(allPublishedRows.some((line) => line.startsWith('/bratislava/2026/') && /pending=[1-9]/.test(line))).toBe(true);
  }, 140_000);

  it('omits unverified categories from the public coverage report', () => {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', 'scripts/report-coverage.ts', '--summary', '--city=bratislava', '--year=2026',
    ], { cwd: process.cwd(), encoding: 'utf8', timeout: 30_000 });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toMatch(/\/bratislava\/2026\/ status=published candidates=\d+ pending=0/);
  });

  it('labels the published city and year and accepts a city/year filter', () => {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', 'scripts/report-coverage.ts', '--city=liptovsky-mikulas', '--year=2026',
    ], { cwd: process.cwd(), encoding: 'utf8', timeout: 30_000 });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(result.stdout).toContain('/liptovsky-mikulas/2026/');
    expect(result.stdout).toContain('releaseReady=true pending=0');
  });
});
