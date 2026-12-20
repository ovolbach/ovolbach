import { describe, expect, it } from 'vitest';
import { findStaticSiteIssues } from '../../src/lib/static-site-gates';
import { baseClaim, baseSource, pendingCoverage } from '../fixtures/guide-data';

const source = { ...baseSource, title: 'Biography of a winner: best recommendation', url: 'https://example.com/biography/best-winner-recommendation' };
const context = { sources: [source], claims: [] };
const scan = (path: string, data: unknown, sources = [source]) => findStaticSiteIssues(path, JSON.stringify(data), new Set(), { sources, claims: [] });

describe('precise sourced editorial gate', () => {
  it('excludes only validated source URLs from the worker scan', () => {
    const urlSource = { ...baseSource, url: 'https://example.com/clients/file.pdf' };
    expect(scan('src/data/sources.json', [urlSource], [urlSource])).toEqual([]);
    expect(scan('src/data/other.json', [urlSource], [urlSource])).toContain('worker runtime');
    expect(scan('src/data/sources.json', [{ ...urlSource, extra: 'x' }], [urlSource])).toContain('worker runtime');
    expect(scan('src/data/sources.json', [{ ...urlSource, url: 'http://example.com/clients/file.pdf' }], [urlSource])).toContain('worker runtime');
    expect(scan('src/data/sources.json', [urlSource, urlSource], [urlSource])).toContain('worker runtime');
    expect(scan('src/data/sources.json', [{ ...urlSource, title: 'clients' }], [urlSource])).toContain('worker runtime');
    const hiddenDuplicate = JSON.stringify([urlSource]).replace('"title":', '"title":"clients.claim()","title":');
    expect(findStaticSiteIssues('src/data/sources.json', hiddenDuplicate)).toContain('worker runtime');
  });
  it('excludes an exact validated rendered source href but still scans other content', () => {
    const urlSource = { ...baseSource, url: 'https://example.com/clients/file.pdf' };
    const context = { sources: [urlSource], claims: [] };
    const path = 'dist/example/index.html';
    const link = `<a data-source-id="${urlSource.id}" data-source-field="title" href="${urlSource.url}">${urlSource.title}</a>`;
    expect(findStaticSiteIssues(path, link, new Set(), context)).toEqual([]);
    expect(findStaticSiteIssues(path, `${link}<p>clients</p>`, new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, `${link}<script>clients.claim()</script>`, new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, link.replace(urlSource.id, 'missing'), new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, link.replace('file.pdf', 'other.pdf'), new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, link.replace(' href=', ' data-href='), new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, link.replace(' data-source-id=', ' x-data-source-id='), new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, `<a title=' data-source-id="${urlSource.id}" href="${urlSource.url}"'>link</a>`, new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, link.replace(' href=', " href='https://invalid.example/' href="), new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, link, new Set(), { sources: [], claims: [] })).toContain('worker runtime');
    expect(findStaticSiteIssues(path, `<script>const s = '${link}'; clients.claim()</script>`, new Set(), context)).toContain('worker runtime');
    expect(findStaticSiteIssues(path, link.replace(urlSource.title, 'best winner'), new Set(), context)).toContain('prohibited public label');
  });
  it('ignores validated source IDs in source records', () => {
    const source = { ...baseSource, id: 'official-winners' };
    expect(scan('src/data/sources.json', [source], [source])).toEqual([]);
  });
  it('ignores validated source IDs in municipal claim and coverage records', () => {
    const source = { ...baseSource, id: 'official-winners' };
    const city = 'src/data/elections/2026/zilinsky-kraj/municipalities/bytca/data.json';
    const claim = { ...baseClaim, sourceIds: [source.id] };
    const coverage = { ...pendingCoverage, sourceIds: [source.id] };
    expect(scan(city, { claims: [claim], researchCoverage: [coverage] }, [source])).toEqual([]);
  });
  it('still scans visible text and fails closed on invalid or misplaced identifier fields', () => {
    const source = { ...baseSource, id: 'official-winners' };
    const city = 'src/data/elections/2026/zilinsky-kraj/municipalities/bytca/data.json';
    const claim = { ...baseClaim, sourceIds: [source.id] };
    const coverage = { ...pendingCoverage, sourceIds: [source.id] };
    expect(scan(city, { claims: [{ ...claim, text: { sk: 'best winner' } }], researchCoverage: [coverage] }, [source])).toContain('prohibited public label');
    expect(scan(city, { claims: [{ ...claim, text: { sk: source.id } }] }, [source])).toContain('prohibited public label');
    expect(scan(city, { claims: [{ ...claim, unknownField: 'best winner' }] }, [source])).toContain('prohibited public label');
    expect(scan(city, { claims: [{ ...claim, unknownField: 'harmless' }] }, [source])).toContain('prohibited public label');
    expect(scan(city, { researchCoverage: [{ ...coverage, unknownField: 'harmless' }] }, [source])).toContain('prohibited public label');
    expect(scan(city, { claims: [claim] }, [])).toContain('prohibited public label');
    expect(scan(city, { claims: [{ ...claim, sourceIds: [source.id, 'missing'] }] }, [source])).toContain('prohibited public label');
    expect(scan(city, { other: [{ sourceIds: [source.id] }] }, [source])).toContain('prohibited public label');
    expect(scan('src/data/other.json', { claims: [claim] }, [source])).toContain('prohibited public label');
    expect(scan('src/data/sources.json', [{ ...source, extra: 'best winner' }], [source])).toContain('prohibited public label');
    expect(findStaticSiteIssues('dist/example/index.html', '<p>best winner</p>')).toContain('prohibited public label');
  });
  it('allows an original Slovak ranking title only inside validated source metadata', () => {
    const original = { ...baseSource, title: 'Poradie kandidátov' };
    const attribution = { sources: [original], claims: [] };
    const html = '<h2 data-source-id="source-1" data-source-field="title">Poradie kandidátov</h2>';
    expect(scan('src/data/sources.json', [original])).toEqual([]);
    expect(findStaticSiteIssues('dist/zdroje/index.html', html, new Set(), attribution)).toEqual([]);
    expect(findStaticSiteIssues('dist/zdroje/index.html', `${html}<p>Poradie kandidátov</p>`, new Set(), attribution))
      .toContain('prohibited public label');
  });
  it('accepts validated original source titles and URLs containing editorial terms', () => {
    expect(scan('src/data/sources.json', [source])).toEqual([]);
  });
  it.each(['quote', 'media_report', 'response', 'official_outcome'] as const)('accepts directly attributed %s text with safe resolved sources', (kind) => {
    expect(scan('src/data/claims.json', [{ ...baseClaim, kind, text: { sk: 'best winner recommendation biography; Poradie kandidátov' } }])).toEqual([]);
  });
  it.each(['label', 'period'] as const)('continues scanning app-authored claim %s', (field) => {
    const claim = { ...baseClaim, kind: 'quote', [field]: field === 'label' ? { sk: 'best winner' } : 'best winner' };
    expect(scan('src/data/claims.json', [claim])).toContain('prohibited public label');
  });
  it('does not exempt factual prose, candidate biographies or arbitrary JSON', () => {
    expect(scan('src/data/claims.json', [{ ...baseClaim, text: { sk: 'best winner' } }])).toContain('prohibited public label');
    expect(scan('src/data/candidates.json', [{ biography: 'best winner' }])).toContain('prohibited public label');
    expect(scan('src/data/other.json', [source])).toContain('prohibited public label');
  });
  it('rejects malformed metadata and unresolved or unsafe quotation sources', () => {
    expect(scan('src/data/sources.json', [{ ...source, biography: 'best winner' }])).not.toEqual([]);
    expect(scan('src/data/sources.json', [{ ...source, url: 'javascript:alert(1)' }])).not.toEqual([]);
    const quote = { ...baseClaim, kind: 'quote', text: { sk: 'best winner' } };
    expect(scan('src/data/claims.json', [quote], [])).toContain('prohibited public label');
    expect(scan('src/data/claims.json', [quote], [{ ...source, url: 'javascript:alert(1)' }])).toContain('prohibited public label');
  });
  it('exempts only the exact attributed source field in generated HTML', () => {
    const html = '<h2 data-source-id="source-1" data-source-field="title">Biography of a winner: best recommendation</h2>';
    expect(findStaticSiteIssues('dist/zdroje/index.html', html, new Set(), context)).toEqual([]);
    expect(findStaticSiteIssues('dist/zdroje/index.html', `${html}<p>best winner</p>`, new Set(), context)).toContain('prohibited public label');
    expect(findStaticSiteIssues('dist/zdroje/index.html', html.replace('source-1', 'missing'), new Set(), context)).toContain('prohibited public label');
  });
  it('exempts exact attributed quotation text, but never a modified quotation or unsourced label', () => {
    const claim = { ...baseClaim, kind: 'quote' as const, text: { sk: 'best winner' } };
    const attribution = { sources: [source], claims: [claim] };
    const html = '<p data-sourced-text="claim-1">best winner</p>';
    expect(findStaticSiteIssues('dist/kandidat/test/index.html', html, new Set(), attribution)).toEqual([]);
    expect(findStaticSiteIssues('dist/kandidat/test/index.html', html.replace('best winner', 'best winner ever'), new Set(), attribution)).toContain('prohibited public label');
  });
});
