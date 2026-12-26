import { expect, test } from '@playwright/test';

for (const locale of ['el', 'en'] as const) {
  const copy =
    locale === 'el'
      ? {
          hikes: 'Πεζοπορικές διαδρομές',
          drives: 'Οδικές διαδρομές',
          mixed: 'Μικτή διαδρομή',
        }
      : {
          hikes: 'Hikes',
          drives: 'Drives',
          mixed: 'Drive & walk',
        };

  test(`${locale} trails list groups hikes and drives, labels mixed trails, and is compact on mobile`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto(`/${locale}/trails/`);

    const hikesSection = page.locator('section[aria-labelledby="trails-hikes-heading"]');
    const drivesSection = page.locator('section[aria-labelledby="trails-drives-heading"]');

    await expect(hikesSection.getByRole('heading', { name: new RegExp(copy.hikes) })).toBeVisible();
    await expect(
      drivesSection.getByRole('heading', { name: new RegExp(copy.drives) }),
    ).toBeVisible();

    const hikeEntries = hikesSection.locator('a.entry-row');
    const driveEntries = drivesSection.locator('a.entry-row');
    expect(await hikeEntries.count()).toBeGreaterThan(0);
    expect(await driveEntries.count()).toBeGreaterThan(0);

    // Mixed trails (drives with a short walk at the end) appear inside Drives with their own distinct label.
    await expect(hikesSection.locator('a.entry-row[data-route-type="mixed"]')).toHaveCount(0);
    const mixedEntries = drivesSection.locator('a.entry-row[data-route-type="mixed"]');
    expect(await mixedEntries.count()).toBeGreaterThan(0);
    await expect(mixedEntries.first()).toContainText(copy.mixed);

    // Every entry exposes distance, duration, and difficulty without opening it.
    const firstMetrics = hikeEntries.first().locator('.entry-row-metrics dd');
    await expect(firstMetrics).toHaveCount(3);

    // Mobile rows stay compact instead of full-height cards.
    const box = await hikeEntries.first().boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeLessThan(180);

    // No horizontal overflow on mobile.
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
  });

  test(`${locale} trails list keeps card-grid layout on desktop with visible metrics`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/${locale}/trails/`);

    const firstEntry = page
      .locator('section[aria-labelledby="trails-hikes-heading"] a.entry-row')
      .first();
    await expect(firstEntry).toBeVisible();
    const box = await firstEntry.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(300);
    await expect(firstEntry.locator('.entry-row-metrics dd')).toHaveCount(3);
  });
}
