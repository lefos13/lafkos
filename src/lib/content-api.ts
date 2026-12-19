/*
 * Content API: the single read boundary over the git-tracked Content Archive
 * in `src/data/`. Pages request structured content through these functions
 * instead of importing the archive directly, so lookups and derived map data
 * stay in one place.
 */

import {
  categories as archiveCategories,
  places as archivePlaces,
  stories as archiveStories,
  trails as archiveTrails,
} from '../data/content';
import type {
  Category,
  Coordinate,
  EditorialMetadata,
  ImageAsset,
  MapData,
  MapFeature,
  Place,
  Story,
  Trail,
} from './content';
import type { Locale } from './locales';

export interface ContentArchive {
  places: Place[];
  trails: Trail[];
  stories: Story[];
  categories: Category[];
}

const defaultDataset: ContentArchive = {
  places: archivePlaces,
  trails: archiveTrails,
  stories: archiveStories,
  categories: archiveCategories,
};

export function getContentArchive(): ContentArchive {
  return defaultDataset;
}

export function findPlace(
  locale: Locale,
  slug: string,
  dataset: Place[] = defaultDataset.places,
): Place | undefined {
  return dataset.find((place) => place.slug[locale] === slug);
}

export function findTrail(
  locale: Locale,
  slug: string,
  dataset: Trail[] = defaultDataset.trails,
): Trail | undefined {
  return dataset.find((trail) => trail.slug[locale] === slug);
}

export function findStory(
  locale: Locale,
  slug: string,
  dataset: Story[] = defaultDataset.stories,
): Story | undefined {
  return dataset.find((story) => story.slug[locale] === slug);
}

export function publicMapData(
  locale: Locale,
  dataset: { places: Place[]; trails: Trail[] } = defaultDataset,
): MapData {
  const placeFeatures: MapFeature[] = dataset.places.map((place) => ({
    type: 'Feature',
    geometry: place.geometry,
    properties: {
      entityKey: place.entityKey,
      kind: 'place',
      category: place.category,
      slug: place.slug[locale],
      title: place.title[locale],
      summary: place.summary[locale],
      thumbnail: place.images[0]?.src,
    },
  }));
  const trailFeatures: MapFeature[] = dataset.trails.map((trail) => ({
    type: 'Feature',
    geometry: trail.geometry,
    properties: {
      entityKey: trail.entityKey,
      kind: 'trail',
      category: 'trail',
      routeType: trail.routeType ?? 'hiking',
      slug: trail.slug[locale],
      title: trail.title[locale],
      summary: trail.summary[locale],
    },
  }));
  return {
    schemaVersion: 1,
    generatedAt: 'content-archive',
    places: placeFeatures,
    trails: trailFeatures,
    waypoints: waypointFeatures(locale, placeFeatures, dataset.trails),
  };
}

const waypointMergeMetres = 70;
const waypointOnPathMetres = 150;

function metresBetween([lonA, latA]: Coordinate, [lonB, latB]: Coordinate): number {
  const latScale = 110_574;
  const lonScale = 111_320 * Math.cos(((latA + latB) / 2) * (Math.PI / 180));
  return Math.hypot((lonA - lonB) * lonScale, (latA - latB) * latScale);
}

function waypointFeatures(
  locale: Locale,
  placeFeatures: MapFeature[],
  trailsList: Trail[] = defaultDataset.trails,
): MapFeature[] {
  const taken: Coordinate[] = placeFeatures.flatMap((feature) =>
    feature.geometry.type === 'Point' ? [feature.geometry.coordinates] : [],
  );
  const features: MapFeature[] = [];
  const placeKeys = new Set(placeFeatures.map((feature) => feature.properties.entityKey));
  trailsList.forEach((trail) => {
    trail.waypoints.forEach((waypoint, index) => {
      /* An explicit link suppresses a synthetic marker only when its place is
       * present in this dataset; unresolved keys continue through heuristics. */
      if (waypoint.placeKey && placeKeys.has(waypoint.placeKey)) return;
      const onPath = trail.geometry.coordinates.some(
        (vertex) => metresBetween(vertex, waypoint.coordinate) <= waypointOnPathMetres,
      );
      if (!onPath) return;
      if (
        taken.some((claimed) => metresBetween(claimed, waypoint.coordinate) <= waypointMergeMetres)
      )
        return;
      taken.push(waypoint.coordinate);
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: waypoint.coordinate },
        properties: {
          entityKey: `${trail.entityKey}-waypoint-${index}`,
          kind: 'waypoint',
          category: 'trail',
          routeType: trail.routeType ?? 'hiking',
          slug: trail.slug[locale],
          title: waypoint.title[locale],
          summary: trail.title[locale],
          thumbnail: waypoint.image?.src,
          parentKey: trail.entityKey,
        },
      });
    });
  });
  return features;
}

export function featuredPlaces(dataset: Place[] = defaultDataset.places): Place[] {
  return dataset.filter((place) => place.featured);
}

export function featuredTrails(dataset: Trail[] = defaultDataset.trails): Trail[] {
  return dataset.filter((trail) => trail.featured);
}

export function featuredStories(dataset: Story[] = defaultDataset.stories): Story[] {
  return dataset.filter((story) => story.featured);
}

export interface LocalizedEditorialMetadata {
  title?: string;
  description?: string;
  socialImage?: ImageAsset;
  author?: string;
  publishedAt?: string;
  modifiedAt?: string;
}

/*
 * Extracts and flattens editorial and SEO metadata for a specific locale
 * from any entity implementing the shared EditorialMetadata domain contract.
 * Returns only the properties defined for that locale, omitting undefined keys.
 */
export function getLocalizedEditorialMetadata(
  item: EditorialMetadata,
  locale: Locale,
): LocalizedEditorialMetadata {
  const seo = item.seo?.[locale];
  const author = item.author?.[locale];

  return {
    ...(seo?.title !== undefined ? { title: seo.title } : {}),
    ...(seo?.description !== undefined ? { description: seo.description } : {}),
    ...(seo?.socialImage !== undefined ? { socialImage: seo.socialImage } : {}),
    ...(author !== undefined ? { author } : {}),
    ...(item.publishedAt !== undefined ? { publishedAt: item.publishedAt } : {}),
    ...(item.modifiedAt !== undefined ? { modifiedAt: item.modifiedAt } : {}),
  };
}

export const categories = archiveCategories;
export const places = archivePlaces;
export const stories = archiveStories;
export const trails = archiveTrails;
