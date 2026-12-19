# Lafkos Guide — Agent Instructions & Conventions

This document provides architectural rules, content management conventions, and skill instructions for all AI agents and engineers working on **Lafkos Guide**.

---

## 1. Project Overview & Architecture

- **Public Site:** Static-first [Astro](https://astro.build/) site (`src/`) with localized bilingual routes (`/el/` and `/en/`).
- **Interactive Map:** Progressive [MapLibre GL JS](https://maplibre.org/) island with optional PMTiles support and OpenFreeMap vector basemap fallback.
- **Editorial CMS:** [Sanity Studio v3](https://www.sanity.io/) workspace package (`studio/`) using `@sanity/document-internationalization`.
- **Default Locale:** **Greek (`el`)** is the primary default locale. English (`en`) is the secondary locale. Root `/` redirects to `/el/`.
- **Content Boundary:** Astro pages consume structured domain types from `src/lib/content-api.ts` which queries Sanity when configured, falling back to `src/data/content.ts` when offline or unconfigured.

---

## 2. Content Authoring, CMS Authority & Bidirectional Sync Contract

When asked to add, draft, update, or batch import cultural places, hiking routes, local stories, or categories:

👉 **MUST read and follow the skill:** [`skills/sanity-cms-import/SKILL.md`](skills/sanity-cms-import/SKILL.md)

### ⚠️ MANDATORY WORKFLOW RULES (Strictly Enforced for all Agents)

To prevent data loss and prevent spawning excessive production deployments via Sanity Webhooks, all agents **MUST** strictly adhere to these rules:

#### Rule 1: Sanity Studio / Content Lake is the Authoritative Master

- Sanity CMS is the primary editorial source of truth for all production content.
- Any changes made by editors or users directly in the Sanity Studio UI take precedence over static seed files.

#### Rule 2: STRICT BAN on Unverified Bulk Imports (Webhook & Deployment Protection)

- **NEVER by any means trigger bulk dataset imports (`pnpm studio:import-seed` or `sanity dataset import`) without explicit prior user confirmation.**
- Bulk imports stream documents across multiple transaction chunks, causing Sanity to fire multiple webhook requests in rapid succession that spawn dozens of redundant Vercel production deployments.

#### Rule 3: Single Document Imports Only & Multi-Import Verification Threshold

- **Only single-document granular imports (`scripts/import-entry.ts --direct`) are allowed by default.**
- Even with granular direct imports, agents must consider that each direct import triggers a production deployment via the CMS webhook.
- **If more than 1 or 2 direct imports are needed, the agent MUST first notify the user and obtain explicit acceptance before triggering them.**

#### Rule 4: ALWAYS Pull Cloud Edits Before Modifying Content

- When updating local seed files or synchronizing with the CMS, you **MUST ALWAYS** pull live cloud content first:
  ```bash
  pnpm studio:pull-content
  ```
- If the user explicitly authorizes a bulk re-seed after verification:
  ```bash
  # 1. Pull live cloud edits:
  pnpm studio:pull-content
  # 2. Export local seed:
  pnpm studio:export-seed
  # 3. Import seed into Sanity (ONLY with explicit user approval):
  pnpm studio:import-seed
  ```

### Core Invariants from the Skill:

1. **Always Bilingual:** Every entry requires full Greek (`el`) and English (`en`) translations.
2. **Stable Entity Key:** Use unique lowercase kebab-case `entityKey` (e.g. `lafkos-square`, `forlidas-cafe`) matching both language documents.
3. **Mandatory Image Attribution:** Every image must provide `src` (or `externalUrl`), `alt`, `credit`, and public `license`.
4. **Mandatory Sources:** Every cultural/trail/story item must provide at least one historical citation or mapping reference in `sources`.
5. **Bounding Box:** GeoJSON coordinates `[longitude, latitude]` must be within South Pelion `[23.08, 39.04, 23.42, 39.32]`.
6. **Mandatory CMS Sync & Pull Contract:** Content must sync to Sanity CMS; always pull cloud state (`pnpm studio:pull-content`) before bulk seeding.

### Automated CLI Tooling Reference:

- **Pull live CMS content to local files:**
  ```bash
  pnpm studio:pull-content
  ```
- **Granular single-entry direct import to Sanity:**
  ```bash
  npx tsx scripts/import-entry.ts --file path/to/entry.json --direct
  ```
- **Validate and append entry to NDJSON:**
  ```bash
  npx tsx scripts/import-entry.ts --file path/to/entry.json
  ```
- **Export local seed dataset to NDJSON:**
  ```bash
  pnpm studio:export-seed
  ```
- **Import NDJSON seed dataset into Sanity:**
  ```bash
  pnpm studio:import-seed
  ```

## 3. Data Structure Evolution & Synchronization Contract

When modifying or adding fields to content models, you **MUST** update all 7 boundary layers in lockstep:

1. **Domain Contract:** `src/lib/content.ts` (Zod schemas and TypeScript interfaces).
2. **Sanity Studio Schemas:** `studio/schemaTypes.ts` (Sanity `defineField` / `defineType` declarations, `isUniquePerLanguage`).
3. **Studio Desk Navigation:** `studio/structure.ts` (Filters, categories, difficulty views, and audit queues).
4. **Seed Exporter:** `scripts/export-sanity-seed.ts` (NDJSON serialization).
5. **Entry Import CLI:** `scripts/import-entry.ts` (CLI validator and translator).
6. **Astro Adapter & GROQ Queries:** `src/lib/sanity-transform.ts` and `src/lib/content-api.ts` (GROQ queries, document merging, Zod parsing).
7. **Skill & Docs:** `skills/sanity-cms-import/SKILL.md` and `docs/content-management.md`.

---

## 4. Quick Start, Key Files & Gotchas

```bash
pnpm install
pnpm dev        # Astro dev server on http://localhost:4321
pnpm preview    # Serve the last production build locally
```

No environment variables are required for normal page work: without Sanity credentials the
adapter serves the embedded seed archive and the footer reports the fallback source.

Key files:

| Concern                                      | File                                                      |
| -------------------------------------------- | --------------------------------------------------------- |
| Public content contract and Zod schemas      | `src/lib/content.ts`                                      |
| Sanity/seed adapter boundary                 | `src/lib/content-api.ts`, `src/lib/sanity-transform.ts`   |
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
- Remote images are resized only for allowlisted hosts in `src/lib/images.ts` (Wikimedia, Sanity CDN,
  Unsplash). Add a host there before relying on responsive variants.
- Sanity Studio cannot import from `src/`; the YouTube URL validator is intentionally duplicated in
  `studio/schemaTypes.ts` and must stay in sync.
- Page titles are capped by `formatPageTitle()`; long editorial titles drop the brand suffix instead
  of being truncated. Detail pages must still pass a stable `alternateHref` for translated slugs.

---

## 5. Verification & Quality Gates

Before finalizing changes, run the project verification suite:

```bash
pnpm lint                    # ESLint checks
pnpm check                   # Astro & TypeScript typechecking
pnpm test                    # Vitest unit & integration tests
pnpm --filter @lafkos/studio build  # Verify Sanity Studio builds cleanly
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
