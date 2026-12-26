import { expect, type Locator, type Page } from '@playwright/test';

export interface VisibilityReport {
  ok: boolean;
  reasons: string[];
  rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  } | null;
  viewport: {
    width: number;
    height: number;
  };
  topElement: string | null;
}

const PIXEL_TOLERANCE = 1;

/**
 * Inspects whether a locator's element is:
 * 1. rendered with non-zero bounds and visible CSS properties,
 * 2. fully inside the visible viewport,
 * 3. not clipped by any overflow-clipping ancestor, and
 * 4. the topmost element at its center point (via `document.elementFromPoint`).
 */
export async function inspectElementVisibility(locator: Locator): Promise<VisibilityReport> {
  return locator.evaluate((el, tol) => {
    const reasons: string[] = [];
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const viewport = { width: vw, height: vh };

    if (!(el instanceof Element)) {
      return {
        ok: false,
        reasons: ['Target is not a DOM Element'],
        rect: null,
        viewport,
        topElement: null,
      };
    }

    const style = window.getComputedStyle(el);
    if (style.display === 'none') reasons.push('Element has display: none');
    if (style.visibility === 'hidden' || style.visibility === 'collapse') {
      reasons.push(`Element has visibility: ${style.visibility}`);
    }
    if (Number(style.opacity) === 0) reasons.push('Element has opacity: 0');

    const r = el.getBoundingClientRect();
    const rect = {
      left: Math.round(r.left * 100) / 100,
      top: Math.round(r.top * 100) / 100,
      right: Math.round(r.right * 100) / 100,
      bottom: Math.round(r.bottom * 100) / 100,
      width: Math.round(r.width * 100) / 100,
      height: Math.round(r.height * 100) / 100,
    };

    if (r.width <= 0 || r.height <= 0) {
      reasons.push(`Element has empty bounding box (${rect.width}x${rect.height})`);
      return { ok: false, reasons, rect, viewport, topElement: null };
    }

    // 1. Viewport bounds check
    if (r.left < -tol) reasons.push(`Left edge (${rect.left}) is outside viewport (0)`);
    if (r.top < -tol) reasons.push(`Top edge (${rect.top}) is outside viewport (0)`);
    if (r.right > vw + tol)
      reasons.push(`Right edge (${rect.right}) exceeds viewport width (${vw})`);
    if (r.bottom > vh + tol) {
      reasons.push(`Bottom edge (${rect.bottom}) exceeds viewport height (${vh})`);
    }

    // 2. Ancestor overflow clipping check
    const clippingValues = new Set(['hidden', 'clip', 'scroll', 'auto']);
    let isFixed = style.position === 'fixed';
    let ancestor = el.parentElement;

    while (ancestor && ancestor !== document.documentElement && ancestor !== document.body) {
      const aStyle = window.getComputedStyle(ancestor);

      if (isFixed) {
        // Fixed elements are only clipped by ancestors that establish a new containing block.
        const createsContainingBlock =
          aStyle.transform !== 'none' ||
          aStyle.perspective !== 'none' ||
          aStyle.filter !== 'none' ||
          /\b(paint|layout|strict|content)\b/.test(aStyle.contain) ||
          /\b(transform|perspective|filter)\b/.test(aStyle.willChange);
        if (!createsContainingBlock) {
          ancestor = ancestor.parentElement;
          continue;
        }
      }

      const clipsX = clippingValues.has(aStyle.overflowX);
      const clipsY = clippingValues.has(aStyle.overflowY);

      if (clipsX || clipsY) {
        const ar = ancestor.getBoundingClientRect();
        const tag = describeElement(ancestor);
        if (clipsX && (r.left < ar.left - tol || r.right > ar.right + tol)) {
          reasons.push(
            `Horizontally clipped by ancestor ${tag} (element ${rect.left}..${rect.right}, ancestor ${Math.round(ar.left)}..${Math.round(ar.right)})`,
          );
        }
        if (clipsY && (r.top < ar.top - tol || r.bottom > ar.bottom + tol)) {
          reasons.push(
            `Vertically clipped by ancestor ${tag} (element ${rect.top}..${rect.bottom}, ancestor ${Math.round(ar.top)}..${Math.round(ar.bottom)})`,
          );
        }
      }

      if (aStyle.position === 'fixed') {
        isFixed = true;
      }
      ancestor = ancestor.parentElement;
    }

    // 3. Topmost hit-test at the element's center
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let topElement: string | null = null;
    if (cx >= 0 && cy >= 0 && cx <= vw && cy <= vh) {
      const hit = document.elementFromPoint(cx, cy);
      topElement = hit ? describeElement(hit) : null;
      if (!hit) {
        reasons.push(`No element found at center (${Math.round(cx)}, ${Math.round(cy)})`);
      } else if (hit !== el && !el.contains(hit)) {
        reasons.push(`Covered at center (${Math.round(cx)}, ${Math.round(cy)}) by ${topElement}`);
      }
    }

    return { ok: reasons.length === 0, reasons, rect, viewport, topElement };

    function describeElement(node: Element): string {
      const id = node.id ? `#${node.id}` : '';
      const cls =
        typeof node.className === 'string' && node.className.trim()
          ? `.${node.className.trim().split(/\s+/).slice(0, 2).join('.')}`
          : '';
      return `${node.tagName.toLowerCase()}${id}${cls}`;
    }
  }, PIXEL_TOLERANCE);
}

