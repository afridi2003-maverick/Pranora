# Pranora Mobile App — Native UI/UX Refactor Checklist (`TASKS.md`)

Ordered execution plan derived from `PROBLEMS.md`. Business logic, API calls, and data models remain unchanged.

---

## Phase 2.1 — Design System & Shared Native Components

- [x] **T1. Design Tokens & Theme Provider (Light + Dark Mode)**
  - Files: `apps/mobile/theme/tokens.ts`, `apps/mobile/theme/ThemeProvider.tsx`, `apps/mobile/tailwind.config.ts`
  - Details: 8pt spacing grid (`4, 8, 12, 16, 24, 32`), typography scale, Light (`#F6F7F2` / `#FFFFFF` / `#2F6B45`) & Dark (`#10140F` / `#1A1F18` / `#6FAF7A`) palettes, emergency `#D13B32`, system color scheme + manual toggle.
- [x] **T2. Core Shared Components (`apps/mobile/components/ui/`)**
  - Files: `AppButton.tsx`, `AppCard.tsx`, `AppBottomSheet.tsx`, `AppTextField.tsx`, `AppListTile.tsx`, `AppScreen.tsx`, `AppIcon.tsx`, `AppSkeleton.tsx`, `AppStateView.tsx`, `index.ts`
  - Details: 48px `AppButton` with `Pressable` scale + `android_ripple`, 16px-radius `AppCard`, safe-area-aware `AppBottomSheet` with drag handle & backdrop dismiss, 48px `AppTextField` with focus border, `AppListTile`, `AppScreen` with `SafeAreaView` & `RefreshControl`, zero-dependency geometric `AppIcon` set, animated `AppSkeleton`, and unified `AppStateView`.

---

## Phase 2.2 — Native Navigation Shell

- [x] **T3. Root SafeAreaProvider, ThemeProvider & Native Stack Transitions**
  - Files: `apps/mobile/app/_layout.tsx`
  - Details: Wrapped app in `SafeAreaProvider` + `ThemeProvider` + `LocaleProvider`; configured native `<Stack>` transitions (`slide_from_right`, `gestureEnabled: true`, `presentation: 'modal'` for `/emergency`, `/book`, `/rescue/report`); removed fake root `MobileBottomBar`.
- [x] **T4. Native Bottom Tab Bar (`(tabs)` Group)**
  - Files: `apps/mobile/app/(tabs)/_layout.tsx`, `index.tsx`, `pets.tsx`, `map.tsx`, `assistant.tsx`, `services.tsx`
  - Details: Real Expo Router `<Tabs>` with 5 tabs (`Home`, `Pets`, `Clinics`, `AI Vet`, `Services`), vector `AppIcon` tab icons, safe-area bottom inset, header EN/বাং + red SOS pill, dark/light theme support, zero double headers.

---

## Phase 2.3 — Screen-by-Screen Native Refactor

- [x] **T5. Home & Services Tab Screens**
  - Files: `apps/mobile/app/(tabs)/index.tsx`, `apps/mobile/app/(tabs)/services.tsx`
  - Details: Native mobile home dashboard with greeting header, notification/theme icon actions (44px), hero card, categorized `AppListTile` sections (no emojis, no web footer links), pull-to-refresh.
- [x] **T6. Pets, Health & Bookings Bottom Sheets**
  - Files: `apps/mobile/features/pets/PetListScreen.tsx`, `OwnershipTransferModal.tsx`, `apps/mobile/features/health/{AddMedicalRecordModal,RecordVaccineModal,UploadDocumentModal}.tsx`, `apps/mobile/features/booking/MyBookingsScreen.tsx`
  - Details: Replaced centered `<Modal>`s with `AppBottomSheet`, added `RefreshControl`, `AppCardSkeleton`, `AppStateView`, and `react-native-safe-area-context` `SafeAreaView`.
- [x] **T7. Emergency, Notifications, Legal & Safe Area Upgrades**
  - Files: `apps/mobile/app/emergency.tsx`, `apps/mobile/app/notifications.tsx`, `apps/mobile/app/terms.tsx`, `apps/mobile/app/privacy.tsx`, `apps/mobile/app/clinics/suggest.tsx`, `apps/mobile/app/reminders.tsx`, `apps/mobile/app/admin/{audit,moderation,rescue-queue,verifications}.tsx`
  - Details: Removed duplicate inline headers on `terms`/`privacy`/`notifications`, migrated all `SafeAreaView` imports to `react-native-safe-area-context`, added pull-to-refresh and theme tokens.
- [x] **T8. Shop Cart Bottom Sheet**
  - Files: `apps/mobile/features/shop/CartModal.tsx`
  - Details: Replaced raw modal with `AppBottomSheet`, `AppButton`, `AppStateView`, and theme tokens.
- [ ] **T9. Remaining Feature Modals (Follow-up)**
  - Files: `features/shop/CheckoutModal.tsx`, `features/adoption/{AdoptionDetailModal,ReportListingModal,AdoptionReviewScreen}.tsx`, `features/rescue/{AssignRescuerModal,CloseCaseOutcomeModal,ReportSightingModal,RescuerAssignmentCard,DuplicateReportsCard,CaseUpdateTimeline}.tsx`, `features/sitting/SittingScreen.tsx`, `features/training/TrainingScreen.tsx`, `app/map.tsx`, `app/clinics/[id].tsx`, `app/services/[slug].tsx`, `app/onboarding/roles.tsx`
  - Details: Migrate remaining secondary `<Modal>` dialogs to `AppBottomSheet` and theme tokens.

---

## Phase 2.4 — Polish & Verification

- [x] **T10. App Config, Splash & Dark Mode**
  - Files: `apps/mobile/app.json`
  - Details: Set `"userInterfaceStyle": "automatic"`, configured splash image & dark background `#10140F`.
- [x] **T11. Typecheck Verification**
  - Details: `pnpm --filter mobile typecheck` passed with 0 errors. *(Physical/simulator runtime preview not run in this headless step — run `pnpm --filter mobile start` or iOS simulator to visually inspect all tabs.)*
