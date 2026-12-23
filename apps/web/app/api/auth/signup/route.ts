import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient, resolvePublicSupabaseConfig } from '@pranora/api';
import { signUpSchema } from '@pranora/validation';
import { getClientIp, getSupabaseAdminClient } from '../../../../lib/adminAuth';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { createLocalUser, DuplicateUserError } from '../../../../lib/local-auth-store';

export const runtime = 'nodejs';

// Never says which of the two is taken, so this cannot be used to look people up.
function duplicateResponse(isBangla: boolean) {
  return NextResponse.json(
    {
      success: false,
      code: 'DUPLICATE_ACCOUNT',
      error: isBangla
        ? 'এই তথ্য দিয়ে অ্যাকাউন্ট খোলা যায়নি। আগে অ্যাকাউন্ট খুলে থাকলে লগইন করুন।'
        : 'We could not create an account with these details. If you already have one, sign in instead.',
    },
    { status: 409 }
  );
}

async function registrationsOpen(): Promise<boolean> {
  if (!getServiceRoleKey()) return true;
  const { data } = await getSupabaseAdminClient()
    .from('app_settings')
    .select('value')
    .eq('key', 'feature_flags')
    .maybeSingle();
  return (data?.value as { new_registrations?: boolean } | null)?.new_registrations !== false;
}

function getServiceRoleKey(): string | undefined {
  const raw = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!raw || raw.includes('dummy_service_role_key') || raw === 'placeholder') {
    return undefined;
  }
  return raw;
}

