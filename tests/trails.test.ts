import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getContentArchive } from '../src/lib/content-api';
import { formatDistance } from '../src/lib/geometry';
import { locales } from '../src/lib/locales';
import { getCopy } from '../src/lib/ui-copy';
import { getTrailTypeLabel, groupTrails } from '../src/lib/trails';

describe('groupTrails', () => {
  it('places hiking trails in hikes and drive and mixed trails in drives', () => {
    const { trails } = getContentArchive();
    const { hikes, drives } = groupTrails(trails);

    expect(hikes.length + drives.length).toBe(trails.length);
    expect(hikes.length).toBeGreaterThan(0);
    expect(hikes.every((trail) => trail.routeType !== 'drive' && trail.routeType !== 'mixed')).toBe(
      true,
    );
    expect(drives.some((trail) => trail.routeType === 'drive')).toBe(true);
    expect(drives.some((trail) => trail.routeType === 'mixed')).toBe(true);
    expect(
      drives.every((trail) => trail.routeType === 'drive' || trail.routeType === 'mixed'),
    ).toBe(true);
  });

  it('treats trails without an explicit routeType as hikes', () => {
    const { trails } = getContentArchive();
    const sample = { ...trails[0], entityKey: 'implicit-hike', routeType: undefined };
    const { hikes, drives } = groupTrails([sample]);

    expect(hikes.map((t) => t.entityKey)).toEqual(['implicit-hike']);
    expect(drives).toHaveLength(0);
  });
});

describe('getTrailTypeLabel', () => {
  it('returns distinct localized labels for hiking, mixed, and drive trails', () => {
    const { trails } = getContentArchive();
    const hiking = trails.find((t) => t.routeType === 'hiking')!;
    const mixed = trails.find((t) => t.routeType === 'mixed')!;
    const drive = trails.find((t) => t.routeType === 'drive')!;

    for (const locale of locales) {
      const hikingLabel = getTrailTypeLabel(hiking, locale);
      const mixedLabel = getTrailTypeLabel(mixed, locale);
      const driveLabel = getTrailTypeLabel(drive, locale);

      expect(hikingLabel.length).toBeGreaterThan(0);
      expect(mixedLabel.length).toBeGreaterThan(0);
      expect(driveLabel.length).toBeGreaterThan(0);
      expect(new Set([hikingLabel, mixedLabel, driveLabel]).size).toBe(3);
    }

    expect(getTrailTypeLabel(mixed, 'el')).not.toBe(getTrailTypeLabel(mixed, 'en'));
    expect(getTrailTypeLabel(drive, 'el')).not.toBe(getTrailTypeLabel(drive, 'en'));
  });
});

describe('trails hub copy', () => {
  it('describes both hikes and drives in title and intro for both locales', () => {
    const el = getCopy('el');
    const en = getCopy('en');

    expect(el.trailsTitle).toMatch(/πεζοπορ/i);
    expect(el.trailsTitle).toMatch(/οδικ/i);
    expect(el.trailsIntro).toMatch(/μονοπάτ|καλντερίμ/i);
    expect(el.trailsIntro).toMatch(/οδικ/i);

    expect(en.trailsTitle).toMatch(/hik/i);
    expect(en.trailsTitle).toMatch(/drive/i);
    expect(en.trailsIntro).toMatch(/hik|kalderim|trail/i);
    expect(en.trailsIntro).toMatch(/drive/i);
  });
});

describe('trails hub built HTML', () => {
  it('groups trails under Hikes and Drives headings and shows metrics on every entry', () => {
    const { trails } = getContentArchive();
    const { hikes, drives } = groupTrails(trails);

    for (const locale of locales) {
      const htmlPath = resolve(`dist/${locale}/trails/index.html`);
      if (!existsSync(htmlPath)) continue;

      const html = readFileSync(htmlPath, 'utf8');
      const ui = getCopy(locale);

      const hikesHeadingPos = html.indexOf(`id="trails-hikes-heading"`);
      const drivesHeadingPos = html.indexOf(`id="trails-drives-heading"`);
      expect(hikesHeadingPos).toBeGreaterThan(-1);
      expect(drivesHeadingPos).toBeGreaterThan(hikesHeadingPos);

      expect(html).toContain(ui.trailsHikesHeading);
      expect(html).toContain(ui.trailsDrivesHeading);

      const hikesSection = html.slice(hikesHeadingPos, drivesHeadingPos);
      const drivesSection = html.slice(drivesHeadingPos);

      for (const trail of hikes) {
        const href = `/${locale}/trails/${trail.slug[locale]}/`;
        expect(hikesSection, `Expected hike ${href} in Hikes section`).toContain(href);
        expect(drivesSection, `Did not expect hike ${href} in Drives section`).not.toContain(href);
      }

      for (const trail of drives) {
        const href = `/${locale}/trails/${trail.slug[locale]}/`;
        expect(drivesSection, `Expected drive/mixed ${href} in Drives section`).toContain(href);
        expect(hikesSection, `Did not expect drive/mixed ${href} in Hikes section`).not.toContain(
          href,
        );
      }

      const mixedTrails = drives.filter((t) => t.routeType === 'mixed');
      expect(mixedTrails.length).toBeGreaterThan(0);
      for (const trail of mixedTrails) {
        const href = `/${locale}/trails/${trail.slug[locale]}/`;
        const entryStart = drivesSection.indexOf(`href="${href}"`);
        const entryEnd = drivesSection.indexOf('</a>', entryStart);
        const entryHtml = drivesSection.slice(entryStart, entryEnd);
        expect(entryHtml).toContain(getTrailTypeLabel(trail, locale).replaceAll('&', '&amp;'));
      }

      for (const trail of trails) {
        const href = `/${locale}/trails/${trail.slug[locale]}/`;
        const entryStart = html.indexOf(`href="${href}"`);
        const entryEnd = html.indexOf('</a>', entryStart);
        const entryHtml = html.slice(entryStart, entryEnd);

        expect(entryHtml, `Missing distance on ${href}`).toContain(
          formatDistance(trail.distanceMeters, locale),
        );
        expect(entryHtml, `Missing duration on ${href}`).toContain(`${trail.durationMinutes}′`);
        expect(entryHtml, `Missing difficulty on ${href}`).toContain(ui[trail.difficulty]);
      }
    }
  });
});
