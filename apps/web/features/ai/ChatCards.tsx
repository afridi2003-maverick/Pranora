'use client';

import React from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { ArrowRight, Button, CalendarCheck, CheckCircle2, MapPin, Phone, Stethoscope } from '@pranora/ui';
import type { EmergencyClinicPreview, HandoffClinicPreview, HandoffData, ProposedBookingData } from '@pranora/api';

const ACTION =
  'inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus';
const QUIET = 'border border-stroke-medium bg-app-card text-content-primary hover:bg-app-elevated';

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

function ClinicCard({
  name,
  address,
  meta,
  phone,
  urgent = false,
  children,
}: {
  name: string;
  address: string;
  meta: string;
  phone?: string | null;
  urgent?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useLocale();
  return (
    <li className="rounded-2xl border border-stroke-subtle bg-app-card p-4">
      <p className="text-base font-semibold text-content-primary">{name}</p>
      {address && <p className="mt-0.5 text-sm text-content-secondary">{address}</p>}
      {meta && (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-content-secondary">
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
          {meta}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {phone && (
          <a
            href={telHref(phone)}
            className={`${ACTION} text-white ${
              urgent ? 'bg-emergency-600 hover:bg-emergency-700' : 'bg-green-600 hover:bg-green-700'
            }`}
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {t(urgent ? 'ai:emergencyCallNow' : 'ai:handoffCallVetBtn')}
          </a>
        )}
        {children}
      </div>
    </li>
  );
}

export function EmergencyClinics({ clinics }: { clinics: EmergencyClinicPreview[] }) {
  const { t, isBangla } = useLocale();
  return (
    <section className="mt-4">
      <h2 className="mb-2 text-sm font-semibold text-content-primary">{t('ai:emergencyNearbyTitle')}</h2>
      <ul className="space-y-2">
        {clinics.map((c) => (
          <ClinicCard
            key={c.locationId}
            name={(isBangla ? c.nameBn : c.nameEn) ?? ''}
            address={(isBangla ? c.addressBn : c.addressEn) ?? ''}
            meta={[c.distanceKm, c.is24h && t('ai:open247')].filter(Boolean).join(' · ')}
            phone={c.phone}
            urgent
          >
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`${ACTION} ${QUIET}`}
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {t('ai:emergencyDirections')}
            </a>
          </ClinicCard>
        ))}
      </ul>
    </section>
  );
}

export function HandoffCard({ handoff, isLive }: { handoff: HandoffData; isLive: boolean }) {
  const { t, locale, isBangla } = useLocale();
  const clinics: HandoffClinicPreview[] = handoff.clinics ?? [];
  const phone = handoff.support_phone ?? t('ai:handoffSupportPhone');

  return (
    <section className="mt-4 space-y-3">
      {clinics.length > 0 && (
        <>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-content-primary">
            <Stethoscope className="h-4 w-4 text-accent" aria-hidden="true" />
            {t('ai:handoffClinicsHeader')}
          </h2>
          <ul className="space-y-2">
            {clinics.map((c) => (
              <ClinicCard
                key={c.locationId}
                name={(isBangla ? c.nameBn : c.nameEn) ?? ''}
                address={(isBangla ? c.addressBn : c.addressEn) ?? ''}
                meta={c.distanceKm ?? ''}
                phone={c.phone}
              >
                <Link
                  href={`/${locale}/${isLive ? `clinics/${c.locationId}` : 'map'}`}
                  className={`${ACTION} ${QUIET}`}
                >
                  {isLive ? (
                    <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  )}
                  {t(isLive ? 'ai:bookHere' : 'ai:goToMap')}
                </Link>
              </ClinicCard>
            ))}
          </ul>
        </>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-stroke-subtle bg-app-card p-4">
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold text-content-primary">{t('ai:handoffSupportHeader')}</p>
          <p className="text-sm text-content-secondary">{phone}</p>
          <p className="text-sm text-content-secondary">{t('ai:handoffSupportHours')}</p>
        </div>
        <a href={telHref(phone)} className={`${ACTION} ${QUIET} sm:flex-none`}>
          <Phone className="h-4 w-4" aria-hidden="true" />
          {t('ai:handoffCallSupportBtn')}
        </a>
      </div>

      <Link
        href={`/${locale}/clinics`}
        className="inline-flex min-h-[48px] items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
      >
        {t('ai:handoffViewClinics')}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

export function BookingCard({
  booking,
  onAnswer,
}: {
  booking: ProposedBookingData;
  onAnswer: (text: string) => void;
}) {
  const { t, locale } = useLocale();

  if (booking.status === 'declined') {
    return <p className="mt-3 text-sm text-content-secondary">{t('ai:bookingDeclined')}</p>;
  }

  const confirmed = booking.status === 'confirmed';
  const rows = [
    [t('ai:bookingClinic'), booking.clinic_name],
    [t('ai:bookingService'), booking.service_name],
    [t('ai:bookingDate'), `${booking.suggested_date} (${booking.suggested_time})`],
    [t('ai:bookingFee'), booking.price != null ? `৳ ${formatNumber(booking.price, locale)}` : null],
    [t('ai:bookingCode'), confirmed ? booking.booking_code : null],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <section className="mt-4 rounded-2xl border border-stroke-medium bg-app-card p-4">
      <h2 className="flex items-center gap-2 text-base font-semibold text-content-primary">
        {confirmed ? (
          <CheckCircle2 className="h-5 w-5 text-accent" aria-hidden="true" />
        ) : (
          <CalendarCheck className="h-5 w-5 text-accent" aria-hidden="true" />
        )}
        {t(confirmed ? 'ai:bookingConfirmed' : 'ai:bookingProposedTitle')}
      </h2>
      <dl className="mt-3 space-y-1.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-3">
            <dt className="w-24 shrink-0 text-content-secondary">{label}</dt>
            <dd className="min-w-0 font-medium text-content-primary">{value}</dd>
          </div>
        ))}
      </dl>
      {!confirmed && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" className="flex-1" onClick={() => onAnswer(t('ai:bookingYes'))}>
            {t('ai:bookingConfirmBtn')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onAnswer(t('ai:bookingNo'))}>
            {t('ai:bookingDeclineBtn')}
          </Button>
        </div>
      )}
    </section>
  );
}
