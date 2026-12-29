# Mobile redesign: option list and plan

Compared on 2026-12-28: `main` at `e5964e9` plus the uncommitted work on `zihad`.
Read from the code. Nothing here was checked on a phone yet.

**Marks**

- **Easy**: in the app, one or two taps from Home, the bottom bar or its own list.
- **Hidden**: in the app, but only inside another screen, only in the ☰ menu, or with no link at all.
- **Missing**: on the website, not in the app.
- **Built**: was missing, now in the app with the same calls and rules as the website.
- **PR** is the step of the plan where it is handled. "Keep" means it stays and only gets the new look.

## 1. Option list

### Visitor, sign-in and account

| Option | In the app | PR |
|---|---|---|
| Sign up, log in with mobile number, role choice, email code, resend code | Easy | Keep |
| Forgot password or number (the email link opens the website) | Easy | Keep |
| Emergency first aid, offline AI, language, terms, privacy | Easy | Keep |
| **Log in with email** (customers) | Built | 2 |
| **Staff sign-in with email** (admin, super admin) | Built | 2 |
| Add a mobile number to an email account | Missing | 2 |
| Verify email screen | Hidden: no link | 2 |
| Choose language, choose location (first-run screens) | Hidden: no link | 2 |
| My account: name, phone, district, photo, SMS choice | Hidden: ☰ only | 2 |
| Light and dark theme, language, sign out | Hidden: ☰ only | 1 |
| Work roles: apply, apply again, see request | Hidden: ☰, or a card for owners only | 2 |
| Notifications: list, mark read, mark all read, phone alert settings | Hidden: small bell inside ☰ | 1 |
| Notifications: filter, delete | Built | 3 |
| Questions and answers (FAQ), contact email | Missing | 3 |

### Pet owner

