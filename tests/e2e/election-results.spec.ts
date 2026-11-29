import { expect, test } from '@playwright/test';

test('official results are visible in candidate profiles and city and regional lists', async ({ page }) => {
  await page.goto('/martin/2026/kandidat/martin-litv-aj/');
  const result = page.locator('[data-candidacy] [data-election-result]');
  await expect(result).toContainText('Zvolený');
  await expect(result).toContainText('1 331 hlasov');
  await expect(result).toContainText('5,94 %');
  await expect(result.locator('a[data-source-id="results-2026-city-council"]')).toHaveCount(1);

  await page.goto('/martin/2026/kandidati/');
  const cards = page.locator('[data-candidate-card]');
  expect(await cards.count()).toBeGreaterThan(0);
  await expect(cards.locator('[data-election-result]')).toHaveCount(await cards.count());

  await page.goto('/zilinsky-kraj/2026/');
  const regionalCards = page.locator('[data-candidate-card]');
  await expect(regionalCards).toHaveCount(7);
  await expect(regionalCards.locator('[data-election-result]')).toHaveCount(7);
});
