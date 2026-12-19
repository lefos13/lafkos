# Retire Sanity; the git-tracked Content Archive is the source of truth

Sanity Studio was the editorial master, with `src/data/content.ts` as an offline fallback kept in sync by pull/export/import scripts. In practice content is authored by the maintainer and agents working directly with coordinates and geometry, the two-way sync caused drift, and every CMS write fired a webhook that spawned production deployments. We removed Sanity entirely: the **Content Archive** in `src/data/` is edited in git, validated by the Zod content contract and tests, and published through normal commits and deploys.

## Considered Options

- **Keep Sanity as master (ADR 0001's approach)**: dropped. A second source of truth required mandatory pulls before every edit and guarded bulk imports to avoid deployment storms, with no editors outside the repo to justify it.
- **Keep `studio/` dormant**: rejected; git history preserves it if a CMS is ever needed again.

## Consequences

- Content changes require a commit; there is no non-technical editing UI.
- Images and sources stay on external hosts (Wikimedia, OSM, etc.); nothing was hosted on the Sanity CDN.
