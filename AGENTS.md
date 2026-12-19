# Lafkos Guide — Agent Instructions & Conventions

This document provides architectural rules, content management conventions, and skill instructions for all AI agents and engineers working on **Lafkos Guide**.

---

## 1. Project Overview & Architecture

- **Public Site:** Static-first [Astro](https://astro.build/) site (`src/`) with localized bilingual routes (`/el/` and `/en/`).
- **Interactive Map:** Progressive [MapLibre GL JS](https://maplibre.org/) island with optional PMTiles support and OpenFreeMap vector basemap fallback.
- **Content Archive:** All editorial content lives in git in `src/data/content.ts`. There is no CMS (see ADR 0002).
- **Default Locale:** **Greek (`el`)** is the primary default locale. English (`en`) is the secondary locale. Root `/` redirects to `/el/`.
- **Content Boundary:** Astro pages consume structured domain types from `src/lib/content-api.ts`, which reads the Content Archive.

---

## 2. Content Authoring

When asked to add, draft, update, or batch-add places, trails, stories, or categories:

👉 **MUST read and follow the skill:** [`skills/content-authoring/SKILL.md`](skills/content-authoring/SKILL.md)

- Edit `src/data/content.ts` directly. Every entry must be bilingual (`el` + `en`), have a stable kebab-case
  `entityKey`, attributed images (`src`, `alt`, `credit`, `license`), at least one source, and
  `[longitude, latitude]` coordinates inside South Pelion `[23.08, 39.04, 23.42, 39.32]`.
- `tests/content-archive.test.ts` enforces these rules; `pnpm test` must pass before committing content.
- Field contracts: [`docs/content-management.md`](docs/content-management.md).

## 3. Changing the Content Model

When adding or changing a field on an entry, update together:

1. `src/lib/content.ts`: TypeScript interfaces and Zod schemas.
2. `tests/content-archive.test.ts`: the archive entry contract.
3. `src/data/content.ts`: backfill existing entries if the field is required.
4. The pages/components that render the field.
5. `docs/content-management.md` and, if authoring rules change, `skills/content-authoring/SKILL.md`.

---

## 4. Quick Start, Key Files & Gotchas

```bash
pnpm install
pnpm dev        # Astro dev server on http://localhost:4321
pnpm preview    # Serve the last production build locally
```

No environment variables are required for normal page work.

Key files:

| Concern                                      | File                                                      |
| -------------------------------------------- | --------------------------------------------------------- |
| Public content contract and Zod schemas      | `src/lib/content.ts`                                      |
| Content Archive and read boundary            | `src/data/content.ts`, `src/lib/content-api.ts`           |
| Page shell, canonical, hreflang, social tags | `src/layouts/BaseLayout.astro`, `src/lib/urls.ts`         |
| JSON-LD graphs                               | `src/lib/structured-data.ts`                              |
| Built-site SEO/link/payload audit            | `src/lib/seo-audit.ts`, `scripts/audit-seo.ts`            |
| Map island and clustering                    | `src/components/MapExplorer.tsx`, `src/lib/map-points.ts` |
| AI/agent index (`/llms.txt`)                 | `src/lib/llms.ts`, `src/pages/llms.txt.ts`                |

Gotchas:

- The production origin is duplicated in `astro.config.mjs`, `src/lib/urls.ts`, `public/robots.txt`,
  and `vercel.json`. Change all four together; contracts assert the current host.
- Root `/` is a permanent redirect, deliberately `noindex`, and filtered out of the sitemap.
- Keep the `maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url` import. Without it the built worker
  chunk 404s and the map never finishes loading.
- Remote images are resized only for allowlisted hosts in `src/lib/images.ts` (Wikimedia,
  Unsplash). Add a host there before relying on responsive variants.
- Page titles are capped by `formatPageTitle()`; long editorial titles drop the brand suffix instead
  of being truncated. Detail pages must still pass a stable `alternateHref` for translated slugs.

---

## 5. Verification & Quality Gates

Before finalizing changes, run the project verification suite:

```bash
pnpm lint                    # ESLint checks
pnpm check                   # Astro & TypeScript typechecking
pnpm test                    # Vitest unit & integration tests
pnpm build                   # Verify static site builds cleanly
pnpm test:e2e                # Playwright end-to-end tests
```

---

## 6. Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues for `lefos13/lafkos` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` (created lazily) plus `docs/adr/`. See `docs/agents/domain.md`.
