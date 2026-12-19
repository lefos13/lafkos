# Lafkos Guide

Lafkos Guide is a bilingual Greek/English cultural map and local archive for Lafkos and South
Pelion. It is a static-first Astro site with React only for the MapLibre island. All content
lives in the git-tracked Content Archive (`src/data/content.ts`).

## Run locally

```bash
pnpm install
pnpm dev
```

Useful commands:

```bash
pnpm lint                     # Lint codebase
pnpm check                    # Typecheck Astro and TypeScript
pnpm test                     # Run Vitest unit & integration tests
pnpm test:e2e                 # Run Playwright end-to-end tests
pnpm build                    # Build static site for production
```

## Content & Editorial Workflow

Edit `src/data/content.ts`, run `pnpm test` (the Content Archive suite validates every entry), and commit.
Pages read content only through `src/lib/content-api.ts`. For field contracts and rules, see
[Content Management Documentation](docs/content-management.md).

## Deployment Shape

- Build the public package with `pnpm build` and deploy `dist/` to Cloudflare Pages.
- Host the bounded South Pelion PMTiles archive on an R2 custom domain with restrictive CORS.
- Keep OSM/Protomaps attribution visible and retain security headers in `public/_headers`.

See [docs/adr/](docs/adr/) for architectural decisions and trade-offs.
