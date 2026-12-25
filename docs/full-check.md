# Full check: known problems

Checked on 25 December 2026, on branch `tain`. This covers the list of known problems only, not the whole software.

How it was checked: by reading the code, by opening every page in demo mode in Chrome (Bangla, 360 px wide), and by running the migrations in an in-memory copy of the database with dummy users. The real database was never used.

Severity: critical, high, medium, low. Status: **fixed**, **blocked** (what is needed is written below the table) or **not tested**. "Fixed earlier" means the problem was real once, but the code on `main` already solves it.

## Results

| # | Page or file | Steps | Expected | Actual | Severity | Status |
|---|---|---|---|---|---|---|
| 1 | `/onboarding/roles` | Sign in, press Apply on Rescuer or Veterinarian, send the form, reload | The application is saved and an admin sees it | A timer says "submitted". Nothing is saved, and the page never reads the person's real roles | critical | fixed |
| 2 | Signup, menu, `/onboarding/roles` | Create an account | The person learns that rescuers, vets, shelters and shops can apply | Nothing mentions it. The page is only linked from a "no access" message | medium | fixed |
| 3 | `/onboarding/roles` | Type a BVC or ID number in the form | The number reaches the admin | The number is thrown away. No table column a member may write holds it | medium | fixed. Needs the new migration, see below |
| 4 | `/provider/onboarding`, `/shelter/onboarding`, `/admin/verifications` | Register a clinic, then open its document as an admin | Upload a private file that an admin can open | Only a typed link is accepted. No private file storage exists, so "View document" stays disabled | high | fixed. Needs the new migration, see below. A real upload was **not tested** |
| 5 | `/provider/prescription` | Issue a prescription, then change it | It is locked after it is issued | The page locks it. | high | fixed earlier |
| 6 | Tables `medical_records`, `prescriptions` | As the vet who wrote it, update or delete an issued prescription through the API | Refused | The database allows it, so the lock is only on the page | high | fixed. Needs the new migration, see below |
| 7 | `/provider/prescription` | Add a medicine without a dosage and issue | A message on that row | The row is marked and nothing is sent | high | fixed earlier |
| 8 | `/admin/payouts`, `/admin/refunds`, `/provider/bookings`, `/dashboard/doctor`, `/bookings` | Type a reference or reason, close, open the next item | An empty form | The form starts empty for each item | high | fixed earlier |
| 9 | `/provider/bookings` | Press "Collect cash" | A question with the booking and amount first | It asks first | high | fixed earlier |
| 10 | `/services/boarding`, `/services/grooming`, `/services/home-visit`, sitting and training booking | Open between midnight and 6 am in Dhaka | Tomorrow's date in Dhaka | Dates are worked out in UTC, so they are one day behind | medium | fixed |
| 11 | Pet birthday check in `packages/validation/src/pets.ts` | Add a pet born today between midnight and 6 am | Accepted | Refused as a future date | low | fixed |
| 12 | Mobile app: booking, services and health forms | Same as 10 | Dhaka date | UTC date | medium | fixed in code, **not tested** on a phone: no emulator here. Typecheck passes |
| 13 | `/provider/schedule` | Save a day that ends before it starts, or with a capacity of 0 | A message naming the day | It is refused with a message | medium | fixed earlier |
| 14 | `/admin/app-release` | Load the page while the request fails | An error with "Try again" | It is shown, and the form stays hidden | medium | fixed earlier |
| 15 | Dialogs that report errors with a toast | Make a save fail while a dialog is open | The error is readable | To be checked in the browser | medium | fixed. Checked with a failing request: the message shows above the dialog, which stays open |
| 16 | `/admin/users` | Type quickly while an old search is still loading | Only the newest result | Old answers are ignored | medium | fixed earlier |
| 17 | `/admin/users`, `/admin/content`, `/superadmin/audit` | Remove the last item on the last page | The page before it opens | An empty list with "page 3 of 1" | medium | fixed for users and content. Tried on the users list. The content list uses the same code and was **not tested**. Audit entries are never removed |
| 18 | `/admin/moderation` | Have more than 20 reports | All can be reached | Pages of 20, counted by the database | medium | fixed earlier |
| 19 | `/provider/bookings` | Have more than 1000 bookings | All can be reached | Pages of 20 | medium | fixed earlier |
| 20 | `/bookings` | Have more than 1000 bookings of your own | All are listed | The database stops at 1000 | low | fixed |
| 21 | Doctor pages | Own two clinics | Choose which one to work with | Always the oldest clinic | medium | fixed |
| 22 | `/admin/verifications`, role | Reject a role with a reason | The person can read the reason | It is sent in the notification | medium | fixed. The notice was refused by the database, so it was never sent. Decisions now go through the server |
| 23 | `/admin/verifications`, document | Reject a document with a reason | The person can read the reason | It is saved, but nobody is told and no page shows it | medium | fixed. The owner gets a notification with the reason |
| 24 | `/onboarding/roles` | Apply again after a rejection | Possible | The database allows one row for each role and only admins may change it | medium | fixed. Needs the new migration, see below |
| 25 | `/dashboard/vendor/products` | Type in the product form, then press Escape or click outside | A question before it closes | It asks first and keeps the text | medium | fixed earlier |
| 26 | `Modal` and `Toast` in `packages/ui` | Tab to the close button in Bangla | Bangla name, 48 px | English name, 32 px | medium | fixed |
| 27 | Dialogs built by hand on 9 pages | Open one, press Tab and Escape | Focus stays inside, Escape closes | Focus stays on the page behind | medium | fixed. Checked at 360 px: focus goes in, Esc closes, focus returns. The rescue photo pop-up uses the same dialog but was **not tested**, the demo has no photo |
| 28 | 11 older pages | Use a screen reader on the fields | Every field has a name, ids are unique | Repeated ids and fields without a name | medium | fixed. Scan finds no repeated id and no field without a name |
| 29 | Older pages | Measure buttons and fields | At least 48 px | 16 to 46 px | medium | already handled on touch screens: `globals.css` makes buttons and fields 48 px there, which the first scan (mouse) missed. Rescanned with touch, 0 left. With a mouse some stay smaller |
| 30 | Consumer dashboard | Open in Bangla | Bangla digits | Bangla digits | low | fixed earlier |
| 31 | Adoption, clinics, map, services, training, sitting, invoice and other older pages | Open in Bangla | Bangla digits | "1 বছর 2 মাস", "মোট 6 টি" and similar | low | fixed. Only codes, phone numbers, emails and text typed by people keep English digits |
| 32 | About 60 older files | Look at the icons | Icons from `@pranora/ui` | Emoji | low | fixed on the web. All pages scanned at 360 px in Bangla: no emoji left. The mobile app still has some |
| 33 | Adoption, pet taxi, training, livestock and other older pages | Open in Bangla | Bangla text | "male", "rabbit", "driver_assigned" and similar | low | fixed. Names, notes and medicine names stay as people typed them |
| 34 | Whole web app | Search for `window.confirm` | None | None | low | fixed earlier |

## Fixed by a new migration

Rows 3, 4, 6 and 24 need `supabase/migrations/20261225100000_role_numbers_documents_prescription_lock.sql`.

**Apply it to a database before the new web version runs against it.** Until then the admin list of
role requests fails (it reads the new column), and uploads and "Apply again" are refused.

It has not run on a real or full Supabase database. It ran on an in-memory Postgres with all other
migrations and seeds, where all 32 checks in
`supabase/tests/role_numbers_documents_prescription_lock.sql` passed with small stand-ins for the
pgTAP functions. CI runs the real ones.

The screens were tried in Chrome against a local stand-in for Supabase, so a real upload to Supabase
storage was **not tested**.
