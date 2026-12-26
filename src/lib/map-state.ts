/*
 * Map state is a pure, framework-free module shared by the map UI, URL sync,
 * and future search/sheet/distance features. Existing query param names
 * (`categories`, `place`, `trail`, `view`) keep their names and meaning;
 * invalid values are ignored rather than allowed to corrupt the view.
 */

import type { CategoryId, Coordinate, MapData, MapFeature } from './content';
import { categoryIds } from './content';
import type { Locale } from './locales';

export type MapSort = 'default' | 'nearest';

export interface MapView {
  center: Coordinate;
  zoom: number;
}

export interface MapState {
  categories: CategoryId[];
  query?: string;
  place?: string;
  trail?: string;
  stop?: string;
  sort?: MapSort;
  view?: MapView;
}

export interface ResolvedSelection {
  feature?: MapFeature;
  trail?: MapFeature;
  stop?: MapFeature;
  notFoundKey?: string;
  notFoundKind?: 'place' | 'trail';
}

export interface DerivedMapView {
  trailsVisible: boolean;
  visiblePlaces: MapFeature[];
  visibleTrails: MapFeature[];
  visibleWaypoints: MapFeature[];
  visibleFeatures: MapFeature[];
  selection: ResolvedSelection;
}

export function createEmptyMapState(): MapState {
  return { categories: [] };
}

export function parseMapState(search: string): MapState {
  const params = new URLSearchParams(search);
  const categories = (params.get('categories') ?? '')
    .split(',')
    .filter((category): category is CategoryId => categoryIds.includes(category as CategoryId));
  const rawQuery = params.get('q')?.trim();
  const rawSort = params.get('sort');
  const sort: MapSort | undefined = rawSort === 'nearest' ? 'nearest' : undefined;
  const viewParts = params.get('view')?.split(',').map(Number);
  const view =
    viewParts?.length === 3 &&
    viewParts.every(Number.isFinite) &&
    viewParts[0] >= -180 &&
    viewParts[0] <= 180 &&
    viewParts[1] >= -90 &&
    viewParts[1] <= 90 &&
    viewParts[2] >= 0 &&
    viewParts[2] <= 22
      ? { center: [viewParts[0], viewParts[1]] as Coordinate, zoom: viewParts[2] }
      : undefined;

  return {
    categories,
    ...(rawQuery ? { query: rawQuery } : {}),
    ...(params.get('place') ? { place: params.get('place')! } : {}),
    ...(params.get('trail') ? { trail: params.get('trail')! } : {}),
    ...(sort ? { sort } : {}),
    ...(view ? { view } : {}),
  };
}

export function serializeMapState(state: MapState): string {
  const params = new URLSearchParams();
  if (state.categories.length > 0) params.set('categories', state.categories.join(','));
  const query = state.query?.trim();
  if (query) params.set('q', query);
  if (state.place) params.set('place', state.place);
  if (state.trail) params.set('trail', state.trail);
  if (state.sort === 'nearest') params.set('sort', state.sort);
  if (state.view) {
    const [longitude, latitude] = state.view.center;
    params.set(
      'view',
      `${longitude.toFixed(5)},${latitude.toFixed(5)},${state.view.zoom.toFixed(2)}`,
    );
  }
  const result = params.toString();
  return result ? `?${result}` : '';
}

export function toggleCategory(state: MapState, category: CategoryId): MapState {
  const exists = state.categories.includes(category);
  return {
    ...state,
    categories: exists
      ? state.categories.filter((id) => id !== category)
      : [...state.categories, category],
  };
}

export function clearCategories(state: MapState): MapState {
  if (state.categories.length === 0) return state;
  return { ...state, categories: [] };
}

export function setQuery(state: MapState, query: string): MapState {
  const trimmed = query.trim();
  if (trimmed === (state.query ?? '')) return state;
  return { ...state, query: trimmed || undefined };
}

export function setSort(state: MapState, sort: MapSort): MapState {
  const normalized = sort === 'nearest' ? 'nearest' : undefined;
  if (normalized === state.sort) return state;
  return { ...state, sort: normalized };
}

export function setView(state: MapState, view: MapView): MapState {
  return { ...state, view };
}

