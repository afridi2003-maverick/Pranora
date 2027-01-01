import type { SupabaseClient } from '@supabase/supabase-js';
import { buildBookingAcceptedEmail, buildConsultAcceptedEmail } from './authEmailText.ts';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from './smtp.ts';

/** `off`: this server has no email settings. `no_address`: the owner's account has no email. */
export type BookingEmailResult = 'sent' | 'off' | 'no_address' | 'failed';

interface Names {
  name_bn: string | null;
  name_en: string | null;
}

interface BookingRow {
  code: string;
  owner_id: string;
  type: string;
  starts_at: string | null;
  serial_no: number | null;
  pet: { name: string } | null;
  vet: Names | null;
  location:
    (Names & { address_bn: string | null; address_en: string | null; phone: string | null }) | null;
}

const both = (bn?: string | null, en?: string | null) =>
  [...new Set([bn, en].filter(Boolean))].join(' / ');

interface ConsultRow {
  owner_user_id: string;
  scheduled_at: string;
  fee_bdt: number;
  pet: { name: string } | null;
  vet: Names | null;
}

type Mail = Parameters<typeof sendMailViaSmtp>[1];

/**
 * Emails the pet owner. Never throws, because the appointment stands either way. Needs the service
 * key: it reads the owner's account address.
 */
async function emailOwner(
  admin: SupabaseClient,
  write: () => Promise<{ ownerId: string; mail: Omit<Mail, 'to'> }>,
  { smtp = readSmtpConfigFromEnv(), send = sendMailViaSmtp }: Sending
): Promise<BookingEmailResult> {
  if (!smtp) return 'off';
  try {
    const { ownerId, mail } = await write();
    const account = await admin.auth.admin.getUserById(ownerId);
    if (account.error) throw account.error;
    const to = account.data.user.email;
    if (!to) return 'no_address';
    await send(smtp, { to, ...mail });
    return 'sent';
  } catch (err) {
    console.error('[bookings] email', err instanceof Error ? err.message : err);
    return 'failed';
  }
}

interface Sending {
  smtp?: ReturnType<typeof readSmtpConfigFromEnv>;
  send?: typeof sendMailViaSmtp;
}

/** The visit in person is accepted: when it is, and at which clinic. */
export const sendBookingAcceptedEmail = (
  admin: SupabaseClient,
  bookingId: string,
  sending: Sending = {}
) =>
  emailOwner(
    admin,
    async () => {
      const { data: booking, error } = await admin
        .from('bookings')
        .select(
          `code, owner_id, type, starts_at, serial_no, pet:pets(name),
           vet:vets(name_bn:full_name_bn, name_en:full_name_en),
           location:provider_locations(name_bn, name_en, address_bn, address_en, phone)`
        )
        .eq('id', bookingId)
        .single<BookingRow>();
      if (error) throw error;
      const { location, vet } = booking;
      return {
        ownerId: booking.owner_id,
        mail: buildBookingAcceptedEmail({
          code: booking.code,
          isHomeVisit: booking.type === 'home_visit',
          startsAt: booking.starts_at,
          serialNo: booking.serial_no,
          pet: booking.pet?.name ?? '',
          doctor: both(vet?.name_bn, vet?.name_en),
          clinic: both(location?.name_bn, location?.name_en),
          address: both(location?.address_bn, location?.address_en),
          phone: location?.phone ?? '',
        }),
      };
    },
    sending
  );

/** The online consultation is accepted: when it is, and where to join. */
export const sendConsultAcceptedEmail = (
  admin: SupabaseClient,
  consultationId: string,
  url: string,
  sending: Sending = {}
) =>
  emailOwner(
    admin,
    async () => {
      const { data: consult, error } = await admin
        .from('online_consultations')
        .select(
          `owner_user_id, scheduled_at, fee_bdt, pet:pets(name),
           vet:vets(name_bn:full_name_bn, name_en:full_name_en)`
        )
        .eq('id', consultationId)
        .single<ConsultRow>();
      if (error) throw error;
      return {
        ownerId: consult.owner_user_id,
        mail: buildConsultAcceptedEmail({
          scheduledAt: consult.scheduled_at,
          pet: consult.pet?.name ?? '',
          doctor: both(consult.vet?.name_bn, consult.vet?.name_en),
          fee: Number(consult.fee_bdt),
          url,
        }),
      };
    },
    sending
  );
