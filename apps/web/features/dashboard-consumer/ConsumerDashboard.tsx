'use client';

import React from 'react';
import Link from 'next/link';
import { formatCurrency, formatDate, formatDateTime, formatPetAge, useLocale } from '@pranora/i18n';
import {
  ArrowRight,
  Avatar,
  Bell,
  Heart,
  Package,
  Plus,
  Syringe,
  UserPlus,
  type ChipProps,
} from '@pranora/ui';
import { listReminders, type ReminderItem } from '@pranora/api';
import { DashboardSection, IconTile, SeeAllLink } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { useSession } from '../../hooks/useSession';
import { Attention } from './Attention';
import { isOverdue } from './findAttention';
import { BookingRow } from './BookingRow';
import {
  ROWS,
  loadApplications,
  loadBookings,
  loadOrders,
  loadReports,
  loadVaccines,
  type ApplicationItem,
  type BookingItem,
  type OrderItem,
  type ReportItem,
  type VaccineItem,
} from './data';
import { ListSection, Row } from './ListSection';
import { ReportRow } from './MyReports';
import { QuickActions } from './QuickActions';
import {
  sampleApplications,
  sampleBookings,
  sampleOrders,
  samplePets,
  sampleReminders,
  sampleReports,
  sampleVaccines,
} from './samples';

type Tone = ChipProps['statusType'];

const ORDER_TONE: Record<OrderItem['status'], Tone> = {
  placed: 'pending',
  confirmed: 'confirmed',
  shipped: 'confirmed',
  delivered: 'completed',
  cancelled: 'neutral',
  returned: 'neutral',
};

const APPLICATION: Record<ApplicationItem['status'], { key: string; tone: Tone }> = {
  submitted: { key: 'submitted', tone: 'pending' },
  under_review: { key: 'underReview', tone: 'pending' },
  approved: { key: 'approved', tone: 'confirmed' },
  rejected: { key: 'rejected', tone: 'neutral' },
  withdrawn: { key: 'withdrawn', tone: 'neutral' },
};

const petCard =
  'flex h-full min-h-[88px] items-center gap-4 rounded-2xl border border-stroke-medium p-4 transition-colors hover:border-stroke-active';

/** Date-only values are read at noon, so no time zone moves them to another day. */
const noon = (day: string) => `${day}T12:00:00`;