export function clearSelection(state: MapState): MapState {
  if (!state.place && !state.trail && !state.stop) return state;
  return { ...state, place: undefined, trail: undefined, stop: undefined };
}

export function selectFeatureState(state: MapState, feature: MapFeature): MapState {
  if (feature.properties.kind === 'place') {
    return {
      ...state,
      place: feature.properties.entityKey,
      trail: undefined,
      stop: undefined,
    };
  }
  if (feature.properties.kind === 'trail') {
    return {
      ...state,
      place: undefined,
      trail: feature.properties.entityKey,
      stop: undefined,
    };
  }
  return {
    ...state,
    place: undefined,
    trail: feature.properties.parentKey,
    stop: feature.properties.entityKey,
  };
}

export function hasSelection(state: MapState): boolean {
  return Boolean(state.place || state.trail);
}

export function shouldPushHistory(prev: MapState, next: MapState): boolean {
  return !hasSelection(prev) && hasSelection(next);
}

export function matchesCategories(feature: MapFeature, categories: readonly CategoryId[]): boolean {
  return categories.length === 0 || categories.includes(feature.properties.category);
}

function matchesQuery(feature: MapFeature, query: string | undefined, locale: Locale): boolean {
  const normalized = query?.trim().toLocaleLowerCase(locale === 'el' ? 'el-GR' : 'en-GB');
  if (!normalized) return true;
  return `${feature.properties.title} ${feature.properties.summary}`
    .toLocaleLowerCase(locale === 'el' ? 'el-GR' : 'en-GB')
    .includes(normalized);
}

export function resolveSelection(state: MapState, mapData: MapData): ResolvedSelection {
  if (state.place) {
    const place = mapData.places.find((item) => item.properties.entityKey === state.place);
    if (!place) return { notFoundKey: state.place, notFoundKind: 'place' };
    return { feature: place };
  }
  if (state.trail) {
    const trail = mapData.trails.find((item) => item.properties.entityKey === state.trail);
    if (!trail) return { notFoundKey: state.trail, notFoundKind: 'trail' };
    if (state.stop) {
      const stop = mapData.waypoints.find(
        (item) =>
          item.properties.entityKey === state.stop &&
          (!item.properties.parentKey || item.properties.parentKey === trail.properties.entityKey),
      );
      if (stop) return { feature: stop, trail, stop };
    }
    return { feature: trail, trail };
  }
  return {};
}

export function reconcileSelection(state: MapState, mapData: MapData): MapState {
  if (state.place) {
    const place = mapData.places.find((item) => item.properties.entityKey === state.place);
    if (!place) return state;
    if (!matchesCategories(place, state.categories)) return clearSelection(state);
    return state;
  }
  if (state.trail) {
    const trail = mapData.trails.find((item) => item.properties.entityKey === state.trail);
    if (!trail) return state;
    if (!matchesCategories(trail, state.categories)) return clearSelection(state);
    if (state.stop) {
      const stop = mapData.waypoints.find(
        (item) =>
          item.properties.entityKey === state.stop &&
          (!item.properties.parentKey || item.properties.parentKey === trail.properties.entityKey),
      );
      if (!stop) return { ...state, stop: undefined };
    }
    return state;
  }
  if (state.stop) {
    return { ...state, stop: undefined };
  }
  return state;
}

export function deriveMapView(
  state: MapState,
  mapData: MapData,
  locale: Locale = 'el',
): DerivedMapView {
  const trailsVisible = state.categories.length === 0 || state.categories.includes('trail');
  const visiblePlaces = mapData.places.filter(
    (feature) =>
      matchesCategories(feature, state.categories) && matchesQuery(feature, state.query, locale),
  );
  const visibleTrails = trailsVisible
    ? mapData.trails.filter((feature) => matchesQuery(feature, state.query, locale))
    : [];
  const visibleWaypoints = trailsVisible ? mapData.waypoints : [];
  const visibleFeatures = [...visiblePlaces, ...visibleTrails];
  const selection = resolveSelection(state, mapData);

  return {
    trailsVisible,
    visiblePlaces,
    visibleTrails,
    visibleWaypoints,
    visibleFeatures,
    selection,
  };
}
