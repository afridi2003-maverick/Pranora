---
name: pranora-api
description: Conventions for the shared packages that hold database calls, types and validation - packages/api, packages/types and packages/validation. Use when adding or changing a query, RPC call, Zod schema or shared type.
---

# Shared data layer

Web and mobile both use these packages. A changed signature affects both.

## Where things go

| Need | Place |
|---|---|
| Database calls | `packages/api/src/<area>/`, exported through `packages/api/src/index.ts` |
| Supabase client and config | `packages/api/src/client.ts` |
| Photo upload | `storePhotos` in `packages/api/src/photos.ts` |
| Zod schemas and their types | `packages/validation/src/<area>.ts` |
| Generated database types | `packages/types/src/database.types.ts` |

Rules without a database call sit in their own file so tests can load them: `shop/vendorRules.ts`, `rescue/rescuerRules.ts`, `provider/doctorRules.ts`.

## A function

```ts
/** The signed-in person's pet shop, or null when they have none. */
export async function getMyShop(client: TypedSupabaseClient, userId: string): Promise<MyShop | null> {
  const { data, error } = await (client as any).from('providers').select('id, name_en, name_bn')...;
  if (error) throw error;
  return data && { id: data.id, nameEn: data.name_en, nameBn: data.name_bn ?? data.name_en };
}
```

- The first argument is the client. Never create one inside.
- Throw errors. `useLiveData` turns them into the error state; returning `[]` hides them.
- Return camelCase objects with an exported interface.
- RPC arguments start with `p_`: `client.rpc('get_shop_overview', { p_provider_id: shopId })`.
- Select named columns for people's data. Leave out phone, address and medical fields the screen does not show.
- Lists take `page` and `pageSize`, ask for one extra row and return `toPage(rows, pageSize)` from `provider/doctorRules.ts`. Sort by a second unique column so pages do not overlap.

## Validation

- The form and the database check the same limits, for example `ProductInputSchema` and the `products` constraints.
- Prices are `numeric(10,2)` and never negative; a sale price is below the price.
- Phone numbers: `phoneSchema` for stored ones, `typedPhoneSchema` for what people type.

## Common mistakes

- Import between source files with the `.ts` ending (`'../photos.ts'`) when a test loads the file. Node runs them without a bundler.
- Editing `database.types.ts` by hand. It comes from `pnpm db:types`, which needs a local Supabase.
- Trusting a filter as protection. `.eq('provider_id', id)` narrows the result; RLS protects it.
- Using the `MOCK_*` lists for signed-in people.

## Done

- [ ] Searched `apps/web`, `apps/mobile`, `packages` and `tests` for users of anything you changed
- [ ] `pnpm typecheck` passes for all packages
- [ ] Rules without a database call have a test in `tests/e2e/`
