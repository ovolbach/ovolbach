import { expect, test } from '@playwright/test';

test('Bratislava and Košice provide city-part guides through administrative districts', async ({ page }) => {
  for (const [district, cityPart, label] of [
    ['bratislava-i', 'bratislava-stare-mesto', 'Staré Mesto — voľby 2026'],
    ['kosice-ii', 'kosice-zapad', 'Západ — voľby 2026'],
  ] as const) {
    await page.goto(`/okres/${district}/2026/`);
    await expect(page.getByRole('heading', { name: 'Mestské časti', exact: true })).toBeVisible();
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(`/${cityPart}/2026/`);
    await expect(page.locator('[data-election-result]').first()).toBeVisible();
  }
});

test('new candidate profiles expose official results while supplemental rows require approval', async ({ page }) => {
  await page.goto('/krupina/2026/kandidati/?volby=mayor');
  const firstMayor = page.locator('[data-candidate-card]:visible').first();
  await expect(firstMayor.locator('[data-election-result]')).toBeVisible();
  await firstMayor.locator('h3 a, h4 a').first().click();
  await expect(page.locator('[data-election-result]').first()).toBeVisible();
  await expect(page.locator('[data-campaign-finance]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Verejne doložené udalosti a konania' })).toHaveCount(0);

  await page.goto('/kysucke-nove-mesto/2026/kandidat/marek-ciernava/');
  await expect(page.locator('[data-election-result]').first()).toBeVisible();
  await expect(page.getByText('Číslo na hlasovacom lístku', { exact: true })).toHaveCount(0);
});

test('candidate links and search use the clean regional profile URL', async ({ page }) => {
  const cleanPath = '/bratislavsky-kraj/2026/kandidat/jan-chalabala/';
  await page.goto('/bratislavsky-kraj/2026/');
  await page.locator('#kandidati').getByRole('link', { name: /Ján Chalabala/i }).click();
  await expect(page).toHaveURL(cleanPath);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://ovolbach.sk${cleanPath}`);

  await page.goto('/');
  const search = page.getByRole('searchbox');
  await search.fill('Chalabala');
  await search.press('Enter');
  const results = page.locator('[data-search-results] a');
  await expect(results.filter({ hasText: /Ján Chalabala/i }).first()).toHaveAttribute('href', cleanPath);
});

test('same-name profiles have separate clean URLs and retain their identities', async ({ request }) => {
  const ids = new Set<string>();
  for (const suffix of [1, 2, 3]) {
    const path = `/lucenec/2026/kandidat/pavol-krizo-${suffix}/`;
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    const id = /<article[^>]*data-candidate-id="([^"]+)"/u.exec(html)?.[1];
    expect(id).toBeTruthy();
    ids.add(id!);
  }
  expect(ids.size).toBe(3);
  const superseded = await request.get('/bratislavsky-kraj/2026/kandidat/jan-chalabala-draft-bsk-region-chair-0-3/', { maxRedirects: 0 });
  expect(superseded.status()).toBe(404);
});
