import { expect, test } from '@playwright/test';
import {
  expectFullyVisibleAndTopmost,
  inspectElementVisibility,
  mockLocalMapTiles,
  ONE_FINGER_DRAG,
  touchDrag,
  TWO_FINGER_DRAG,
} from './helpers';

test('local stand-in map style renders the map without reaching third-party tile servers', async ({
  page,
}) => {
  await mockLocalMapTiles(page);
  await page.goto('/el/map/');

  const mapCanvas = page.locator('.map-canvas .maplibregl-canvas');
  await expect(mapCanvas).toBeVisible();
  await expect(page.locator('.map-marker-btn, .map-cluster-btn').first()).toBeVisible();
});

test('visibility helper passes for a visible unclipped topmost control', async ({ page }) => {
  await mockLocalMapTiles(page);
  await page.goto('/el/map/');

  const header = page.locator('.site-header');
  await expect(header).toBeVisible();
  await expectFullyVisibleAndTopmost(header);
});

test('visibility helper reports the map popup details link as cut off at 390x664', async ({
  page,
}) => {
  await mockLocalMapTiles(page);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/el/map/?place=lafkos-square');

  const detailsLink = page.locator('.map-popover-link');
  await expect(detailsLink).toBeAttached();

  const report = await inspectElementVisibility(detailsLink);
  expect(report.ok).toBe(false);
  expect(report.reasons.length).toBeGreaterThan(0);
});

test('touch drag helper moves the map with two fingers and not with one finger under cooperativeGestures', async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'Touch drag requires a touch-enabled project');

  await mockLocalMapTiles(page);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/el/map/');

  const mapCanvas = page.locator('.map-canvas .maplibregl-canvas');
  await expect(mapCanvas).toBeVisible();
  await expect(page.locator('.map-marker-btn, .map-cluster-btn').first()).toBeVisible();

  // Wait briefly for initial map camera and URL state to settle.
  await page.waitForTimeout(500);
  const initialMarkerBox = await page
    .locator('.map-cluster-btn, .map-marker-btn')
    .first()
    .boundingBox();
  expect(initialMarkerBox).not.toBeNull();
  const initialView = new URL(page.url()).searchParams.get('view');

  // Drag from an open area of the canvas away from the center village cluster button.
  const canvasBox = await mapCanvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  const dragStart = {
    startX: canvasBox!.x + canvasBox!.width * 0.25,
    startY: canvasBox!.y + canvasBox!.height * 0.25,
  };

  // Current behaviour (cooperativeGestures: true): one-finger drag must NOT move the map.
  await touchDrag(page, mapCanvas, {
    ...dragStart,
    dx: -80,
    dy: -60,
    fingers: ONE_FINGER_DRAG,
    steps: 12,
  });
  await page.waitForTimeout(400);
  const afterOneFingerView = new URL(page.url()).searchParams.get('view');
  const afterOneFingerBox = await page
    .locator('.map-cluster-btn, .map-marker-btn')
    .first()
    .boundingBox();
  expect(afterOneFingerView).toBe(initialView);
  expect(Math.round(afterOneFingerBox!.x)).toBe(Math.round(initialMarkerBox!.x));
  expect(Math.round(afterOneFingerBox!.y)).toBe(Math.round(initialMarkerBox!.y));

  // Two-finger drag MUST move the map.
  await touchDrag(page, mapCanvas, {
    ...dragStart,
    dx: -80,
    dy: -60,
    fingers: TWO_FINGER_DRAG,
    steps: 12,
  });
  await expect
    .poll(() => new URL(page.url()).searchParams.get('view'), { timeout: 5000 })
    .not.toBe(initialView);
});
