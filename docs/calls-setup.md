# Calls: going live

What has to be done by hand before owners and vets can call each other. Keep this order: the
website and the app expect the database to be up to date.

## 1. Database

Apply the new migrations to staging first, then to the live project:

| File | What it adds |
|---|---|
| `20261227110000_consult_vet_accepts.sql` | The vet accepts a consultation; the vet is told of a new request |
| `20261227120000_call_waiting_presence.sql` | Who is in the room now; the other person is told again |
| `20261227130000_push_opens_call.sql` | A push knows which call it is about |

Earlier migrations that are not on the live project yet go first (`supabase migration list`
shows them). On a local or staging project, run `supabase test db`.

## 2. Push

Deploy the function again: `supabase functions deploy send-push`. The old one keeps working with
the new database, but opens the bookings page instead of the call.

## 3. Website

Merge the pull request with a merge commit. Vercel then deploys the website.

## 4. Relay (TURN)

Without a relay, two people on mobile data often cannot connect. One is needed before launch.

1. Open a free account at <https://www.expressturn.com>. Check the traffic limit and whether a card
   is asked for before you accept; do not take a paid plan.
2. Copy the server address, username and password from its dashboard.
3. In Vercel, open the project, then Settings, Environment Variables. Add for Production and Preview:
   - `TURN_URLS`: the address with `turn:` in front. Several are separated by commas, for example
     `turn:HOST:3478,turn:HOST:3478?transport=tcp`
   - `TURN_USERNAME` and `TURN_CREDENTIAL`
4. Redeploy. The variables are read only on a new deployment.

Never put these values in the app, in a `NEXT_PUBLIC_` or `EXPO_PUBLIC_` variable, in Git or in a
chat. `/api/calls/ice` gives them only to people who are signed in.

**Check that it is used:** make a call between a computer on Wi-Fi and one on a phone's hotspot. In
Chrome, open `chrome://webrtc-internals` during the call. The selected candidate pair shows
`relay` when the call goes through the relay. Two people who can reach each other directly show
`host` or `srflx`, which is also right.

## 5. App

The call library is native code, so an update over the air is not enough. Make a new build:
`eas build --platform android --profile preview`. `EXPO_PUBLIC_API_URL` must be the website's
address in that build, because the app gets the relay from there.

## Before online payment is switched on

A payment that was started and never finished stays `pending`. The vet then cannot accept that
consultation. Such payments have to expire first.