| Option | In the app | PR |
|---|---|---|
| Home: pets, coming visits, reminders | Easy | 2 |
| Home: needs attention (today's visit, unpaid, overdue vaccine) | Built | 2 |
| Home: vaccines due, shop orders, adoption applications, my reports | Built | 2 |
| Emergency (SOS) | Easy | Keep |
| **Online consultation (video and audio)** | Hidden: Services only | 2 (link only) |
| Call history | Hidden: no link | 2 (link only) |
| Pets: add, edit, transfer, delete | Easy | 3 |
| Pet form: neutered, allergies, photo | Built | 3 |
| Vaccines: schedule, auto-generate, record dose | Hidden: Services or ☰ | 2 |
| **Medical history: records, documents, upload, delete** | Hidden: no link anywhere | 2 |
| Reminders: add, repeat, done, delete | Easy | 3 |
| Clinics: search, details, call, directions, share, report, write review | Easy | 3 |
| Clinics: open the list on the map | Missing | 3 |
| Map: layers, area, distance, open now, government, responders, suggest a clinic | Hidden: no "Map" entry, only "Vet Clinics" and "Shelters" | 2 |
| Map filters: animal type, highest fee, private | Missing | 3 |
| Book a visit: service, time or serial, pet, problem | Easy | 3 |
| Book a visit: add photos | Missing | 3 |
| My bookings: list, details, call, reschedule, cancel, reminders | Easy | 3 |
| **Pay online for a booking** | Missing | 3 |
| Invoice: view, share | Hidden: no link in the app or on the website | 3 |
| Home visit, grooming, boarding, livestock care | Hidden: Services only | 2 |
| Training: trainers, filters, book, cancel, my training | Hidden: Services only | 2 |
| Sitting and walking: search, filters, book, cancel, my bookings | Hidden: Services only | 2 |
| My jobs (sitters, walkers, trainers) | Hidden: inside Sitting and Training | 2 |
| Shop: search, category, cart, checkout, one shop's products | Easy | 3 |
| Shop: filter by pet type | Missing | 3 |
| Shop: pay online at checkout | Missing | 3 |
| My orders: list, cancel | Hidden: inside Shop | 2 |
| Adoption: browse, search, animal, district, age, save, apply, report | Easy | 3 |
| Adoption: filter by gender | Missing | 3 |
| Saved, smart match, my applications, my posts, review applications, post an animal | Hidden: inside Adoption | 2 |
| Handover and follow-up check-in | Hidden: inside an application | Keep |
| Save an adoption post as draft | Missing | 3 |
| Report an animal, photos, place on map | Easy | 3 |
| My reports, refresh status, sightings, send my number | Hidden: inside Report | 2 |
| Look up a report by its ID | Missing | 3 |
| Lost and found: filters, search, "I've seen it" | Hidden: Services only | 2 |
| Care tips: search, categories, article | Hidden: Services only | 2 |
| Share an article | Missing | 3 |
| AI assistant: questions, use my pet's details, talk to a person, clinic links | Easy | 3 |
| AI assistant: send a photo, start a new chat | Missing | 3 |
| Offline AI: download, pause, use, delete (app only) | Hidden: ☰ only | 2 |

### Vet and clinic

| Option | In the app | PR |
|---|---|---|
| Clinic day: serial queue, today's visits, clinic info | Easy | 4 |
| Bookings: accept, decline, start, no-show, complete, collect cash | Easy (link under the tabs) | 4 |
| Schedule, days off, prescription, clinic details, doctors, profile, payouts | Hidden: plain buttons at the bottom | 4 |
| Doctor's own visits across clinics, with waiting requests | Built | 4 |
| View a patient (pet, history) | Built | 4 |
| Online visits: list, accept, join | Missing | Tain. PR 4 leaves the place |
| Register a clinic | Hidden: only inside work roles | 4 |

### Shop

| Option | In the app | PR |
|---|---|---|
| New orders, low stock, month's earnings | Easy, but the numbers open nothing | 5 |
| **Orders: list, filter, details, next step, cash received, cancel, call buyer** | Built | 5 |
| **Products: list, search, add, edit, photos, on or off sale** | Built | 5 |
| Payouts, see my shop | Easy | 5 |

### Rescuer

| Option | In the app | PR |
|---|---|---|
| Offers: accept, decline with reason, call, open case | Easy | 6 |
| Free or busy, distance, animals, use my place | Easy | 6 |
| Case: post an update, directions, call, assign a rescuer, close, merge duplicates | Easy | 6 |
| Totals and finished cases as their own list | Built | 6 |
| Lost and found, report an animal | Hidden: not on the rescuer's Home | 6 |

### Shelter

| Option | In the app | PR |
|---|---|---|
| Queue, cases, listings, applications | Easy | 6 |
| Rescue queue with urgency filter, call reporter, accept, decline | Hidden: ☰ only | 6 |
| Rescue queue: filter by animal | Built | 6 |
| Dashboard: free places (capacity), open a case, post an animal | Built | 6 |
| Register a shelter | Hidden: only inside work roles | 6 |

### Admin

| Option | In the app | PR |
|---|---|---|
| Verifications, rescue queue, moderation, refunds, payouts, audit | Easy | 7 |
| Audit: filter by action | Built | 7 |
| **Numbers for the whole platform** | Built | 7 |
| **Users: search, filter, activate, suspend, block, delete** | Built | 7 |
| **Content: adoption, rescue, reviews, providers, suggestions** | Built | 7 |
| **Announcements** | Built | 7 |
| Articles: list, publish, unpublish, delete | Built | 7 |

### Super admin

A super admin has a Home of their own, with the admin's pages under it.

| Option | In the app | PR |
|---|---|---|
| Overview | Built | 7 |
| Give and remove admin roles | Built | 7 |
| Full audit with filters | Built | 7 |
| Maintenance mode, switch features on and off | Built | 7 |

### After PR 1: where the moved options are

PR 1 removes the ☰ menu. Everything that was in it is still there:

| Option | Now |
|---|---|
| Home, Pets, Services, emergency | Bottom bar, on every screen after sign-in |
| Notifications, with the unread count | Bell in the header of every screen, and Account |
| My account, language, light and dark theme, sign out | Account |
| Bookings, reminders, vaccines, offline AI, work roles, terms, privacy | Account |
| Clinics, map, shop, adoption, shelters, report an animal, AI assistant | Services |
| Work screens of each role | Account, in a group for each role |

New links in Account: health records, online consultation, call history, shop orders, adoption applications,
my adoption posts, saved animals, my rescue reports, lost and found, contact email. For work roles also
schedule, bookings, prescription, clinic details, doctors, doctor profile and adoption review.

Visitors have no bottom bar. On the sign-in, sign-up, terms and privacy screens they have emergency help,
language and theme in the header. The welcome screen keeps its emergency steps, language, terms and
privacy. During maintenance, or when a feature is switched off on the website, the app
shows a closed message and hides links to that feature in Account, Services and the owner's Home.

## 2. What I found that is wrong today

1. **The voice button in the AI chat makes up a question.** It does not listen. It picks a sample sentence
   and sends it as if the person said it. This breaks "nothing made up". Real voice needs a new package
   (see section 4). Until then PR 2 takes away the false behaviour and the button says voice is not ready.
2. **The app ignores maintenance mode and switched-off features.** The website reads `/api/settings`; the
   app never does. PR 1 reads it.
3. **Styles are mixed.** Three styling systems, fixed colours in 57 files and emoji in 69.
   The shared `AppScreen` is used in 4 files. The other shared set, `payments/kit`, is used in 31.
4. **There are two theme files** (`theme/tokens.ts`, `features/theme/theme.tsx`) with the same colours under
   different names. PR 1 makes them one.

## 3. Plan

### Design

- **Bottom bar:** Home, Pets, SOS, Services, Account. Line icons replace the emoji. Clinics moves to the
  first place on Home and in Services. The bar is the same for every role; Home changes with the role.
- **Account tab** replaces the ☰ menu: every page of the person in named groups, like the website's side
  menu, with language, theme and sign out. The bell moves to the header of every screen, with a count.
- **Role Home, one layout for all:** greeting and role switch, "needs attention", a grid of the most used
  options, then lists. The grid is 3 across, or 2 on small phones and with large text.
- **Services:** search on top, then picture tiles in groups. Every service is there.
- **Look:** Pranora green stays. Soft cards with 16 to 20 round corners, one coloured icon tile per group,
  one main button per screen, 48 high touch areas, loading shapes in place of spinners.
- **Bangla:** higher lines, and text wraps instead of being cut.
- **No new package.** Icons, gradients and safe areas are already installed.

### Most used options on each Home

| Role | On Home |
|---|---|
| Pet owner | Find a vet, **online consultation**, AI, vaccines, medical history, shop, report an animal, adoption, all services |
| Vet and clinic | Bookings, [place for Tain's online visits], schedule, prescription, clinic details, doctors, payouts, profile |
| Shop | Orders, add product, products, payouts, see my shop |
| Rescuer | Offers, active cases, availability, lost and found, report |
| Shelter | Rescue queue, cases, applications, post an animal |
| Admin | The five queues with counts, users, content, articles, announcements, audit |
| Super admin | All of admin, plus admins, settings, full audit |

### PRs

| PR | Content |
|---|---|
| 1 | Shared parts: one theme, icons, tiles, cards, header with bell, bottom bar, Account tab, settings check |
| 2 | Owner Home, Services, email sign-in, links to every hidden screen, AI voice fix |
| 3a, 3b, 3c | Owner screens: pets and health · clinics, map, booking, payment · shop, adoption, rescue, tips, AI |
| 4 | Vet and clinic |
| 5 | Shop orders and products |
| 6 | Rescuer and shelter |
| 7 | Admin and super admin |

The team rule is about 400 changed lines for each PR. PR 1 and the 3s will pass that and may be split again.

### Tain's branch

`origin/tain` is not merged and changes 37 app files. These are the ones I also need: `_layout.tsx`,
`BottomBar.tsx`, `screen-titles.ts`, `ProviderDashboardScreen.tsx`, `ProviderBookingsScreen.tsx`,
`BookingDetailsScreen.tsx`, `useSession.tsx`, `lib/icons.ts`. I will put new parts in new files and keep
the edits in these small. PR 4 is best done after Tain's merge. I will not touch `features/calls`,
`app/calls`, `app/online-consult.tsx` or `OnlineConsultScreen.tsx`.

## 4. Not going to build, and why

| Option | Reason |
|---|---|
| Joining a call, online visits for vets | Tain is building it |
| Pet taxi booking | Closed in the app on purpose: nobody receives the requests. The screen is kept |
| Real voice questions and read-aloud in the AI chat | Needs a new package. Ask first |
| Choosing the new password inside the app | The email link opens the website. Opening the app needs a website change |
| Returning to the app by itself after online payment | Needs a website change. The app will open the payment page and check the result when the person comes back |
| Writing long articles | Two long texts do not suit a phone. List, publish and delete will be there |
| App release settings (super admin) | They control the website's download banner |
| Print or PDF of prescription and invoice | Needs a new package. The invoice can be shared as text |
| Old grooming, boarding, home visit and livestock request forms | Sample only on the website too. Real users already go to real booking |

Admin, payment and settings options use the website's server routes with the person's own sign-in, as
verifications already do. No route changes. They need `EXPO_PUBLIC_API_URL` in the build.
