/*
 * Build-time proximity lookup for detail pages. All distances are straight-line
 * (haversine to a place's mapAnchor, or shortest point-to-segment distance to a
 * trail's polyline) and ordered deterministically so builds never drift.
 */

import type { Place, Trail } from './content';
import type { ContentArchive } from './content-api';
import { formatDistance, haversineDistanceMeters, pointToLineDistanceMeters } from './geometry';
import type { Locale } from './locales';

export interface NearbyEntry<T> {
  entry: T;
  distanceMeters: number;
}

export interface NearbyResults {
  places: Array<NearbyEntry<Place>>;
  trails: Array<NearbyEntry<Trail>>;
}

export interface NearbyOptions {
  placesLimit?: number;
  trailsLimit?: number;
}

function compareByDistanceThenKey<T extends { entityKey: string }>(
  a: NearbyEntry<T>,
  b: NearbyEntry<T>,
): number {
  if (a.distanceMeters !== b.distanceMeters) {
    return a.distanceMeters - b.distanceMeters;
  }
  if (a.entry.entityKey < b.entry.entityKey) return -1;
  if (a.entry.entityKey > b.entry.entityKey) return 1;
  return 0;
}

export function getNearbyEntries(
  place: Place,
  archive: Pick<ContentArchive, 'places' | 'trails'>,
  options: NearbyOptions = {},
): NearbyResults {
  const placesLimit = options.placesLimit ?? 4;
  const trailsLimit = options.trailsLimit ?? 4;

  const places = archive.places
    .filter((candidate) => candidate.entityKey !== place.entityKey)
    .map((entry) => ({
      entry,
      distanceMeters: haversineDistanceMeters(place.mapAnchor, entry.mapAnchor),
    }))
    .sort(compareByDistanceThenKey)
    .slice(0, placesLimit);

  const trails = archive.trails
    .map((entry) => ({
      entry,
      distanceMeters: pointToLineDistanceMeters(place.mapAnchor, entry.geometry.coordinates),
    }))
    .sort(compareByDistanceThenKey)
    .slice(0, trailsLimit);

  return { places, trails };
}

export function formatStraightLineDistance(meters: number, locale: Locale): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return formatDistance(meters, locale);
}
