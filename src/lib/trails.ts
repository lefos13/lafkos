import type { Trail } from './content';
import type { Locale } from './locales';
import { getCopy } from './ui-copy';

export interface GroupedTrails {
  hikes: Trail[];
  drives: Trail[];
}

export function groupTrails(trails: Trail[]): GroupedTrails {
  const hikes: Trail[] = [];
  const drives: Trail[] = [];

  for (const trail of trails) {
    if (trail.routeType === 'drive' || trail.routeType === 'mixed') {
      drives.push(trail);
    } else {
      hikes.push(trail);
    }
  }

  return { hikes, drives };
}

export function getTrailTypeLabel(trail: Pick<Trail, 'routeType'>, locale: Locale): string {
  const ui = getCopy(locale);
  if (trail.routeType === 'drive') return ui.trailTypeDrive;
  if (trail.routeType === 'mixed') return ui.trailTypeMixed;
  return ui.trailTypeHiking;
}
