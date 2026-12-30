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

const taka = (amount: number) => `৳${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export interface OrderReceipt {
  code: string;
  shop: string;
  items: Array<{ name: string; quantity: number; unitPrice: number }>;
  deliveryFee: number;
  total: number;
  paid: number;
}

/** Sent once the shop approves the order. */
export function buildOrderReceiptEmail(order: OrderReceipt) {
  const items = order.items.map(
    (item) => [`${item.name} × ${item.quantity}`, taka(item.unitPrice * item.quantity)] as const
  );
  const sums = [
    ['ডেলিভারি / Delivery', taka(order.deliveryFee)],
    ['মোট / Total', taka(order.total)],
    ['পাওয়া গেছে / Received', taka(order.paid)],
    ['ডেলিভারির সময় নগদ দেবেন / Cash on delivery', taka(order.total - order.paid)],
  ] as const;
  const intro = [
    'দোকান আপনার অর্ডার অনুমোদন করেছে। The shop approved your order.',
    `অর্ডার নম্বর / Order number: ${order.code}`,
    `দোকান / Shop: ${order.shop}`,
  ];
  const note = 'এটি আপনার রসিদ, রেখে দিন। This is your receipt, please keep it.';
  const row = ([label, amount]: readonly [string, string]) =>
    `<tr><td style="padding: 8px 0; border-bottom: 1px solid #d9e5dc;">${escapeHtml(label)}</td><td style="padding: 8px 0 8px 12px; border-bottom: 1px solid #d9e5dc; text-align: right; white-space: nowrap;">${amount}</td></tr>`;
  return {
    subject: `প্রাণোরা রসিদ / Pranora receipt (${order.code})`,
    html: layout(
      'প্রাণোরা রসিদ / Pranora receipt',
      `${intro.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n  ')}
  <table style="width: 100%; border-collapse: collapse;">${[...items, ...sums].map(row).join('')}</table>`,
      note
    ),
    text: [...intro, '', ...[...items, ...sums].map(([label, amount]) => `${label}: ${amount}`), '', note].join('\n'),
  };
}

/** Sent when the shop refuses an order, with its reason. */
export function buildOrderRefusedEmail(order: { code: string; paid: number; reason: string }) {
  const lines = [
    `আপনার অর্ডার ${order.code} নেওয়া যায়নি। Your order ${order.code} could not be accepted.`,
    `কারণ / Reason: ${order.reason}`,
    ...(order.paid > 0
      ? [`${taka(order.paid)} ফেরতের অনুরোধ জমা হয়েছে। A refund of ${taka(order.paid)} has been requested.`]
      : []),
  ];
  return {
    subject: `প্রাণোরা: অর্ডার বাতিল / Order cancelled (${order.code})`,
    html: layout('প্রাণোরা / Pranora', lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n  '), ''),
    text: lines.join('\n'),
  };
}

const PAYOUT_METHODS: Record<string, string> = {
  bkash: 'বিকাশ / bKash',
  nagad: 'নগদ / Nagad',
  rocket: 'রকেট / Rocket',
  bank_transfer: 'ব্যাংক / Bank',
};

export interface PayoutSent {
  business: string;
  amount: number;
  method: string;
  accountNumber: string;
  reference: string;
}

/** Sent to the doctor or shop owner once an admin has sent their money. Shows only the end of the account. */
export function buildPayoutSentEmail(payout: PayoutSent) {
  const lines = [
    `আপনার ${taka(payout.amount)} পাঠানো হয়েছে। / Your ${taka(payout.amount)} has been sent.`,
    `প্রতিষ্ঠান / Business: ${payout.business}`,
    `মাধ্যম / Sent to: ${PAYOUT_METHODS[payout.method] ?? payout.method}${payout.accountNumber ? ` (…${payout.accountNumber.slice(-4)})` : ''}`,
    `লেনদেন নম্বর / Transaction: ${payout.reference}`,
  ];
  const note =
    'টাকা না পেলে লেনদেন নম্বরটি নিয়ে প্রাণোরার সাথে যোগাযোগ করুন। / If the money has not arrived, contact Pranora with the transaction number.';
  return {
    subject: `প্রাণোরা: ${taka(payout.amount)} পাঠানো হয়েছে / Payout sent`,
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
