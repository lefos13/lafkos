import { describe, expect, it } from 'vitest';
import {
  calculateBounds,
  formatDistance,
  getGeometryBounds,
  haversineDistanceMeters,
  lineDistanceMeters,
  pointToLineDistanceMeters,
} from '../src/lib/geometry';

describe('geometry utilities', () => {
  it('returns zero for identical coordinates', () => {
    expect(haversineDistanceMeters([23, 39], [23, 39])).toBe(0);
  });

  it('calculates a useful line distance', () => {
    const distance = lineDistanceMeters([
      [23.24665, 39.17795],
      [23.24792, 39.18038],
    ]);
    expect(distance).toBeGreaterThan(250);
    expect(distance).toBeLessThan(350);
  });

  it('formats distances for the visitor locale', () => {
    expect(formatDistance(1450, 'en')).toContain('1.5');
    expect(formatDistance(1450, 'el')).toContain('1,5');
  });

  it('calculates bounding box for coordinate lists and geometries', () => {
    const coordinates: Array<[number, number]> = [
      [23.24, 39.17],
      [23.35, 39.25],
      [23.21, 39.12],
    ];
    const bounds = calculateBounds(coordinates);
    expect(bounds).toEqual([
      [23.21, 39.12],
      [23.35, 39.25],
    ]);

    expect(calculateBounds([])).toBeUndefined();

    const lineBounds = getGeometryBounds({
      type: 'LineString',
      coordinates: [
        [23.1, 39.1],
        [23.2, 39.3],
      ],
    });
    expect(lineBounds).toEqual([
      [23.1, 39.1],
      [23.2, 39.3],
    ]);

    const pointBounds = getGeometryBounds({
      type: 'Point',
      coordinates: [23.24, 39.17],
    });
    expect(pointBounds).toEqual([
      [23.24, 39.17],
      [23.24, 39.17],
    ]);
  });

  describe('pointToLineDistanceMeters', () => {
    it('returns zero when the point matches a vertex on the line', () => {
      const line: Array<[number, number]> = [
        [23.24, 39.17],
        [23.26, 39.17],
      ];
      expect(pointToLineDistanceMeters([23.24, 39.17], line)).toBe(0);
      expect(pointToLineDistanceMeters([23.26, 39.17], line)).toBe(0);
    });

    it('returns perpendicular distance to the interior of a segment', () => {
      const start: [number, number] = [23.24, 39.17];
      const end: [number, number] = [23.26, 39.17];
      const midpoint: [number, number] = [23.25, 39.17];
      const offset: [number, number] = [23.25, 39.171];

      const toLine = pointToLineDistanceMeters(offset, [start, end]);
      const toMidpoint = haversineDistanceMeters(offset, midpoint);
      const toStart = haversineDistanceMeters(offset, start);
      const toEnd = haversineDistanceMeters(offset, end);

      expect(toLine).toBeCloseTo(toMidpoint, 0);
      expect(toLine).toBeLessThan(toStart / 4);
      expect(toLine).toBeLessThan(toEnd / 4);
    });

    it('clamps to the nearest endpoint when the foot lies outside the segment', () => {
      const start: [number, number] = [23.24, 39.17];
      const end: [number, number] = [23.25, 39.17];
      const beyondEnd: [number, number] = [23.26, 39.171];

      expect(pointToLineDistanceMeters(beyondEnd, [start, end])).toBeCloseTo(
        haversineDistanceMeters(beyondEnd, end),
        3,
      );
    });

    it('picks the closest segment across a multi-segment line', () => {
      const line: Array<[number, number]> = [
        [23.2, 39.17],
        [23.22, 39.17],
        [23.22, 39.19],
        [23.26, 39.19],
      ];
      const nearThirdSegment: [number, number] = [23.24, 39.1905];
      const expected = haversineDistanceMeters(nearThirdSegment, [23.24, 39.19]);

      expect(pointToLineDistanceMeters(nearThirdSegment, line)).toBeCloseTo(expected, 0);
    });

    it('handles empty, single-point, and zero-length segments', () => {
      expect(pointToLineDistanceMeters([23.24, 39.17], [])).toBe(Infinity);
      expect(pointToLineDistanceMeters([23.25, 39.17], [[23.24, 39.17]])).toBeCloseTo(
        haversineDistanceMeters([23.25, 39.17], [23.24, 39.17]),
        3,
      );
      expect(
        pointToLineDistanceMeters(
          [23.25, 39.17],
          [
            [23.24, 39.17],
            [23.24, 39.17],
          ],
        ),
      ).toBeCloseTo(haversineDistanceMeters([23.25, 39.17], [23.24, 39.17]), 3);
    });
  });
});
