import { describe, expect, it } from 'vitest';
import type { MapData, MapFeature } from '../src/lib/content';
import {
  clearCategories,
  clearSelection,
  createEmptyMapState,
  deriveMapView,
  parseMapState,
  reconcileSelection,
  resolveSelection,
  selectFeatureState,
  serializeMapState,
  setQuery,
  setSort,
  setView,
  shouldPushHistory,
  toggleCategory,
} from '../src/lib/map-state';

const placeSquare: MapFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [23.24665, 39.17795] },
  properties: {
    entityKey: 'lafkos-square',
    kind: 'place',
    category: 'community',
    slug: 'plateia-lafkou',
    title: 'Η πλατεία του Λαύκου',
    summary: 'Κεντρική πλατεία με πλατάνια.',
  },
};

const placeMuseum: MapFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [23.2471, 39.1782] },
  properties: {
    entityKey: 'fampas-museum',
    kind: 'place',
    category: 'heritage',
    slug: 'mouseio-fampa',
    title: 'Μουσείο Φάμπα',
    summary: 'Μουσείο γλυπτικής.',
  },
};

const trailMilina: MapFeature = {
  type: 'Feature',
  geometry: {
    type: 'LineString',
    coordinates: [
      [23.246, 39.178],
      [23.241, 39.175],
    ],
  },
  properties: {
    entityKey: 'lafkos-milina',
    kind: 'trail',
    category: 'trail',
    routeType: 'hiking',
    slug: 'lafkos-milina',
    title: 'Λαύκος – Μηλίνα',
    summary: 'Ιστορικό καλντερίμι.',
  },
};

const trailPaltsi: MapFeature = {
  type: 'Feature',
  geometry: {
    type: 'LineString',
    coordinates: [
      [23.246, 39.178],
      [23.28, 39.2],
    ],
  },
  properties: {
    entityKey: 'lafkos-paltsi-drive',
    kind: 'trail',
    category: 'trail',
    routeType: 'drive',
    slug: 'lafkos-paltsi-drive',
    title: 'Λαύκος – Πάλτση',
    summary: 'Οδική διαδρομή.',
  },
};

const waypointMilina0: MapFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [23.244, 39.177] },
  properties: {
    entityKey: 'lafkos-milina-waypoint-0',
    kind: 'waypoint',
    category: 'trail',
    routeType: 'hiking',
    slug: 'lafkos-milina',
    title: 'Πέτρινη βρύση',
    summary: 'Λαύκος – Μηλίνα',
    parentKey: 'lafkos-milina',
  },
};

const waypointPaltsi0: MapFeature = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [23.26, 39.19] },
  properties: {
    entityKey: 'lafkos-paltsi-drive-waypoint-0',
    kind: 'waypoint',
    category: 'trail',
    routeType: 'drive',
    slug: 'lafkos-paltsi-drive',
    title: 'Θέα στο Αιγαίο',
    summary: 'Λαύκος – Πάλτση',
    parentKey: 'lafkos-paltsi-drive',
  },
};

const sampleMapData: MapData = {
  schemaVersion: 1,
  generatedAt: 'test',
  places: [placeSquare, placeMuseum],
  trails: [trailMilina, trailPaltsi],
  waypoints: [waypointMilina0, waypointPaltsi0],
};

describe('map URL state', () => {
  it('parses valid filters and ignores invalid values', () => {
    const state = parseMapState(
      '?categories=heritage,stay,not-real,nature&place=lafkos-square&view=23.24,39.17,14',
    );
    expect(state.categories).toEqual(['heritage', 'stay', 'nature']);
    expect(state.place).toBe('lafkos-square');
    expect(state.view?.zoom).toBe(14);
  });

  it('rejects malformed views and invalid sort values', () => {
    expect(parseMapState('?view=bad,39,14').view).toBeUndefined();
    expect(parseMapState('?view=23,39,99').view).toBeUndefined();
    expect(parseMapState('?sort=bogus').sort).toBeUndefined();
  });

  it('serializes a shareable state and preserves existing param names', () => {
    expect(serializeMapState({ categories: ['heritage'], place: 'lafkos-square' })).toBe(
      '?categories=heritage&place=lafkos-square',
    );
  });

  it('round-trips categories, query, selection, sort, and view', () => {
    const original = {
      categories: ['heritage', 'trail'] as const,
      query: 'πλατεία',
      trail: 'lafkos-milina',
      sort: 'nearest' as const,
      view: { center: [23.24665, 39.17795] as [number, number], zoom: 14.5 },
    };
    const serialized = serializeMapState({
      ...original,
      categories: [...original.categories],
    });
    expect(serialized).toBe(
      '?categories=heritage%2Ctrail&q=%CF%80%CE%BB%CE%B1%CF%84%CE%B5%CE%AF%CE%B1&trail=lafkos-milina&sort=nearest&view=23.24665%2C39.17795%2C14.50',
    );
    expect(parseMapState(serialized)).toEqual(original);
  });

  it('omits empty query and default sort from serialized URLs', () => {
    expect(
      serializeMapState({
        categories: [],
        query: '   ',
        sort: 'default',
      }),
    ).toBe('');
  });
});

