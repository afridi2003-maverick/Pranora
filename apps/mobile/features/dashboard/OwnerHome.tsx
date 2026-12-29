import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { listReminders, type ReminderItem } from '@pranora/api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  useLocale,
} from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppListTile, type AppIconName } from '../../components/ui';
import { useAppStatus } from '../../hooks/useAppStatus';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useSession } from '../../hooks/useSession';
import { formatVisitHour, formatVisitTime } from '../../lib/booking';
import { SAMPLE_REMINDERS } from '../../lib/samples';
import { Btn, Card, Page, Txt } from '../payments/kit';
import {
  findAttention,
  isOverdue,
  loadApplications,
  loadBookings,
  loadOrders,
  loadReports,
  loadVaccines,
  ROWS,
  type ApplicationItem,
  type BookingItem,
  type OrderItem,
  type ReportItem,
  type VaccineItem,
} from './ownerData';

const QUICK: { route: string; icon: AppIconName; label: string }[] = [
  { route: '/clinics', icon: 'clinic', label: 'quick.vet' },
  { route: '/assistant', icon: 'sparkles', label: 'quick.assistant' },
  { route: '/rescue/report', icon: 'emergency', label: 'quick.rescue' },
  { route: '/shop', icon: 'shop', label: 'quick.shop' },
  { route: '/adoption', icon: 'heart', label: 'adoption.browse' },
];

