# Lafkos Guide — Content Management

All editorial content lives in the **Content Archive**: the git-tracked file `src/data/content.ts`.
There is no CMS. Content changes are commits, validated by tests and published by the normal deploy.
See [ADR 0002](adr/0002-retire-sanity-content-archive-in-git.md) for why.

---

## 1. Architecture

```
src/data/content.ts         Content Archive: categories, places, trails, stories
        │
        ▼
src/lib/content.ts          Contract: TypeScript types + Zod schemas
src/lib/content-api.ts      Read boundary: getContentArchive(), find*(), publicMapData()
        │
        ▼
src/pages/[locale]/…        Static bilingual pages (/el/, /en/) and the map island
```

- Pages read content only through `src/lib/content-api.ts`; never import `src/data/content.ts` from a page.
- `tests/content-archive.test.ts` is the editorial gate: every entry is validated against the entry
  contract, the South Pelion bounds, key/slug uniqueness, and reference integrity.
- `src/data/timeline.ts` holds the historical timeline and is edited the same way.

---

## 2. Entry contracts

Every **Place**, **Trail** and **Story** shares:

- `entityKey`: unique lowercase kebab-case key (e.g. `lafkos-square`). Never change it once published; other
  entries reference it.
- `slug`, `title`, `summary`, `body`, `eyebrow`: localized `{ el, en }`. Greek is the default locale; both are
  required.
- `sources`: at least one `{ label, url }` citation or mapping reference.
- `featured`, `isUnverified`: curation flags. `isUnverified: true` shows a "needs local verification" notice on the page.
- Optional editorial metadata: `seo.{el,en}.{title ≤70, description ≤320, socialImage}`, `publishedAt`,
  `modifiedAt` (ISO dates), `author.{el,en}`.

Every image is `{ src, alt (≤240), credit, license }`. Remote images get responsive variants only for hosts
allowlisted in `src/lib/images.ts` (Wikimedia, Unsplash).

### Place (`kind: 'place'`)

- `category`: one of `heritage`, `architecture`, `sacred`, `nature`, `viewpoint`, `community`, `stay`
  (`stay` is labeled **Φιλοξενία / Stay**).
- `geometry`: GeoJSON `Point` (or `Polygon`); `mapAnchor`: the `[lng, lat]` marker position.
- `images`: at least one. `practical`: localized notes (hours, access, seasonality).
- `videoUrl`: optional, non-localized `https://` YouTube URL (watch, youtu.be, shorts, embed). Rendered via
  `youtube-nocookie`, the only frame host the CSP allows.

### Trail (`kind: 'trail'`)

- `routeType`: `hiking` (default when absent), `drive`, or `mixed` (drive plus walk-in).
- `geometry`: one `LineString` for the whole route; mixed routes concatenate segments into that single line.
- `distanceMeters` must stay within 5% of the geometry's measured length (tested).
- `durationMinutes`, `elevationGainMeters`, `difficulty` (`easy` | `moderate` | `demanding`). For drives,
  difficulty describes road/access character, not fitness.
- `surface`, `safety`: localized. For mixed routes, describe the handover and walk-in explicitly.
- `waypoints`: at least one `{ title, coordinate, placeKey?, image? }`. A `placeKey` must match an existing
  Place `entityKey`; it suppresses a duplicate synthetic map pin. Mixed routes include a handover waypoint.
- `videoUrl`: as for places.

### Story (`kind: 'story'`)

- `image`: hero image with full attribution.
- `event`: optional `{ month 1–12, dayStart?, dayEnd? ≥ dayStart, whenLabel: { el, en } }`.
- `relatedKeys`: entity keys of places/trails/stories referenced in the narrative; each must exist.

### Category

Taxonomy with map colour and icon: `heritage`, `architecture`, `sacred`, `nature`, `viewpoint`, `community`,
`trail`, `stay`.

---

## 3. Coordinates

GeoJSON order is `[longitude, latitude]`. Every coordinate (geometry, `mapAnchor`, waypoints) must sit inside
the South Pelion bounds `[23.08, 39.04, 23.42, 39.32]` (`contentConfig.bounds`).

---

## 4. Workflow

1. Edit `src/data/content.ts` (follow `skills/content-authoring/SKILL.md` when an agent does it).
2. Run `pnpm test` — the archive suite names the exact entry and field that fails.
3. Run `pnpm build` (and `pnpm audit:seo` for new pages), then commit and open a PR.

Changing the shape of an entry means updating, together: `src/lib/content.ts`, `tests/content-archive.test.ts`,
the pages/components that render the field, and this document.
