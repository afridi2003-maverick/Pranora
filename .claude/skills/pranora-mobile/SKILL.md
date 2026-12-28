---
name: pranora-mobile
description: Structure and limits of the Expo app in apps/mobile. Use when adding or changing a mobile screen, component, theme or native setting, or when a change in packages/ could affect the app.
---

# Mobile app

Expo SDK 51, React Native 0.74, Expo Router 3.5, NativeWind 2, React 18.2.

## Where things go

| Need | Place |
|---|---|
| Screens | `apps/mobile/app/`, tabs in `app/(tabs)/`, sign-in in `app/(auth)/` |
| Screen titles and modal presentation | `apps/mobile/app/_layout.tsx` |
| Feature UI | `apps/mobile/features/<feature>/`, same folder names as the web |
| Shared parts | `apps/mobile/components/ui/`: `AppScreen`, `AppButton`, `AppCard`, `AppTextField`, `AppListTile`, `AppBottomSheet`, `AppStateView`, `AppSkeleton`, `AppIcon` |
| Colours, spacing, type | `apps/mobile/theme/tokens.ts`, read with `useTheme()` |
| App id, permissions | `apps/mobile/app.json` |

Text, formatters, API calls and Zod schemas come from the same `@pranora/*` packages as the web.

## Different from the web

- Screens load with the mobile `useLiveData` and `LoadGate`, and change data with `state.save`. `MOCK_*` and `lib/samples.ts` show only when no Supabase project is set up. A few screens still use fake delays, for example `app/clinics/report.tsx`. Check a screen before assuming it saves anything, and say so in your report.
- `/` is the welcome screen for visitors and the dashboard of the person's role after sign-in: `features/dashboard/DashboardHome.tsx`. There is no landing page.
- The assistant asks the web server first, then a downloaded model (`lib/offlineAi.ts`), then the built-in answers. Emergencies always get the built-in answer at once.
- `llama.rn` stays at 0.9.x: later versions need React Native's new architecture. It does not run in Expo Go or a browser.
- The demo accounts exist only in `apps/web`.
- Public variables start with `EXPO_PUBLIC_`, not `NEXT_PUBLIC_`.
- Known interface problems are listed in `PROBLEMS.md`.

## Commands

```bash
pnpm dev:mobile
pnpm --filter mobile typecheck
```

`pnpm lint` does not cover mobile. There are no mobile tests.

## Common mistakes

- Upgrading `react`, `tailwindcss` or `nativewind` here to match the web. Mobile is held at 18.2.0, 3.3.2 and 2.x.
- Removing the React resolver in `metro.config.js`. It keeps one copy of React across the packages.
- Using browser objects (`window`, `document`, `localStorage`) in `packages/` without a check. The app loads that code too.
- Editing only one of `tailwind.config.js` and `tailwind.config.ts`.

## Done

- [ ] `pnpm --filter mobile typecheck` passes
- [ ] Text in bn and en through `t()`
- [ ] Works in dark and light with `useTheme()` colours
- [ ] Report says whether the screen uses real or sample data, and whether it was run on a device
