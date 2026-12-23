/**
 * Safe Admin Seed Script (NO hardcoded passwords).
 *
 * Usage:
 *   NEXT_PUBLIC_SUPABASE_URL=... \
 *   SUPABASE_SERVICE_ROLE_KEY=... \
 *   SEED_ADMIN_EMAIL=admin@yourdomain.com \
 *   SEED_ADMIN_PASSWORD='StrongUniquePassword!' \
 *   SEED_ADMIN_NAME="Pranora Admin" \
 *   node supabase/seed/seed-admin.mjs
 */

import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const adminName = process.env.SEED_ADMIN_NAME?.trim() || 'Pranora Admin';

if (!url || !serviceKey || !adminEmail || !adminPassword) {
  console.error(
    'Missing required env vars: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD'
  );
  process.exit(1);
}

if (adminPassword.length < 10) {
  console.error('SEED_ADMIN_PASSWORD must be at least 10 characters long.');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  // Check if user already exists
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listErr) throw listErr;

  let user = listData.users.find((u) => u.email?.toLowerCase() === adminEmail);

  if (!user) {
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      user_metadata: { full_name: adminName },
    });
    if (createErr) throw createErr;
    user = created.user;
    console.log(`Created auth user: ${user.email} (${user.id})`);
  } else {
    console.log(`Found existing auth user: ${user.email} (${user.id})`);
  }

  // Upsert profile
  const { error: profileErr } = await supabase.from('profiles').upsert(
    {
      id: user.id,
      email: adminEmail,
      full_name: adminName,
      account_status: 'active',
    },
    { onConflict: 'id' }
  );
  if (profileErr) throw profileErr;

  // Grant verified admin role server-side
  const { error: roleErr } = await supabase.from('user_roles').upsert(
    {
      user_id: user.id,
      role: 'admin',
      status: 'verified',
      verified_by: user.id,
      verified_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,role' }
  );
  if (roleErr) throw roleErr;

  console.log(`Verified admin role granted to ${adminEmail}`);
}

main().catch((err) => {
  console.error('Seed admin failed:', err);
  process.exit(1);
});
