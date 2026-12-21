import type { TypedSupabaseClient } from '../client';
import type { AppLocale } from '@pranora/types';

export type EmailTemplateKey =
  | 'welcome'
  | 'role_verified'
  | 'booking_confirmed'
  | 'order_confirmed';

export interface SendTemplateEmailPayload {
  email: string;
  templateKey: EmailTemplateKey;
  locale?: AppLocale;
  templateData?: Record<string, string | number | boolean | null | undefined>;
}

/**
 * Formats localized booking confirmation email subject and text preview.
 */
export function buildBookingConfirmationEmailText(params: {
  bookingCode: string;
  startsAt: string;
  locale?: AppLocale;
}): { subject: string; text: string } {
  const locale = params.locale ?? 'bn';
  if (locale === 'en') {
    return {
      subject: `Pranora — Booking Confirmed (#${params.bookingCode})`,
      text: `Your Pranora booking #${params.bookingCode} is confirmed for ${params.startsAt}.`,
    };
  }
  return {
    subject: `প্রাণোরা — বুকিং নিশ্চিত (#${params.bookingCode})`,
    text: `আপনার বুকিং #${params.bookingCode} নিশ্চিত হয়েছে (${params.startsAt})।`,
  };
}

/**
 * Formats localized shop order receipt email subject and text preview.
 */
export function buildOrderReceiptEmailText(params: {
  orderCode: string;
  total: number;
  locale?: AppLocale;
}): { subject: string; text: string } {
  const locale = params.locale ?? 'bn';
  if (locale === 'en') {
    return {
      subject: `Pranora Shop — Order Confirmed (#${params.orderCode})`,
      text: `Order #${params.orderCode} confirmed. Total: BDT ${params.total}.`,
    };
  }
  return {
    subject: `প্রাণোরা শপ — অর্ডার নিশ্চিত (#${params.orderCode})`,
    text: `অর্ডার #${params.orderCode} গৃহীত হয়েছে। মোট মূল্য: ৳${params.total}।`,
  };
}

/**
 * Invokes `send-email` Edge Function with a pre-defined transactional template.
 * Intended for server / service_role execution.
 */
export async function sendTransactionalTemplateEmail(
  client: TypedSupabaseClient,
  payload: SendTemplateEmailPayload
): Promise<{ success: boolean; delivery?: string }> {
  const { data, error } = await client.functions.invoke('send-email', {
    body: {
      action: 'send_template',
      email: payload.email.trim().toLowerCase(),
      templateKey: payload.templateKey,
      locale: payload.locale ?? 'bn',
      templateData: payload.templateData ?? {},
    },
  });

  if (error) {
    throw new Error(`sendTransactionalTemplateEmail failed: ${error.message}`);
  }

  return (data as { success: boolean; delivery?: string }) ?? { success: true };
}
