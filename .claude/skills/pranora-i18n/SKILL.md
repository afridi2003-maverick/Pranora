---
name: pranora-i18n
description: Rules for Bangla and English text, and for formatting money, dates, distance and phone numbers. Use when adding or changing any visible text, a translation file or namespace, or when showing a price, date or number.
---

# Bangla and English

Bangla (`bn`) is the default. Every string exists in both languages.

## Where things go

- Text: `packages/i18n/locales/{bn,en}/<namespace>.json`
- `t()` and `useLocale()`: `packages/i18n/src/context.tsx`
- Formatters: `packages/i18n/src/formatters.ts`
- `pickLocale()` and locale helpers: `packages/i18n/src/locale.ts`

Dashboards use `dash-core` (shared), `dash-consumer`, `dash-admin` and `dash-work` (doctor, shop, rescuer).

## Using it

```tsx
const { t, locale } = useLocale();
t('dash-work:vendor.title');            // namespace:path
t('dash-work:doctor.nowServing', { serial: 7 });  // the text holds {{serial}}
```

- Without a namespace, `t('x.y')` reads `common`.
- Money, numbers and dates: `formatCurrency`, `formatNumber`, `formatDate`, `formatShortDate`, `formatDateTime`, `formatTime`, `formatRelativeDate`, `formatDistance`, `formatDuration`, `formatPetAge`. Pass `locale`; they give ৳ and Bangla digits.
- Phone numbers are stored as `+8801XXXXXXXXX`. Clean input with `normalizeBdPhoneInput` from `@pranora/validation`.
- Two-language database columns end in `_bn` and `_en`. Read them with `pickLocale(row, 'name', locale)`, because one can be missing.

## Adding a namespace

1. Create the file in both `locales/bn` and `locales/en`.
2. Import and register both in `context.tsx`.
3. Add the name to `NAMESPACES` in `config.ts`.

## Common mistakes

- A missing key does not fail: `t()` shows the key itself on the page. The parity test only compares the two files, so search for the key you used.
- Copying the older `isBangla ? '...' : '...'` pattern. New text goes in the JSON files.
- Joining translated pieces with `+`. Word order differs, so use one string with `{{params}}`.
- Leaving English text in the `bn` file. The test does not notice.
- Reading or writing these files in Windows PowerShell without `-Encoding UTF8`, which breaks the Bangla.

## Done

- [ ] Same keys in bn and en, none empty: `node --experimental-strip-types --test tests/e2e/i18n-parity.e2e.test.ts`
- [ ] Unused keys removed from both files
- [ ] The screen was opened in both languages and nothing is cut off
