# Pranora Mobile App — Native UI/UX Audit (`PROBLEMS.md`)

Audit of `apps/mobile/` (Expo SDK 51, React Native 0.74.5, Expo Router 3.5, NativeWind 2).

---

## 1. Navigation

1. **Fake Bottom Bar Outside `<Stack>` Instead of Native `<Tabs>`**
   - **File:** `apps/mobile/app/_layout.tsx` (`MobileBottomBar`)
   - **Problem:** A custom `<View>` tab bar is rendered *outside* `<Stack>` and calls `router.push(...)` on every tap. Switching tabs pushes onto a single flat stack (causing back-button accumulation on tab roots), lacks per-tab navigation state, lacks scroll-to-top on re-tap, and remains visible on full-screen flows (`/login`, `/onboarding/*`, `/calls/*`, `/emergency`).
2. **Duplicate Headers on Inner Screens**
   - **Files:** `apps/mobile/app/services.tsx`, `apps/mobile/app/notifications.tsx`, `apps/mobile/app/emergency.tsx`, `apps/mobile/app/terms.tsx`, `apps/mobile/app/clinics/suggest.tsx`
   - **Problem:** Screens render custom inline web-style top navbars inside `SafeAreaView` *below* the Expo Router `<Stack>` header, creating double headers and wasted vertical space.
3. **Web-Style Footer Links on Home Screen**
   - **File:** `apps/mobile/app/index.tsx`
   - **Problem:** Home screen includes web-style footer text links (`গোপনীয়তা নীতি · ব্যবহারের শর্তাবলী`) instead of native Settings / Profile navigation.
4. **Unconfigured Stack Transitions & Modal Presentations**
   - **File:** `apps/mobile/app/_layout.tsx`
   - **Problem:** `<Stack>` does not configure `animation` (`ios` / `slide_from_right`), `gestureEnabled: true`, or `presentation: 'modal'` for flow screens (`/emergency`, `/book`, `/rescue/report`).

---

## 2. Layout

1. **No `<SafeAreaProvider>` & Legacy `react-native` `SafeAreaView`**
   - **Files:** `apps/mobile/app/_layout.tsx` (missing `SafeAreaProvider`), plus `services.tsx`, `emergency.tsx`, `terms.tsx`, `notifications.tsx`, `clinics/suggest.tsx`, `reminders.tsx`, `admin/rescue-queue.tsx`, `admin/moderation.tsx`, `admin/audit.tsx`, `admin/verifications.tsx`
   - **Problem:** `react-native-safe-area-context` (`4.10.5`) is installed but unused; screens import `SafeAreaView` from `react-native` (ignored on Android notches/bottom bars) and hardcode `paddingBottom: Platform.OS === 'ios' ? 22 : 8` in `_layout.tsx`.
2. **Inconsistent Spacing & Web-Style Block Layouts**
   - **Files:** `apps/mobile/app/index.tsx`, `apps/mobile/features/services/ServiceGrid.tsx`, `apps/mobile/features/pets/PetListScreen.tsx`, `apps/mobile/app/admin/*`
   - **Problem:** Padding varies randomly (`p-5`, `px-4`, `p-3`, `padding: 12`, `paddingHorizontal: 8`) instead of a consistent 8pt grid (`16px` horizontal screen gutters). Home (`index.tsx`) is an 874-line web-style vertical landing page rather than a focused native dashboard.

---

## 3. Touch UX

1. **Centered Web-Style `<Modal>` Dialogs Instead of Native Bottom Sheets**
   - **Files (28 usages):** `apps/mobile/app/map.tsx`, `clinics/[id].tsx`, `reminders.tsx`, `services/[slug].tsx`, `onboarding/roles.tsx`, `admin/*`, `features/booking/MyBookingsScreen.tsx`, `features/pets/OwnershipTransferModal.tsx`, `features/training/TrainingScreen.tsx`, `features/health/{AddMedicalRecordModal,RecordVaccineModal,UploadDocumentModal}.tsx`, `features/shop/{CartModal,CheckoutModal}.tsx`, `features/adoption/{AdoptionDetailModal,ReportListingModal,AdoptionReviewScreen}.tsx`, `features/rescue/{AssignRescuerModal,CloseCaseOutcomeModal,ReportSightingModal,RescuerAssignmentCard,DuplicateReportsCard,CaseUpdateTimeline}.tsx`, `features/sitting/SittingScreen.tsx`
   - **Problem:** Modals pop up centered with `animationType="fade"` or abrupt full-screen overlays without a drag handle, backdrop dismiss, safe-area bottom padding, or keyboard avoidance.
2. **Zero Pull-to-Refresh (`RefreshControl`)**
   - **Files:** All `ScrollView` / `FlatList` screens across `apps/mobile/app/` and `apps/mobile/features/`
   - **Problem:** Users cannot pull down to refresh clinics, pets, bookings, shop products, rescue cases, or notifications.
3. **Sub-44px Tap Targets & No Press/Ripple Feedback**
   - **Files:** `apps/mobile/app/services.tsx` (language pill `px-3 py-1.5`), `apps/mobile/app/_layout.tsx`, `apps/mobile/features/*`
   - **Problem:** Small chips, close buttons, and icon actions fall under 44–48px touch height, and `TouchableOpacity` is used everywhere without Android ripple or tactile `Pressable` scale feedback.

---

## 4. Visual Design

1. **Raw OS Emojis Used as App Iconography**
   - **Files:** `apps/mobile/app/_layout.tsx`, `apps/mobile/app/index.tsx`, `apps/mobile/app/services.tsx`, `apps/mobile/app/emergency.tsx`, `apps/mobile/app/notifications.tsx`, `apps/mobile/features/*`
   - **Problem:** Zero vector icons (`@expo/vector-icons` is available in Expo SDK 51, yet unused). Emojis (`🏠`, `🐾`, `🏥`, `✨`, `🚨`, `💉`) render differently on iOS vs Android and look unprofessional.
2. **Mixed Styling Systems & Hardcoded Colors**
   - **Files:** `apps/mobile/app/_layout.tsx`, `apps/mobile/app/index.tsx`, `apps/mobile/app/admin/*`, `apps/mobile/app/services.tsx`
   - **Problem:** Mixes NativeWind `className` (`bg-gray-50`, `bg-red-50`) with raw `StyleSheet.create` (`#F8FBF9`, `#2F7B53`, `#E3EAE5`), making theming and consistency brittle.
3. **No Dark Mode Support**
   - **Files:** `apps/mobile/app.json` (`"userInterfaceStyle": "light"`), `apps/mobile/tailwind.config.ts`, `apps/mobile/app/_layout.tsx`
   - **Problem:** No dark theme tokens (`#10140F` bg, `#1A1F18` card, `#6FAF7A` accent, `#D13B32` emergency) or theme toggle/system adaptation.

---

## 5. Performance / Polish

1. **Missing Shared Skeleton Loaders, Empty States, and Error States**
   - **Files:** `apps/mobile/features/*`, `apps/mobile/app/*`
   - **Problem:** Screens render ad-hoc `ActivityIndicator` or plain `"Loading..."` strings instead of reusable skeleton cards and consistent empty/error states with retry actions.
2. **Splash & Adaptive Icon Configuration**
   - **Files:** `apps/mobile/app.json`, `apps/mobile/assets/`
   - **Problem:** `app.json` only references `./assets/icon.png` without a dedicated `splash.png` / `adaptiveIcon` foreground image or `userInterfaceStyle: "automatic"`.
