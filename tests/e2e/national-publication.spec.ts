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

  await page.goto('/kysucke-nove-mesto/2026/kandidat/marek-ciernava-draft-national-zilinsky-kraj-kysucke-nove-mesto-city-council-1-4/');
  await expect(page.locator('[data-election-result]').first()).toBeVisible();
  await expect(page.getByText('Číslo na hlasovacom lístku', { exact: true })).toHaveCount(0);
});