export function ConsumerDashboard() {
  const { t, locale, isBangla } = useLocale();
  const { user, roles, rolesStatus } = useSession();
  const payment = useOnlinePayment();
  const text = (key: string, params?: Record<string, string>) => t(`dash-consumer:${key}`, params);
  const to = (page: string) => `/${locale}/${page}`;

  // Separate requests: they start together, and one failure leaves the others alone
  const { pets, petsState } = useMyPets(samplePets());
  const [bookings, , bookingsState] = useLiveData<BookingItem[]>(
    (client) => loadBookings(client, user!.id),
    { empty: [], sample: sampleBookings }
  );
  const [vaccines, , vaccinesState] = useLiveData<VaccineItem[]>(
    (client) => loadVaccines(client, user!.id),
    { empty: [], sample: sampleVaccines }
  );
  const [reminders, , remindersState] = useLiveData<ReminderItem[]>(
    async (client) =>
      // Vaccine reminders repeat what the vaccine list already shows
      (await listReminders(client, { ownerId: user!.id, limit: 20 })).filter(
        (r) => !r.vaccinationId
      ),
    { empty: [], sample: sampleReminders }
  );
  const [orders, , ordersState] = useLiveData<OrderItem[]>(
    (client) => loadOrders(client, user!.id),
    { empty: [], sample: sampleOrders }
  );
  const [applications, , applicationsState] = useLiveData<ApplicationItem[]>(
    (client) => loadApplications(client, user!.id),
    { empty: [], sample: sampleApplications }
  );
  const [reports, , reportsState] = useLiveData<ReportItem[]>(
    (client) => loadReports(client, user!.id),
    { empty: [], sample: sampleReports }
  );

  const isNew = petsState.status === 'ready' && pets.length === 0;
  const hasOnlyPets = rolesStatus === 'ready' && roles.every((r) => r.role === 'owner');
  const petNames = new Map(pets.map((pet) => [pet.id, pet.name]));

  return (
    <>
      <Attention
        bookings={bookings}
        bookingsState={bookingsState}
        vaccines={vaccines}
        vaccinesState={vaccinesState}
      />

      {isNew ? (
        <section
          aria-labelledby="consumer-start"
          className="space-y-3 rounded-2xl border border-stroke-medium bg-app-card p-6"
        >
          <h2 id="consumer-start" className="text-xl font-bold text-content-primary">
            {text('start.title')}
          </h2>
          <p className="text-base text-content-secondary">{text('start.text')}</p>
          <Link
            href={to('pets')}
            className="inline-flex min-h-[48px] items-center rounded-full bg-btn-primary px-6 text-base font-semibold text-btn-primary-text"
          >
            {text('pets.add')}
          </Link>
        </section>
      ) : (
        <DashboardSection
          title={text('pets.title')}
          action={<SeeAllLink href={to('pets')} section={text('pets.title')} />}
        >
          <LoadGate state={petsState}>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {pets.slice(0, ROWS).map((pet) => (
                <li key={pet.id}>
                  <Link href={to('pets')} className={`${petCard} bg-app-card shadow-1`}>
                    <Avatar src={pet.photo_url || undefined} name={pet.name} alt="" size="lg" />
                    <span className="min-w-0">
                      <span className="block break-words text-lg font-semibold text-content-primary">
                        {pet.name}
                      </span>
                      <span className="block break-words text-sm text-content-secondary">
                        {[
                          t(`pets:species.${pet.species}`),
                          pet.date_of_birth && formatPetAge(pet.date_of_birth, locale),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
              <li>
                <Link href={to('pets')} className={`${petCard} border-dashed text-accent`}>
                  <IconTile Icon={Plus} />
                  <span className="text-base font-semibold">{text('pets.add')}</span>
                </Link>
              </li>
            </ul>
          </LoadGate>
        </DashboardSection>
      )}

      <QuickActions />

      <div className="grid gap-x-6 gap-y-8 xl:grid-cols-2">
        <ListSection
          title={text('bookings.title')}
          seeAll={to('bookings')}
          state={bookingsState}
          items={bookings}
          hideWhenEmpty={isNew}
          empty={{
            title: text('bookings.empty'),
            action: { href: to('clinics'), label: text('quick.vet') },
          }}
        >
          {(booking) => <BookingRow key={booking.id} booking={booking} payment={payment} />}
        </ListSection>

        <ListSection
          title={text('vaccines.title')}
          seeAll={to('vaccination')}
          state={vaccinesState}
          items={vaccines}
          hideWhenEmpty={isNew}
          empty={{ title: text('vaccines.empty') }}
        >
          {(vaccine) => {
            const overdue = isOverdue(vaccine.due_date);
            return (
              <Row
                key={vaccine.id}
                href={to('vaccination')}
                icon={<IconTile Icon={Syringe} tone={overdue ? 'warning' : 'default'} />}
                title={vaccine.name}
                detail={`${vaccine.petName} · ${formatDate(noon(vaccine.due_date), locale)}`}
                badge={{
                  label: text(overdue ? 'vaccines.overdue' : 'vaccines.due'),
                  tone: overdue ? 'pending' : 'neutral',
                }}
              />
            );
          }}
        </ListSection>

        <ListSection
          title={text('reminders.title')}
          seeAll={to('reminders')}
          state={remindersState}
          items={reminders}
          hideWhenEmpty={isNew}
          empty={{
            title: text('reminders.empty'),
            action: { href: to('reminders'), label: text('reminders.add') },
          }}
        >
          {(reminder) => (
            <Row
              key={reminder.id}
              href={to('reminders')}
              icon={<IconTile Icon={Bell} />}
              title={reminder.title}
              detail={[petNames.get(reminder.petId), formatDateTime(reminder.remindAt, locale)]
                .filter(Boolean)
                .join(' · ')}
              badge={
                new Date(reminder.remindAt) < new Date()
                  ? { label: text('reminders.missed'), tone: 'pending' }
                  : undefined
              }
            />
          )}
        </ListSection>

        <ListSection
          title={text('orders.title')}
          seeAll={to('shop/orders')}
          state={ordersState}
          items={orders}
          hideWhenEmpty={isNew}
          empty={{
            title: text('orders.empty'),
            action: { href: to('shop'), label: text('quick.shop') },
          }}
        >
          {(order) => (
            <Row
              key={order.id}
              href={to('shop/orders')}
              icon={<IconTile Icon={Package} />}
              title={order.code}
              detail={`${formatDate(order.created_at, locale)} · ${formatCurrency(Number(order.total), locale)}`}
              badge={{
                label: text(`orders.status.${order.status}`),
                tone: ORDER_TONE[order.status],
              }}
            />
          )}
        </ListSection>

        <ListSection
          title={text('adoption.title')}
          seeAll={to('adoption/applications')}
          state={applicationsState}
          items={applications}
          hideWhenEmpty={isNew}
          empty={{
            title: text('adoption.empty'),
            action: { href: to('adoption'), label: text('adoption.browse') },
          }}
        >
          {(application) => (
            <Row
              key={application.id}
              href={to('adoption/applications')}
              icon={<IconTile Icon={Heart} />}
              title={
                (isBangla && application.listing?.title_bn) ||
                application.listing?.title_en ||
                application.listing?.title_bn ||
                text('adoption.closedListing')
              }
              detail={formatDate(application.created_at, locale)}
              badge={{
                label: t(`adoption:application.status.${APPLICATION[application.status].key}`),
                tone: APPLICATION[application.status].tone,
              }}
            />
          )}
        </ListSection>

        <ListSection
          title={text('reports.title')}
          seeAll={to('rescue/status')}
          state={reportsState}
          items={reports}
          hideWhenEmpty={isNew}
          empty={{
            title: text('reports.empty'),
            action: { href: to('rescue/report'), label: text('quick.rescue') },
          }}
        >
          {(report) => <ReportRow key={report.id} report={report} />}
        </ListSection>
      </div>

      {hasOnlyPets && (
        <Link
          href={to('onboarding/roles')}
          className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1 transition-colors hover:border-stroke-active"
        >
          <IconTile Icon={UserPlus} />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-content-primary">
              {t('dash-core:requests.hintTitle')}
            </span>
            <span className="block text-base text-content-secondary">
              {t('dash-core:requests.hintText')}
            </span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
        </Link>
      )}
    </>
  );
}