function extractFieldErrors(
  issues: Array<{ path: (string | number)[]; message: string }>,
  isBangla: boolean
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? 'form');
    if (errors[key]) continue;

    if (isBangla) {
      switch (key) {
        case 'fullName':
          errors[key] = 'আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।';
          break;
        case 'phone':
          errors[key] = issue.message.toLowerCase().includes('required')
            ? 'মোবাইল নম্বর দেওয়া আবশ্যিক।'
            : 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678 বা +8801712345678)।';
          break;
        case 'email':
          errors[key] = 'সঠিক ইমেইল ঠিকানা দিন।';
          break;
        case 'password':
          errors[key] = 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অন্তত একটি অক্ষর ও একটি সংখ্যা থাকতে হবে।';
          break;
        case 'confirmPassword':
          errors[key] = 'পাসওয়ার্ড দুটি মিলছে না।';
          break;
        default:
          errors[key] = issue.message;
      }
    } else {
      errors[key] = issue.message;
    }
  }
  return errors;
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Invalid JSON request body.',
        fieldErrors: { form: 'Invalid JSON request body.' },
      },
      { status: 400 }
    );
  }

  const localeHint =
    typeof body === 'object' && body !== null && (body as { locale?: unknown }).locale === 'en'
      ? 'en'
      : 'bn';
  const isBangla = localeHint === 'bn';

  const wait = await takeRequestSlot('signup-ip', getClientIp(request) ?? 'unknown', 20, 3600);
  if (wait > 0) {
    return NextResponse.json(
      {
        success: false,
        code: 'RATE_LIMITED',
        error: isBangla
          ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          : 'Too many attempts. Please wait and try again.',
      },
      { status: 429, headers: { 'Retry-After': String(wait) } }
    );
  }

  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = extractFieldErrors(parsed.error.issues, isBangla);
    const firstError = Object.values(fieldErrors)[0] || (isBangla ? 'তথ্যগুলো সঠিকভাবে পূরণ করুন।' : 'Please check the form fields.');
    return NextResponse.json(
      {
        success: false,
        code: 'VALIDATION_ERROR',
        error: firstError,
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const { fullName, phone, email, password, locale } = parsed.data;
  if (!(await registrationsOpen())) {
    return NextResponse.json(
      {
        success: false,
        code: 'SERVER_ERROR',
        error: isBangla ? 'এখন নতুন অ্যাকাউন্ট খোলা বন্ধ আছে।' : 'New accounts are closed right now.',
      },
      { status: 403 }
    );
  }

  const supabaseConfig = resolvePublicSupabaseConfig();

  // ── Mode 1: Real Supabase Backend (Auth bcrypt hashing + profiles + user_roles) ──
  if (supabaseConfig.isConfigured) {
    const serviceRoleKey = getServiceRoleKey();
    const supabase = createSupabaseClient(
      supabaseConfig.url,
      serviceRoleKey ?? supabaseConfig.key
    );

    try {
      // 1. Pre-check duplicate phone & email via RPC (or direct query with service role)
      let phoneExists = false;
      let emailExists = false;

      const { data: dupData, error: dupErr } = await (supabase as unknown as {
        rpc: (
          fn: string,
          args: Record<string, string>
        ) => Promise<{
          data: { phone_exists?: boolean; email_exists?: boolean } | null;
          error: { message: string } | null;
        }>;
      }).rpc('check_signup_duplicates', {
        p_phone: phone,
        p_email: email,
      });

      if (!dupErr && dupData) {
        phoneExists = Boolean(dupData.phone_exists);
        emailExists = Boolean(dupData.email_exists);
      } else if (serviceRoleKey) {
        const [phoneRes, emailRes] = await Promise.all([
          supabase.from('profiles').select('id').eq('phone', phone).maybeSingle(),
          supabase.from('profiles').select('id').ilike('email', email).maybeSingle(),
        ]);
        phoneExists = Boolean(phoneRes.data);
        emailExists = Boolean(emailRes.data);
      }

      if (phoneExists || emailExists) {
        return duplicateResponse(locale === 'bn');
      }

      // 2. Register user in Supabase Auth (passwords are securely hashed with bcrypt by Supabase)
      let createdUserId: string | null = null;
      let requiresEmailVerification = false;

      if (serviceRoleKey) {
        const { data: adminData, error: adminErr } = await supabase.auth.admin.createUser({
          email,
          phone,
          password,
          email_confirm: false,
          user_metadata: {
            full_name: fullName,
            phone,
            locale,
          },
        });

        if (adminErr || !adminData.user) {
          const msg = (adminErr?.message ?? '').toLowerCase();
          if (msg.includes('phone')) {
            return duplicateResponse(locale === 'bn');
          }
          if (msg.includes('email') || msg.includes('already registered') || msg.includes('already exists')) {
            return duplicateResponse(locale === 'bn');
          }
          return NextResponse.json(
            {
              success: false,
              code: 'SERVER_ERROR',
              error: locale === 'bn' ? 'অ্যাকাউন্ট তৈরি করা যায়নি।' : 'Could not create account.',
            },
            { status: 500 }
          );
        }

        createdUserId = adminData.user.id;
        requiresEmailVerification = !adminData.user.email_confirmed_at;
      } else {
        const { data: authData, error: authErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              phone,
              locale,
            },
          },
        });

        if (authErr || !authData.user) {
          const msg = (authErr?.message ?? '').toLowerCase();
          if (msg.includes('phone')) {
            return duplicateResponse(locale === 'bn');
          }
          if (msg.includes('email') || msg.includes('already registered') || msg.includes('already exists')) {
            return duplicateResponse(locale === 'bn');
          }
          return NextResponse.json(
            {
              success: false,
              code: 'SERVER_ERROR',
              error: locale === 'bn' ? 'অ্যাকাউন্ট তৈরি করা যায়নি।' : 'Could not create account.',
            },
            { status: 500 }
          );
        }

        createdUserId = authData.user.id;
        requiresEmailVerification = !authData.session;
      }

      // 3. Ensure profile & default owner role exist (also enforced by on_auth_user_created trigger)
      if (serviceRoleKey && createdUserId) {
        const { error: profileErr } = await supabase.from('profiles').upsert(
          {
            id: createdUserId,
            full_name: fullName,
            phone,
            email,
            locale,
          },
          { onConflict: 'id' }
        );

        if (profileErr) {
          // Roll back auth user to prevent orphaned account on unique constraint violation
          await supabase.auth.admin.deleteUser(createdUserId).catch(() => null);
          const pgCode = (profileErr as { code?: string }).code;
          if (pgCode === '23505') {
            return duplicateResponse(locale === 'bn');
          }
          return NextResponse.json(
            {
              success: false,
              code: 'SERVER_ERROR',
              error: locale === 'bn' ? 'প্রোফাইল সংরক্ষণ করা যায়নি।' : 'Failed to save user profile.',
            },
            { status: 500 }
          );
        }

        await supabase
          .from('user_roles')
          .upsert(
            { user_id: createdUserId, role: 'owner', status: 'verified' },
            { onConflict: 'user_id,role' }
          );
      }

      return NextResponse.json(
        {
          success: true,
          mode: 'supabase',
          requiresEmailVerification,
          message:
            locale === 'bn'
              ? requiresEmailVerification
                ? 'অ্যাকাউন্ট তৈরি হয়েছে! লগইন করার আগে ইমেইল যাচাই করুন।'
                : 'অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!'
              : requiresEmailVerification
              ? 'Account created! Please verify your email before signing in.'
              : 'Account created successfully!',
          user: {
            id: createdUserId,
            fullName,
            phone,
            email,
            locale,
            role: 'owner',
            createdAt: new Date().toISOString(),
          },
        },
        { status: 201 }
      );
    } catch (err) {
      console.error('[signup]', err instanceof Error ? err.message : err);
      return NextResponse.json(
        {
          success: false,
          code: 'SERVER_ERROR',
          error:
            locale === 'bn'
              ? 'সার্ভারে সমস্যা হয়েছে।'
              : 'Unexpected server error.',
        },
        { status: 500 }
      );
    }
  }

  // ── Mode 2: Local Offline Dev Store (Node.js scrypt + random salt + duplicate prevention) ──
  try {
    const user = createLocalUser({
      fullName,
      phone,
      email,
      password,
      locale,
    });

    return NextResponse.json(
      {
        success: true,
        mode: 'local',
        requiresEmailVerification: false,
        message:
          locale === 'bn'
            ? 'অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!'
            : 'Account created successfully!',
        user,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DuplicateUserError) {
      return duplicateResponse(locale === 'bn');
    }
    return NextResponse.json(
      {
        success: false,
        code: 'SERVER_ERROR',
        error:
          locale === 'bn'
            ? 'অ্যাকাউন্ট সংরক্ষণ করা যায়নি।'
            : 'Failed to persist account locally.',
      },
      { status: 500 }
    );
  }
}
