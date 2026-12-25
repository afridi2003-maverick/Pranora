export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildVerificationEmail(params: {
  locale: 'bn' | 'en';
  email: string;
  code: string;
  verifyUrl: string;
}) {
  const isBangla = params.locale === 'bn';
  const subject = isBangla
    ? `প্রাণোরা — আপনার ইমেইল যাচাই করুন (${params.code})`
    : `Pranora — Verify your email (${params.code})`;

  const safeEmail = escapeHtml(params.email);
  const safeCode = escapeHtml(params.code);
  const safeUrl = escapeHtml(params.verifyUrl);

  const html = isBangla
    ? `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
        <h2 style="margin-top: 0; color: #1f5c37;">প্রাণোরা (Pranora)</h2>
        <p><strong>${safeEmail}</strong> যাচাই করতে নিচের ৬ সংখ্যার কোডটি লিখুন অথবা বাটনে ক্লিক করুন:</p>
        <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
        </div>
        <p style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">ইমেইল যাচাই করুন</a>
        </p>
        <p style="font-size: 12px; color: #526056;">কোড ও লিংকটি ১০ মিনিটের মধ্যে মেয়াদোত্তীর্ণ হবে।</p>
      </div>
    `.trim()
    : `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
        <h2 style="margin-top: 0; color: #1f5c37;">Pranora</h2>
        <p>To verify <strong>${safeEmail}</strong>, enter the 6-digit code below or click the confirmation button:</p>
        <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
        </div>
        <p style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">Verify Email Address</a>
        </p>
        <p style="font-size: 12px; color: #526056;">This code and link expire in 10 minutes.</p>
      </div>
    `.trim();

  const text = isBangla
    ? `প্রাণোরা ইমেইল যাচাইকরণ কোড: ${params.code}\nলিংক: ${params.verifyUrl}\nমেয়াদ: ১০ মিনিট`
    : `Pranora email verification code: ${params.code}\nVerification link: ${params.verifyUrl}\nExpires in 10 minutes.`;

  return { subject, html, text };
}