/** The pet owner's dashboard: pets, coming visits, reminders and the most used services. */
export function OwnerHome() {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const { user, profile, roles } = useSession();
  const text = (key: string, params?: Record<string, string>) => t(`dash-consumer:${key}`, params);
  const { isOpen: isScreenOpen } = useAppStatus();
  const go = (route: string) => () => router.navigate(route as never);

  // Separate requests: one failure leaves the others alone
  const { pets, petsState } = useMyPets();
  const [bookings, bookingsState] = useLiveData<BookingItem[]>(
    (client) => loadBookings(client, user!.id),
    { empty: [], sample: [] }
  );
  const [vaccines, vaccinesState] = useLiveData<VaccineItem[]>(
    (client) => loadVaccines(client, user!.id),
    { empty: [], sample: [] }
  );
  const [orders, ordersState] = useLiveData<OrderItem[]>((client) => loadOrders(client, user!.id), {
    empty: [],
    sample: [],
  });
  const [applications, applicationsState] = useLiveData<ApplicationItem[]>(
    (client) => loadApplications(client, user!.id),
    { empty: [], sample: [] }
  );
  const [reports, reportsState] = useLiveData<ReportItem[]>(
    (client) => loadReports(client, user!.id),
    { empty: [], sample: [] }
  );
  const [reminders, remindersState] = useLiveData<ReminderItem[]>(
    (client) => listReminders(client, { ownerId: user!.id, limit: ROWS }),
    { empty: [], sample: SAMPLE_REMINDERS.slice(0, ROWS) }
  );

  const clinicOf = ({ location, code }: BookingItem) =>
    (isBangla && location?.name_bn) || location?.name_en || code;
  const attention = findAttention(bookings, vaccines);
  const urgent = [
    ...attention.today.map((b) => ({
      key: `today-${b.id}`,
      route: `/bookings/${b.id}`,
      title: text('attention.today', {
        time: formatVisitHour(b.starts_at!, locale),
        clinic: clinicOf(b),
      }),
    })),
    ...(attention.overdueVaccines
      ? [
          {
            key: 'vaccines',
            route: '/vaccination',
            title: text('attention.vaccines', {
              count: formatNumber(attention.overdueVaccines, locale),
            }),
          },
        ]
      : []),
    ...attention.unpaid.map((b) => ({
      key: `unpaid-${b.id}`,
      route: `/bookings/${b.id}`,
      title: text('attention.unpaid', { clinic: clinicOf(b), code: b.code }),
    })),
  ];
  const isIncomplete = [bookingsState, vaccinesState].some(({ status }) => status === 'error');

  return (
    <Page title={profile?.full_name || text('title')} subtitle={text('subtitle')}>
      {(urgent.length > 0 || isIncomplete) && (
        <View style={{ gap: 8 }}>
          <Txt size={16} bold>
            {text('attention.title')}
          </Txt>
          {urgent.map(({ key, route, title }) => (
            <AppListTile
              key={key}
              icon="emergency"
              title={title}
              onPress={() => router.push(route as never)}
            />
          ))}
          {isIncomplete && <Txt tone="textSecondary">{text('attention.incomplete')}</Txt>}
        </View>
      )}
      <Section title={text('pets.title')} state={petsState} empty={!pets.length && text('start.text')}>
        {pets.slice(0, ROWS).map((pet) => (
          <Line key={pet.id} title={pet.name} detail={t(`pets:species.${pet.species}`)} onPress={go('/pets')} />
        ))}
        <Btn
          kind={pets.length ? 'secondary' : 'primary'}
          label={text(pets.length ? 'seeAll' : 'pets.add')}
          onPress={go('/pets')}
        />
      </Section>

      <Section title={text('bookings.title')} state={bookingsState} empty={!bookings.length && text('bookings.empty')}>
        {bookings.slice(0, ROWS).map((booking) => (
          <Line
            key={booking.id}
            title={clinicOf(booking)}
            detail={booking.starts_at ? formatVisitTime(booking.starts_at, locale) : text('bookings.noTime')}
            onPress={() => router.push(`/bookings/${booking.id}` as never)}
          />
        ))}
        <Btn
          kind="secondary"
          label={text(bookings.length ? 'seeAll' : 'quick.vet')}
          onPress={go(bookings.length ? '/bookings' : '/clinics')}
        />
      </Section>

      <Section
        title={text('vaccines.title')}
        state={vaccinesState}
        empty={!vaccines.length && text('vaccines.empty')}
      >
        {vaccines.slice(0, ROWS).map((vaccine) => (
          <Line
            key={vaccine.id}
            title={vaccine.name}
            // Read at noon, so no time zone moves it to another day
            detail={`${vaccine.petName} · ${formatDate(`${vaccine.due_date}T12:00:00`, locale)} · ${text(isOverdue(vaccine) ? 'vaccines.overdue' : 'vaccines.due')}`}
            onPress={go('/vaccination')}
          />
        ))}
        <Btn kind="secondary" label={text('seeAll')} onPress={go('/vaccination')} />
      </Section>

      <Section
        title={text('reminders.title')}
        state={remindersState}
        empty={!reminders.length && text('reminders.empty')}
      >
        {reminders.map((reminder) => (
          <Line
            key={reminder.id}
            title={reminder.title}
            detail={formatDateTime(reminder.remindAt, locale)}
            onPress={go('/reminders')}
          />
        ))}
        <Btn
          kind="secondary"
          label={text(reminders.length ? 'seeAll' : 'reminders.add')}
          onPress={go('/reminders')}
        />
      </Section>

      {isScreenOpen('/shop') && (
        <Section
          title={text('orders.title')}
          state={ordersState}
          empty={!orders.length && text('orders.empty')}
        >
          {orders.map((order) => (
            <Line
              key={order.id}
              title={order.code}
              detail={`${formatDate(order.created_at, locale)} · ${formatCurrency(Number(order.total), locale)} · ${text(`orders.status.${order.status}`)}`}
              onPress={go('/shop/orders')}
            />
          ))}
          <Btn
            kind="secondary"
            label={text(orders.length ? 'seeAll' : 'quick.shop')}
            onPress={go(orders.length ? '/shop/orders' : '/shop')}
          />
        </Section>
      )}

      {isScreenOpen('/adoption') && (
        <Section
          title={text('adoption.title')}
          state={applicationsState}
          empty={!applications.length && text('adoption.empty')}
        >
          {applications.map(({ id, listing, created_at, status }) => (
            <Line
              key={id}
              title={
                (isBangla && listing?.title_bn) ||
                listing?.title_en ||
                listing?.title_bn ||
                text('adoption.closedListing')
              }
              detail={`${formatDate(created_at, locale)} · ${t(`adoption:application.status.${status === 'under_review' ? 'underReview' : status}`)}`}
              onPress={go('/adoption/applications')}
            />
          ))}
          <Btn
            kind="secondary"
            label={text(applications.length ? 'seeAll' : 'adoption.browse')}
            onPress={go(applications.length ? '/adoption/applications' : '/adoption')}
          />
        </Section>
      )}

      {isScreenOpen('/rescue/report') && (
        <Section
          title={text('reports.title')}
          state={reportsState}
          empty={!reports.length && text('reports.empty')}
        >
          {reports.map((report) => (
            <Line
              key={report.id}
              title={`${t(`rescue:report.types.${report.kind}`)} · ${t(`pets:species.${report.species}`)}`}
              detail={`${formatDate(report.created_at, locale)} · ${text(`reports.status.${report.status}`)}`}
              onPress={() => router.push(`/rescue/status?id=${report.id}` as never)}
            />
          ))}
          <Btn
            kind="secondary"
            label={text(reports.length ? 'seeAll' : 'quick.rescue')}
            onPress={go(reports.length ? '/rescue/status' : '/rescue/report')}
          />
        </Section>
      )}

      <View style={{ gap: 8 }}>
        <Txt size={16} bold>
          {text('quick.title')}
        </Txt>
        {QUICK.filter(({ route }) => isScreenOpen(route)).map(({ route, icon, label }) => (
          <AppListTile key={route} icon={icon} title={text(label)} onPress={go(route)} />
        ))}
      </View>

      {roles.every((r) => r.role === 'owner') && (
        <Card>
          <Txt bold>{t('dash-core:requests.hintTitle')}</Txt>
          <Txt size={13} tone="textSecondary">
            {t('dash-core:requests.hintText')}
          </Txt>
          <Btn kind="secondary" label={t('dash-core:requests.apply')} onPress={go('/onboarding/roles')} />
        </Card>
      )}
    </Page>
  );
}

function Section({
  title,
  state,
  empty,
  children,
}: {
  title: string;
  state: LiveState;
  empty: string | false;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <Txt size={16} bold>
        {title}
      </Txt>
      <LoadGate state={state}>
        {empty && <Txt tone="textSecondary">{empty}</Txt>}
        {children}
      </LoadGate>
    </Card>
  );
}

function Line({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="link" style={{ minHeight: 48, justifyContent: 'center' }}>
      <Txt bold>{title}</Txt>
      <Txt size={13} tone="textSecondary">
        {detail}
      </Txt>
    </TouchableOpacity>
  );
}
