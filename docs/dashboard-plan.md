# Dashboard plan: Consumer, Admin, Super admin

## Rules for all three

1. **The menu never disappears.** Every page in a dashboard's menu opens beside that menu, so nobody has to press Back.
2. **One frame.** Same width as the site header, menu on the left, page on the right. On phones and tablets the menu is one button that names the current page and opens the full list.
3. **One page layout.** Title and one line of help, then filters, then the list. Same sizes, same buttons, no emoji as icons.
4. **Most urgent first.** What needs action is at the top, totals come after it. The doctor, shop and rescuer overviews start with one short row of numbers, then the most urgent list.
5. **A way home from anywhere.** The header and the phone's bottom bar have a Dashboard button for signed-in people. The header has no site links for signed-in people, except on the home page: the menu has them.

## Consumer (pet owner)

| Menu group | Pages |
|---|---|
| Overview | What needs attention, my pets, quick actions, bookings, then the short lists |
| Find services | Clinics, Services, Shop, Adoption, Shelters, Rescue. These open as public pages, without the menu |
| My animals | My pets, Health records, Vaccines, Reminders |
| Bookings and orders | My bookings, Online consultation, Shop orders |
| Adoption and rescue | Adoption applications, My rescue reports |
| Messages | Notifications |

## Admin

| Menu group | Pages |
|---|---|
| Overview | Work waiting, then platform totals |
| Needs action | Rescue queue, Verifications, Moderation, Refunds, Payouts |
| Manage | Users, Content, Announcements |
| History | Audit log |

## Super admin

One menu holds everything, so there is no jumping between two dashboards.

| Menu group | Pages |
|---|---|
| Overview | Money, activity and people; Work waiting (the admin overview) |
| Needs action, Manage | The same pages as Admin |
| Platform | Admins, Platform settings, App release, Audit log |

## Demo

The login page offers a demo of each dashboard. Demo pages show sample data and say so. Demo actions
change only what is on the screen: a demo has no access token, so the server and the database refuse it.
Turn it off with `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` in `apps/web/vercel.json`.
