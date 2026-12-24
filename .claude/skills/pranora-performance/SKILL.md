---
name: pranora-performance
description: Pranora's speed targets, current page sizes and the patterns used for paging, images and queries. Use when a page, query or build is slow, when adding a dependency, long list or images, or when asked to improve speed.
---

# Performance

## Targets (`docs/rules.md`)

| Item | Target |
|---|---|
| Web LCP on 4G | under 2.5 s |
| Web JavaScript, first load | under 200 KB |
| Nearest vet result | under 1.5 s |
| App cold start | under 3 s |
| Image | under 150 KB, WebP |

Many users have cheap Android phones and slow connections.

## Now

Build of 2026-12-24: 103 KB is shared by every page, and dashboard pages load about 350 to 375 KB. That is over the target, so do not add to it.

- Measure with `pnpm --filter web build` and read the "First Load JS" column.
- `packages/i18n/src/context.tsx` imports every text file in both languages, so all pages carry all of them.
- Feature folders export through `index.ts`. Importing one part of a large feature can pull in the rest.

## Patterns to use

- Long lists: `page` and `pageSize` in the API function, one extra row, `toPage()`. Show them with `PagerButtons` (`features/provider/`) or `AdminPager` (`components/`).
- Totals: one RPC, such as `get_shop_overview`, not several full lists counted in the browser.
- Independent requests: `Promise.all`.
- Queries: name the columns, and add an index for new filter and sort columns.
- RLS runs for each row. Index the columns a policy compares.
- `useLiveData` reloads when `deps` change. Put ids and numbers there, not new objects.
- Map: search 500 ms after movement stops, and group more than 30 markers.
- Local pictures: `next/image`. Uploaded photos use `<img>`, so give them a size and `loading="lazy"`.

## Common mistakes

- Adding a library for something `packages/ui`, `packages/i18n` or the browser already does.
- Loading everything and filtering in the browser. Supabase stops at 1000 rows without an error.
- Calling Google Places or Geocoding while the map moves. Each call costs money.
- Judging speed from `next dev`.

## Done

- [ ] The number before and after is in the report, measured the same way
- [ ] First Load JS of the changed pages did not grow without a reason
- [ ] Loading states still show, and nothing jumps when data arrives
