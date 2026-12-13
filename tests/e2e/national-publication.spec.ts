import { expect, test } from '@playwright/test';

test('city catalogue opens Bratislava and Košice districts with ballots and city parts', async ({ page }) => {
  for (const [district, city, cityPart, label] of [
    ['bratislava-i', 'Bratislava I', 'bratislava-stare-mesto', 'Staré Mesto — voľby 2026'],
    ['kosice-ii', 'Košice II', 'kosice-zapad', 'Západ — voľby 2026'],
  ] as const) {
    await page.goto('/');
    await page.getByRole('link', { name: `${city} — 2026`, exact: true }).click();
    await expect(page).toHaveURL(`/${district}/2026/`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${city} – voľby 2026`);
    for (const ballot of ['mayor', 'city-council', 'region-chair', 'region-council']) {
      await expect(page.locator(`[data-ballot-id="${ballot}"] [data-election-result]`).first()).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'Mestské časti', exact: true })).toBeVisible();
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(`/${cityPart}/2026/`);
    await expect(page.locator('[data-election-result]').first()).toBeVisible();
  }
});

test('Košice shares district 13 and Košice-okolie keeps its regional ballots separate', async ({ page, request }) => {
  const shared: string[][] = [];
  for (const district of ['kosice-iii', 'kosice-iv']) {
    await page.goto(`/${district}/2026/`);
    const council = page.locator('[data-citywide-district="13"]');
    await expect(council).toContainText('Košická Nová Ves');
    await expect(council.locator('[data-election-result]').first()).toBeVisible();
    shared.push(await council.locator('[data-candidate-card] h4 a')
      .evaluateAll((anchors) => anchors.map((link) => link.getAttribute('href')!)));
  }
  expect(shared[0]!.length).toBeGreaterThan(0);
  expect(shared[0]).toEqual(shared[1]);
  await page.goto('/kosice-okolie/2026/');
  await expect(page.locator('main')).toContainText('Mesto Košice leží mimo územia okresu Košice-okolie.');
  await expect(page.locator('[data-ballot-id="mayor"], [data-ballot-id="city-council"]')).toHaveCount(0);
  const county = page.locator('[data-district-regional-ballot]');
  await expect(county).toHaveCount(2);
  for (const number of [5, 6]) {
    await expect(page.locator(`[data-district-regional-ballot="${number}"] [data-election-result]`).first()).toBeVisible();
  }
  for (const former of ['liptovsky-mikulas', 'bratislava-i', 'kosice-okolie']) {
    expect((await request.get(`/okres/${former}/2026/`, { maxRedirects: 0 })).status()).toBe(404);
  }
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('<loc>https://ovolbach.sk/kosice-okolie/2026/</loc>');
  expect(sitemap).not.toContain('/okres/');
});

test('Trenčín retains its own ballots and links separately to the additional regional district', async ({ page }) => {
  await page.goto('/trencin/2026/');
  await expect(page.locator('[data-ballot-id="mayor"]').first()).toBeVisible();
  const links = page.getByRole('region', { name: 'Ďalšie krajské volebné obvody v okrese' });
  await expect(links.getByRole('link', { name: 'Volebný obvod č. 1', exact: true }))
    .toHaveAttribute('href', '/banovce-nad-bebravou/2026/kandidati/?volby=region-council');
  await page.goto('/liptovsky-mikulas/2026/');
  await expect(page.locator('[data-ballot-id="region-council"]')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Ďalšie krajské volebné obvody v okrese' })).toHaveCount(0);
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
