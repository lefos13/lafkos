import { describe, expect, it } from 'vitest';
import { getContentArchive } from '../src/lib/content-api';
import type { Place, Trail } from '../src/lib/content';
import { formatStraightLineDistance, getNearbyEntries } from '../src/lib/nearby';

function makePlace(entityKey: string, mapAnchor: [number, number]): Place {
  return {
    kind: 'place',
    entityKey,
    slug: { el: entityKey, en: entityKey },
    title: { el: entityKey, en: entityKey },
    eyebrow: { el: 'Μέρος', en: 'Place' },
    summary: { el: 'Περίληψη', en: 'Summary' },
    body: { el: ['Κείμενο'], en: ['Body'] },
    category: 'heritage',
    geometry: { type: 'Point', coordinates: mapAnchor },
    mapAnchor,
    images: [],
    practical: { el: [], en: [] },
    sources: [],
    featured: false,
    isUnverified: false,
  };
}

function makeTrail(entityKey: string, coordinates: Array<[number, number]>): Trail {
  return {
    kind: 'trail',
    entityKey,
    slug: { el: entityKey, en: entityKey },
    title: { el: entityKey, en: entityKey },
    eyebrow: { el: 'Διαδρομή', en: 'Trail' },
    summary: { el: 'Περίληψη', en: 'Summary' },
    body: { el: ['Κείμενο'], en: ['Body'] },
    geometry: { type: 'LineString', coordinates },
    routeType: 'hiking',
    distanceMeters: 1000,
    durationMinutes: 20,
    elevationGainMeters: 50,
    difficulty: 'easy',
    surface: { el: 'Καλντερίμι', en: 'Cobblestone' },
    safety: { el: [], en: [] },
    waypoints: [],
    sources: [],
    featured: false,
    isUnverified: false,
  };
}

describe('nearby entries', () => {
  it('excludes the source place and orders nearby places by straight-line distance', () => {
    const origin = makePlace('origin', [23.24, 39.17]);
    const far = makePlace('far', [23.27, 39.17]);
    const near = makePlace('near', [23.241, 39.17]);
    const mid = makePlace('mid', [23.25, 39.17]);

    const result = getNearbyEntries(origin, { places: [origin, far, near, mid], trails: [] });

    expect(result.places.map((item) => item.entry.entityKey)).toEqual(['near', 'mid', 'far']);
    expect(result.places.some((item) => item.entry.entityKey === 'origin')).toBe(false);
    expect(result.places[0].distanceMeters).toBeLessThan(result.places[1].distanceMeters);
    expect(result.places[1].distanceMeters).toBeLessThan(result.places[2].distanceMeters);
  });

  it('orders trails by distance to the nearest point on the line, including along segments', () => {
    const origin = makePlace('origin', [23.25, 39.171]);
    // Segment runs right past the origin (~111 m away), though both vertices are ~900 m away.
    const passingSegment = makeTrail('passing-segment', [
      [23.24, 39.17],
      [23.26, 39.17],
    ]);
    // Closest vertex is ~450 m away (closer than passingSegment's vertices, farther than its segment).
    const nearerVertex = makeTrail('nearer-vertex', [
      [23.255, 39.171],
      [23.265, 39.171],
    ]);

    const result = getNearbyEntries(origin, {
      places: [origin],
      trails: [nearerVertex, passingSegment],
    });

    expect(result.trails.map((item) => item.entry.entityKey)).toEqual([
      'passing-segment',
      'nearer-vertex',
    ]);
    expect(result.trails[0].distanceMeters).toBeLessThan(200);
    expect(result.trails[1].distanceMeters).toBeGreaterThan(350);
  });

  it('breaks distance ties deterministically by entityKey regardless of input order', () => {
    const origin = makePlace('origin', [23.24, 39.17]);
    const beta = makePlace('beta', [23.24, 39.18]);
    const alpha = makePlace('alpha', [23.24, 39.18]);

    const first = getNearbyEntries(origin, { places: [origin, beta, alpha], trails: [] });
    const second = getNearbyEntries(origin, { places: [alpha, beta, origin], trails: [] });

    expect(first.places.map((item) => item.entry.entityKey)).toEqual(['alpha', 'beta']);
    expect(second.places.map((item) => item.entry.entityKey)).toEqual(['alpha', 'beta']);
  });

  it('applies placesLimit and trailsLimit', () => {
    const origin = makePlace('origin', [23.24, 39.17]);
    const places = [
      origin,
      ...Array.from({ length: 6 }, (_, i) => makePlace(`p-${i}`, [23.24 + (i + 1) * 0.001, 39.17])),
    ];
    const trails = Array.from({ length: 6 }, (_, i) =>
      makeTrail(`t-${i}`, [
        [23.24 + (i + 1) * 0.001, 39.17],
        [23.24 + (i + 1) * 0.001, 39.18],
      ]),
    );

    const limited = getNearbyEntries(
      origin,
      { places, trails },
      { placesLimit: 3, trailsLimit: 2 },
    );
    expect(limited.places).toHaveLength(3);
    expect(limited.trails).toHaveLength(2);

    const defaultLimited = getNearbyEntries(origin, { places, trails });
    expect(defaultLimited.places).toHaveLength(4);
    expect(defaultLimited.trails).toHaveLength(4);
  });

  it('formats straight-line distances in meters under 1 km and kilometers from 1 km', () => {
    expect(formatStraightLineDistance(0, 'en')).toBe('0 m');
    expect(formatStraightLineDistance(342.4, 'en')).toBe('342 m');
    expect(formatStraightLineDistance(342.4, 'el')).toBe('342 m');
    expect(formatStraightLineDistance(1450, 'en')).toBe('1.5 km');
    expect(formatStraightLineDistance(1450, 'el')).toBe('1,5 km');
  });

  it('produces valid, self-excluding, stably ordered results across the Content Archive', () => {
    const archive = getContentArchive();
    for (const place of archive.places) {
      const nearby = getNearbyEntries(place, archive);
      expect(nearby.places.length).toBeGreaterThan(0);
      expect(nearby.trails.length).toBeGreaterThan(0);
      expect(nearby.places.some((item) => item.entry.entityKey === place.entityKey)).toBe(false);

      for (let i = 1; i < nearby.places.length; i += 1) {
        expect(nearby.places[i].distanceMeters).toBeGreaterThanOrEqual(
          nearby.places[i - 1].distanceMeters,
        );
      }
      for (let i = 1; i < nearby.trails.length; i += 1) {
        expect(nearby.trails[i].distanceMeters).toBeGreaterThanOrEqual(
          nearby.trails[i - 1].distanceMeters,
        );
      }
    }
  });
});
