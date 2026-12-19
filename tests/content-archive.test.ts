import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { categories, places, stories, trails } from '../src/data/content';
import {
  categorySchema,
  contentConfig,
  editorialDateSchema,
  imageSchema,
  lineStringSchema,
  pointSchema,
  polygonSchema,
  routeTypeSchema,
  sourceSchema,
  storyEventSchema,
  youTubeUrlSchema,
  type Coordinate,
} from '../src/lib/content';

/*
 * The Content Archive is edited by hand in git, so this suite is its editorial
 * gate: every entry must be fully bilingual, attributed, sourced, and mapped
 * inside South Pelion before it can ship.
 */

const localizedString = z.object({ el: z.string().min(1), en: z.string().min(1) });
const localizedOptionalString = z.object({ el: z.string(), en: z.string() });
const localizedParagraphs = z.object({
  el: z.array(z.string().min(1)),
  en: z.array(z.string().min(1)),
});
const entityKey = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const seoMetadata = z.object({
  title: z.string().trim().min(1).max(70).optional(),
  description: z.string().trim().min(1).max(320).optional(),
  socialImage: imageSchema.optional(),
});
const editorial = {
  seo: z.object({ el: seoMetadata.optional(), en: seoMetadata.optional() }).optional(),
  publishedAt: editorialDateSchema.optional(),
  modifiedAt: editorialDateSchema.optional(),
  author: z
    .object({ el: z.string().trim().min(1).optional(), en: z.string().trim().min(1).optional() })
    .optional(),
};
const common = {
  entityKey,
  slug: localizedString,
  title: localizedString,
  eyebrow: localizedOptionalString,
  summary: localizedString,
  body: localizedParagraphs,
  sources: z.array(sourceSchema).min(1),
  featured: z.boolean(),
  isUnverified: z.boolean(),
  ...editorial,
};

const placeEntry = z.object({
  kind: z.literal('place'),
  ...common,
  category: categorySchema.exclude(['trail']),
  geometry: z.union([pointSchema, polygonSchema]),
  mapAnchor: z.tuple([z.number(), z.number()]),
  images: z.array(imageSchema).min(1),
  practical: localizedParagraphs,
  videoUrl: youTubeUrlSchema.optional(),
});

const trailEntry = z.object({
  kind: z.literal('trail'),
  ...common,
  geometry: lineStringSchema,
  routeType: routeTypeSchema.optional(),
  distanceMeters: z.number().positive(),
  durationMinutes: z.number().positive(),
  elevationGainMeters: z.number().min(0),
  difficulty: z.enum(['easy', 'moderate', 'demanding']),
  surface: localizedString,
  safety: localizedParagraphs,
  waypoints: z
    .array(
      z.object({
        title: localizedString,
        coordinate: z.tuple([z.number(), z.number()]),
        placeKey: entityKey.optional(),
        image: imageSchema.optional(),
      }),
    )
    .min(1),
  videoUrl: youTubeUrlSchema.optional(),
});

const storyEntry = z.object({
  kind: z.literal('story'),
  ...common,
  image: imageSchema,
  event: storyEventSchema.optional(),
  relatedKeys: z.array(z.string()),
});

const [minLon, minLat, maxLon, maxLat] = contentConfig.bounds;
const insideSouthPelion = ([lon, lat]: Coordinate) =>
  lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;

describe('Content Archive integrity', () => {
  it('validates every place against the entry contract', () => {
    places.forEach((place) => {
      const result = placeEntry.safeParse(place);
      expect(result.error?.issues, place.entityKey).toBeUndefined();
    });
  });

  it('validates every trail against the entry contract', () => {
    trails.forEach((trail) => {
      const result = trailEntry.safeParse(trail);
      expect(result.error?.issues, trail.entityKey).toBeUndefined();
    });
  });

  it('validates every story against the entry contract', () => {
    stories.forEach((story) => {
      const result = storyEntry.safeParse(story);
      expect(result.error?.issues, story.entityKey).toBeUndefined();
    });
  });

  it('keeps entity keys unique across all entries', () => {
    const keys = [...places, ...trails, ...stories].map((entry) => entry.entityKey);
    expect(keys.length).toBe(new Set(keys).size);
  });

  it('keeps localized slugs unique within each entry kind and locale', () => {
    for (const list of [places, trails, stories]) {
      for (const locale of ['el', 'en'] as const) {
        const slugs = list.map((entry) => entry.slug[locale]);
        expect(slugs.length, locale).toBe(new Set(slugs).size);
      }
    }
  });

  it('keeps every coordinate inside the South Pelion bounds', () => {
    const coordinates: Array<[string, Coordinate]> = [
      ...places.flatMap((place): Array<[string, Coordinate]> => [
        ...(place.geometry.type === 'Point'
          ? [place.geometry.coordinates]
          : place.geometry.coordinates.flat()
        ).map((coordinate): [string, Coordinate] => [place.entityKey, coordinate]),
        [place.entityKey, place.mapAnchor],
      ]),
      ...trails.flatMap((trail) => [
        ...trail.geometry.coordinates.map((c): [string, Coordinate] => [trail.entityKey, c]),
        ...trail.waypoints.map((w): [string, Coordinate] => [trail.entityKey, w.coordinate]),
      ]),
    ];
    coordinates.forEach(([key, coordinate]) => {
      expect(insideSouthPelion(coordinate), `${key} ${coordinate.join(',')}`).toBe(true);
    });
  });

  it('only references known categories and related entries', () => {
    const categoryIds = new Set(categories.map((category) => category.id));
    places.forEach((place) => expect(categoryIds.has(place.category), place.entityKey).toBe(true));

    const keys = new Set([...places, ...trails, ...stories].map((entry) => entry.entityKey));
    stories.forEach((story) =>
      story.relatedKeys.forEach((key) =>
        expect(keys.has(key), `${story.entityKey} → ${key}`).toBe(true),
      ),
    );
  });
});