/**
 * Asserts that an element is inside the visible viewport, not clipped by any
 * ancestor, and topmost at its center point.
 */
export async function expectFullyVisibleAndTopmost(locator: Locator): Promise<void> {
  const report = await inspectElementVisibility(locator);
  expect(
    report.ok,
    `Expected element to be fully visible, unclipped, and topmost:\n- ${report.reasons.join('\n- ')}`,
  ).toBe(true);
}

export interface TouchDragOptions {
  /** Horizontal drag distance in CSS pixels (positive drags finger right, panning map left). */
  dx: number;
  /** Vertical drag distance in CSS pixels (positive drags finger down, panning map up). */
  dy: number;
  /** Starting X coordinate relative to the locator box (defaults to center). */
  startX?: number;
  /** Starting Y coordinate relative to the locator box (defaults to center). */
  startY?: number;
  /** Number of intermediate touchMove steps. */
  steps?: number;
  /** Number of simultaneous fingers (1 or 2). */
  fingers?: 1 | 2;
}

/**
 * Performs a real CDP touch drag (1 or 2 fingers) on the given locator.
 * Uses `Input.dispatchTouchEvent` so Chromium produces trusted native touch
 * and pointer events that MapLibre's gesture handlers process identically to
 * a physical phone screen.
 */
export async function touchDrag(
  page: Page,
  target: Locator,
  options: TouchDragOptions,
): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) {
    throw new Error('Cannot perform touch drag: target has no bounding box');
  }

  const fingers = options.fingers ?? 1;
  const steps = Math.max(1, options.steps ?? 12);
  const cx = options.startX ?? box.x + box.width / 2;
  const cy = options.startY ?? box.y + box.height / 2;

  // For two-finger drags, separate the touch points horizontally around the start point.
  const basePoints =
    fingers === 2
      ? [
          { id: 1, x: cx - 28, y: cy },
          { id: 2, x: cx + 28, y: cy },
        ]
      : [{ id: 1, x: cx, y: cy }];

  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: basePoints.map((p) => ({
        x: Math.round(p.x),
        y: Math.round(p.y),
        id: p.id,
        radiusX: 5,
        radiusY: 5,
        force: 1,
      })),
    });

    for (let i = 1; i <= steps; i++) {
      const progress = i / steps;
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: basePoints.map((p) => ({
          x: Math.round(p.x + options.dx * progress),
          y: Math.round(p.y + options.dy * progress),
          id: p.id,
          radiusX: 5,
          radiusY: 5,
          force: 1,
        })),
      });
      await page.waitForTimeout(16);
    }

    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  } finally {
    await cdp.detach();
  }
}

export const ONE_FINGER_DRAG = 1 as const;
export const TWO_FINGER_DRAG = 2 as const;

const LOCAL_STAND_IN_STYLE = {
  version: 8,
  name: 'Lafkos Local Test Style',
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#e8e3d8',
      },
    },
  ],
};

/**
 * Intercepts third-party map style, tile, glyph, and sprite requests and
 * serves a minimal local MapLibre v8 style so browser tests never depend on
 * external tile servers being reachable.
 */
export async function mockLocalMapTiles(page: Page): Promise<void> {
  await page.route(
    /^https?:\/\/(tiles\.openfreemap\.org|cdn\.protomaps\.com|tile\.openstreetmap\.org)\//,
    async (route) => {
      const url = route.request().url();
      if (url.includes('/styles/')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(LOCAL_STAND_IN_STYLE),
        });
        return;
      }
      await route.fulfill({
        status: 204,
        body: '',
      });
    },
  );
}
