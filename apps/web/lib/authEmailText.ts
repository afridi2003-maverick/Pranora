import { escapeHtml } from './verificationEmail.ts';

type Lang = 'bn' | 'en';

const layout = (title: string, body: string, note: string) =>
  `
<div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
  <h2 style="margin-top: 0; color: #1f5c37;">${title}</h2>
  ${body}
  <p style="font-size: 14px; color: #526056;">${note}</p>
</div>`.trim();

export function buildSignupCodeEmail(lang: Lang, code: string) {
  const bn = lang === 'bn';
  const intro = bn ? 'আপনার অ্যাকাউন্ট চালু করতে এই কোডটি লিখুন:' : 'Enter this code to open your account:';
  const note = bn
    ? 'কোডটি কাউকে দেবেন না। আপনি সাইন আপ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন।'
    : 'Do not share this code. If you did not sign up, ignore this email.';
  return {
    subject: bn ? `প্রাণোরা কোড: ${code}` : `Your Pranora code: ${code}`,
    html: layout(
      bn ? 'প্রাণোরা' : 'Pranora',
      `<p>${intro}</p>
  <p style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${escapeHtml(code)}</p>`,
      note
    ),
    text: `${intro} ${code}\n${note}`,
  };
}

/** A guest cannot see the order anywhere else, so this email is their record of it. */
export function buildOrderConfirmedEmail(order: { code: string; total: number; paid: number }) {
  const lines = [
    `অর্ডার নম্বর / Order number: ${order.code}`,
    `অগ্রিম পাওয়া গেছে / Advance received: ৳${order.paid}`,
    `ডেলিভারির সময় নগদ দেবেন / Cash on delivery: ৳${order.total - order.paid}`,
  ];
  const note = 'ইমেইলটি রেখে দিন। Keep this email.';
  return {
    subject: `প্রাণোরা: অর্ডার নিশ্চিত / Order confirmed (${order.code})`,
    html: layout('প্রাণোরা / Pranora', lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n  '), note),
    text: [...lines, note].join('\n'),
  };
}

/** In both languages, since we do not know which one the new admin reads. Never holds the password. */
export function buildAdminAddedEmail(role: 'admin' | 'superadmin', isNewAccount: boolean, url: string) {
  const isSuper = role === 'superadmin';
  const lines = [
    `আপনাকে প্রাণোরার ${isSuper ? 'সুপার অ্যাডমিন' : 'অ্যাডমিন'} করা হয়েছে। / You are now ${isSuper ? 'a super admin' : 'an admin'} of Pranora.`,
    isNewAccount
      ? 'এই ইমেইল দিয়ে লগইন করুন। পাসওয়ার্ড সুপার অ্যাডমিন আপনাকে জানাবেন। / Log in with this email. The super admin will give you the password.'
      : 'আপনার আগের পাসওয়ার্ড দিয়েই লগইন করুন। / Log in with the password you already have.',
  ];
  const note =
    'আপনি এটি আশা না করলে ইমেইলটি উপেক্ষা করুন। / If you did not expect this, ignore this email.';
  return {
    subject: 'প্রাণোরা: আপনি এখন অ্যাডমিন / You are now an admin',
    html: layout(
      'প্রাণোরা / Pranora',
      `${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n  ')}
  <p style="text-align: center; margin: 24px 0;"><a href="${escapeHtml(url)}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">লগইন করুন / Log in</a></p>`,
      note
    ),
    text: [...lines, url, note].join('\n'),
  };
}

/** Also names the login phone number, for people who forgot which one they used. */
export function buildResetEmail(lang: Lang, url: string, phone?: string | null) {
  const bn = lang === 'bn';
  const intro = bn ? 'নতুন পাসওয়ার্ড দিতে নিচের লিংকে যান:' : 'Use this link to choose a new password:';
  const login = phone ? `${bn ? 'আপনার লগইন মোবাইল নম্বর' : 'Your login phone number'}: ${phone}` : '';
  const note = bn
    ? 'লিংকটি একবারই ব্যবহার করা যায়। আপনি না চেয়ে থাকলে এই ইমেইলটি উপেক্ষা করুন, পাসওয়ার্ড বদলাবে না।'
    : 'The link works once. If you did not ask for it, ignore this email and your password stays the same.';
  return {
    subject: bn ? 'প্রাণোরা: পাসওয়ার্ড ও লগইন তথ্য' : 'Pranora: your password and login details',
    html: layout(
      bn ? 'প্রাণোরা' : 'Pranora',
      `${login && `<p><strong>${escapeHtml(login)}</strong></p>`}
  <p>${intro}</p>
  <p style="text-align: center; margin: 24px 0;"><a href="${escapeHtml(url)}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">${bn ? 'নতুন পাসওয়ার্ড দিন' : 'Choose a new password'}</a></p>`,
      note
    ),
    text: `${login && `${login}\n`}${intro}\n${url}\n${note}`,
  };
}
