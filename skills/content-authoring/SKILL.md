---
name: content-authoring
description: Add or update places, trails, stories, or categories in the Lafkos Guide Content Archive (src/data/content.ts). Use when asked to draft, edit, correct, or batch-add guide content, coordinates, routes, images, or sources.
---

# Content authoring

The **Content Archive** (`src/data/content.ts`) is the only source of editorial content. There is no CMS:
edit the file, validate with tests, commit.

Field-by-field contracts live in `docs/content-management.md`. Read it before adding a new entry kind or an
unfamiliar field.

## Invariants (enforced by `tests/content-archive.test.ts`)

1. **Bilingual**: every localized field has non-empty Greek (`el`) and English (`en`). Greek is the default
   locale; write it first-class, not as a translation afterthought.
2. **Stable `entityKey`**: unique lowercase kebab-case. Never rename a published key; other entries
   (`placeKey`, `relatedKeys`) point at it.
3. **Unique slugs** per kind and locale.
4. **Attributed images**: `src`, `alt`, `credit`, `license` on every image.
5. **Sourced**: at least one `sources` entry per place, trail, and story.
6. **Inside South Pelion**: every `[longitude, latitude]` within `[23.08, 39.04, 23.42, 39.32]`. Watch the
   order: longitude first.
7. **Honest trail distance**: `distanceMeters` within 5% of the `LineString` length.
8. **Resolvable references**: waypoint `placeKey` and story `relatedKeys` must exist.

## Steps

1. Read the neighbouring entries of the same kind in `src/data/content.ts` and match their shape and tone.
2. Make the edit. Keep `isUnverified: true` for anything not verified on the ground.
3. Run `pnpm test`. Fix whatever entry/field the archive suite names.
4. For new entries, run `pnpm build` and check the new `/el/` and `/en/` pages render.
5. Commit with a `feat(content):` or `fix(content):` message.