describe('map state transitions', () => {
  it('keeps active category filters when selecting a trail', () => {
    const initial = {
      ...createEmptyMapState(),
      categories: ['heritage', 'trail'] as const,
      query: 'μουσείο',
      sort: 'nearest' as const,
    };
    const next = selectFeatureState(
      { ...initial, categories: [...initial.categories] },
      trailMilina,
    );
    expect(next.categories).toEqual(['heritage', 'trail']);
    expect(next.query).toBe('μουσείο');
    expect(next.sort).toBe('nearest');
    expect(next.trail).toBe('lafkos-milina');
    expect(next.place).toBeUndefined();
    expect(next.stop).toBeUndefined();
  });

  it('selects the parent trail and records the active stop when selecting a waypoint', () => {
    const initial = { categories: ['trail'] as const };
    const first = selectFeatureState({ categories: [...initial.categories] }, waypointMilina0);
    expect(first.trail).toBe('lafkos-milina');
    expect(first.stop).toBe('lafkos-milina-waypoint-0');
    expect(first.place).toBeUndefined();
    expect(first.categories).toEqual(['trail']);
    expect(serializeMapState(first)).toBe('?categories=trail&trail=lafkos-milina');

    const second = selectFeatureState(first, waypointPaltsi0);
    expect(second.trail).toBe('lafkos-paltsi-drive');
    expect(second.stop).toBe('lafkos-paltsi-drive-waypoint-0');
    expect(second.categories).toEqual(['trail']);
  });

  it('updates categories, query, sort, view, and clears selection immutably', () => {
    const s0 = createEmptyMapState();
    const s1 = toggleCategory(s0, 'heritage');
    expect(s1.categories).toEqual(['heritage']);
    expect(toggleCategory(s1, 'heritage').categories).toEqual([]);
    expect(clearCategories(s1).categories).toEqual([]);
    expect(setQuery(s1, '  πλατεία  ').query).toBe('πλατεία');
    expect(setQuery(setQuery(s1, 'x'), '').query).toBeUndefined();
    expect(setSort(s1, 'nearest').sort).toBe('nearest');
    expect(setSort(s1, 'default').sort).toBeUndefined();
    const view = { center: [23.25, 39.18] as [number, number], zoom: 15 };
    expect(setView(s1, view).view).toEqual(view);
    const cleared = clearSelection({
      ...s1,
      trail: 'lafkos-milina',
      stop: 'lafkos-milina-waypoint-0',
    });
    expect(cleared.place).toBeUndefined();
    expect(cleared.trail).toBeUndefined();
    expect(cleared.stop).toBeUndefined();
    expect(cleared.categories).toEqual(['heritage']);
  });

  it('pushes history only when opening a selection from an unselected state', () => {
    const empty = createEmptyMapState();
    const withPlace = selectFeatureState(empty, placeSquare);
    const withOther = selectFeatureState(withPlace, trailMilina);
    const closed = clearSelection(withPlace);
    expect(shouldPushHistory(empty, withPlace)).toBe(true);
    expect(shouldPushHistory(withPlace, withOther)).toBe(false);
    expect(shouldPushHistory(withPlace, closed)).toBe(false);
    expect(shouldPushHistory(empty, toggleCategory(empty, 'heritage'))).toBe(false);
  });
});

describe('map selection resolution and reconciliation', () => {
  it('closes a selected place or trail that no longer matches active category filters', () => {
    const placeSelected = { categories: ['heritage' as const], place: 'lafkos-square' };
    expect(reconcileSelection(placeSelected, sampleMapData)).toEqual({
      categories: ['heritage'],
    });

    const trailSelected = {
      categories: ['heritage' as const],
      trail: 'lafkos-milina',
      stop: 'lafkos-milina-waypoint-0',
    };
    expect(reconcileSelection(trailSelected, sampleMapData)).toEqual({
      categories: ['heritage'],
    });
  });

  it('keeps an unknown place or trail key so the UI can show a not-found message', () => {
    const unknownPlace = { categories: ['heritage' as const], place: 'does-not-exist' };
    expect(reconcileSelection(unknownPlace, sampleMapData)).toEqual(unknownPlace);
    expect(resolveSelection(unknownPlace, sampleMapData)).toEqual({
      notFoundKey: 'does-not-exist',
      notFoundKind: 'place',
    });

    const unknownTrail = { categories: [], trail: 'missing-trail' };
    expect(reconcileSelection(unknownTrail, sampleMapData)).toEqual(unknownTrail);
    expect(resolveSelection(unknownTrail, sampleMapData)).toEqual({
      notFoundKey: 'missing-trail',
      notFoundKind: 'trail',
    });
  });

  it('resolves a waypoint selection with both active stop and parent trail', () => {
    const resolved = resolveSelection(
      {
        categories: ['trail'],
        trail: 'lafkos-milina',
        stop: 'lafkos-milina-waypoint-0',
      },
      sampleMapData,
    );
    expect(resolved.feature).toBe(waypointMilina0);
    expect(resolved.trail).toBe(trailMilina);
    expect(resolved.stop).toBe(waypointMilina0);
    expect(resolved.notFoundKey).toBeUndefined();
  });

  it('derives visible places, trails, waypoints, list features, and selection from one state', () => {
    const view = deriveMapView({ categories: ['heritage'], query: 'Φάμπα' }, sampleMapData, 'el');
    expect(view.trailsVisible).toBe(false);
    expect(view.visiblePlaces).toEqual([placeMuseum]);
    expect(view.visibleTrails).toEqual([]);
    expect(view.visibleWaypoints).toEqual([]);
    expect(view.visibleFeatures).toEqual([placeMuseum]);
  });
});
