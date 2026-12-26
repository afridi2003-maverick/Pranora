-- ============================================================
-- Push notifications in the phone app
--
-- A phone is kept in push_devices next to the browsers, with its Expo push token as the
-- address. Expo encrypts the message itself, so a phone has no keys. save_push_device,
-- queue_push and claim_push_jobs work for both without a change.
--
-- Deploy the send-push function before the app can save a phone: the older one cannot
-- send to a device without keys.
-- ============================================================

alter table public.push_devices
  alter column p256dh drop not null,
  alter column auth_key drop not null,
  drop constraint push_devices_endpoint_check,
  -- The server calls a browser's address, so only the browsers' own push services are allowed
  add constraint push_devices_endpoint_check check (
    char_length(endpoint) <= 1000
    and (
      (
        endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com))/'
        and p256dh is not null
        and auth_key is not null
      )
      or (
        endpoint ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$'
        and p256dh is null
        and auth_key is null
      )
    )
  );
