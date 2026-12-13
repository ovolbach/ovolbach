import { expect, test } from '@playwright/test';
import { loadElectionContext } from '../../src/lib/load-guide-data';
import { candidateProfilePath } from '../../src/lib/regional-context';
import { findStaticSiteIssues } from '../../src/lib/static-site-gates';

const BASE = '/ruzomberok/2026/';
const context = await loadElectionContext({ citySlug: 'ruzomberok', year: 2026 });
const { data } = context;

test('Ružomberok is discoverable and its ballots use its own districts and seat limits', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Ružomberok — 2026', exact: true }).click();
  await expect(page).toHaveURL(/\/ruzomberok\/2026\/$/);
  await page.goto(`${BASE}?obvod=district-5`);
  const district = page.locator('[data-district="2026-rk-city-5"]');
  await expect(district).toBeVisible();
  await expect(district.locator('[data-ballot-id="city-council"] [data-ballot-limit]')).toContainText('Najviac označených kandidátov: 12.');
  await expect(page.locator('[data-ballot-id="region-council"] [data-ballot-limit]')).toContainText('Najviac označených kandidátov: 5.');
  await expect(page.locator('[data-district="2026-lm-city-5"]')).toHaveCount(0);
  await page.goto(`${BASE}kandidati/`);
  for (const [kind, count] of [['mayor', 4], ['city-council', 62], ['region-chair', 7], ['region-council', 27]] as const) {
    await expect(page.locator(`[data-catalogue-election="${kind}"] [data-candidate-card]`)).toHaveCount(count);
  }
});

test('all 79 profiles resolve and expose every research claim source and finance section', async ({ page }) => {
  test.setTimeout(90_000);
  const sourceById = new Map(data.sources.map((source) => [source.id, source]));
  for (const candidate of data.candidates) {
    const response = await page.goto(candidateProfilePath(context, candidate.id));
    expect(response?.status(), candidate.slug).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(candidate.displayName);
    await expect(page.locator('[data-campaign-finance]')).toHaveCount(1);
    const rendered = await page.locator('[data-claim]').evaluateAll((elements) => elements.map((element) => ({
      id: element.querySelector('[data-sourced-text]')?.getAttribute('data-sourced-text'),
      sources: [...element.querySelectorAll('[data-source-attribution] a')].map((link) => link.getAttribute('href')),
    })));
    for (const claim of data.claims.filter((claim) => claim.candidateId === candidate.id)) {
      expect(rendered.find((item) => item.id === claim.id)?.sources, claim.id)
        .toEqual(claim.sourceIds.map((id) => sourceById.get(id)?.url));
    }
  }
});

test('one person retains three official candidacies and campaign identity', async ({ page }) => {
  await page.goto(`${BASE}kandidat/jan-kuran/`);
  await expect(page.locator('[data-candidacy]')).toHaveCount(3);
  await expect(page.locator('[data-candidacy]').evaluateAll((items) => items.map((item) => [
    item.getAttribute('data-election-id'), item.getAttribute('data-ballot-number'),
  ]))).resolves.toEqual([['mayor', '3'], ['city-council', '24'], ['region-council', '18']]);
  await expect(page.locator('[data-personal-account]')).toHaveAttribute('href', 'https://ib.vub.sk/pch/transparentne-ucty?iban=SK5402000000007243002555&CN');
  await expect(page.locator('[data-finance-report-duty]')).toHaveAttribute('data-finance-report-duty', 'required');
});

test('search and source navigation remain scoped to Ružomberok', async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole('searchbox').fill('Ján Kuráň');
  await expect(page.locator('[data-search-results] a').first()).toBeVisible();
  const paths = await page.locator('[data-search-results] a').evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).pathname));
  expect(paths.every((path) => path.startsWith(BASE))).toBe(true);
  await page.getByRole('navigation', { name: 'Hlavná navigácia' }).getByRole('link', { name: 'Zdroje' }).click();
  await expect(page).toHaveURL(/\/ruzomberok\/2026\/zdroje\/$/);
  await expect(page.locator('[data-source-register]').first()).toBeVisible();
});

test('preserves original source titles while passing the editorial gate', async ({ request }) => {
  for (const route of ['kandidat/lubomir-kuban/', 'kandidat/tomas-jacko/', 'kandidat/viktor-mydlo/', 'zdroje/']) {
    const response = await request.get(`${BASE}${route}`);
    expect(response.status()).toBe(200);
    expect(findStaticSiteIssues(`dist/ruzomberok/2026/${route}index.html`, await response.text(), new Set(), data), route)
      .toEqual([]);
  }
});
