import React from 'react';
import { Image, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { listReminders, type PetRow, type ReminderItem } from '@pranora/api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPetAge,
  useLocale,
} from '@pranora/i18n';
import { IconTile, ListRow, ListSection } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { AppIcon, AppSection, type AppIconName } from '../../components/ui';
import { useAppStatus } from '../../hooks/useAppStatus';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useNow } from '../../hooks/useNow';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { useSession } from '../../hooks/useSession';
import { formatVisitHour } from '../../lib/booking';
import { SAMPLE_REMINDERS } from '../../lib/samples';
import { useTheme } from '../../theme/ThemeProvider';
import { Btn, Card, Page, Txt, type StatusTone } from '../payments/kit';
import { OwnerBookingRow } from './OwnerBookingRow';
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
  { route: '/rescue/report', icon: 'rescue', label: 'quick.rescue' },
  { route: '/shop', icon: 'shop', label: 'quick.shop' },
  { route: '/assistant', icon: 'sparkles', label: 'quick.assistant' },
  { route: '/adoption', icon: 'heart', label: 'adoption.browse' },
  { route: '/emergency', icon: 'alert', label: 'quick.emergency' },
];

const ORDER_TONE: Record<string, StatusTone> = {
  placed: 'pending',
  confirmed: 'confirmed',
  shipped: 'confirmed',
  delivered: 'completed',
  cancelled: 'neutral',
  returned: 'neutral',
};

const APPLICATION: Record<ApplicationItem['status'], { key: string; tone: StatusTone }> = {
  submitted: { key: 'submitted', tone: 'pending' },
  under_review: { key: 'underReview', tone: 'pending' },
  approved: { key: 'approved', tone: 'confirmed' },
  rejected: { key: 'rejected', tone: 'neutral' },
  withdrawn: { key: 'withdrawn', tone: 'neutral' },
};

const REPORT_TONE: Record<ReportItem['status'], StatusTone> = {
  submitted: 'pending',
  under_review: 'pending',
  assigned: 'confirmed',
  rescue_in_progress: 'confirmed',
  closed: 'completed',
  rejected: 'neutral',
  duplicate: 'neutral',
};

/** The pet owner's dashboard: what is urgent, the pets, then everything that is coming. */
export function OwnerHome() {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const now = useNow();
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
    async (client) =>
      // Vaccine reminders repeat what the vaccine list already shows
      (await listReminders(client, { ownerId: user!.id, limit: 20 })).filter(
        (reminder) => !reminder.vaccinationId
      ),
    { empty: [], sample: SAMPLE_REMINDERS.slice(0, ROWS) }
  );

  const payment = useOnlinePayment(bookingsState.refresh);

  const isNew = petsState.status === 'ready' && pets.length === 0;
  const petNames = new Map(pets.map((pet) => [pet.id, pet.name]));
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
        <AppSection title={text('attention.title')}>
          {urgent.map(({ key, route, title }) => (
            <AttentionRow key={key} title={title} onPress={() => router.push(route as never)} />
          ))}
          {isIncomplete && <Txt tone="textSecondary">{text('attention.incomplete')}</Txt>}
        </AppSection>
      )}

      {isNew ? (
        <Card style={{ padding: 24 }}>
          <Txt size={20} bold>
            {text('start.title')}
          </Txt>
          <Txt size={15} tone="textSecondary">
            {text('start.text')}
          </Txt>
          <Btn label={text('pets.add')} onPress={go('/pets')} />
        </Card>
      ) : (
        <AppSection title={text('pets.title')} actionTitle={text('seeAll')} onAction={go('/pets')}>
          <LoadGate state={petsState}>
            <View style={{ gap: 12 }}>
              {pets.slice(0, ROWS).map((pet) => (
                <PetCard key={pet.id} pet={pet} onPress={go('/pets')} />
              ))}
              <PetCard onPress={go('/pets')} />
            </View>
          </LoadGate>
        </AppSection>
      )}

      <QuickActions items={QUICK.filter(({ route }) => isScreenOpen(route))} />

      <ListSection
        title={text('bookings.title')}
        seeAll="/bookings"
        state={bookingsState}
        items={bookings}
        hideWhenEmpty={isNew}
        empty={{
          title: text('bookings.empty'),
          action: { route: '/clinics', label: text('quick.vet') },
        }}
      >
        {(booking) => <OwnerBookingRow booking={booking} now={now} payment={payment} />}
      </ListSection>

      <ListSection
        title={text('vaccines.title')}
        seeAll="/vaccination"
        state={vaccinesState}
        items={vaccines}
        hideWhenEmpty={isNew}
        empty={{ title: text('vaccines.empty') }}
      >
        {(vaccine) => {
          const overdue = isOverdue(vaccine);
          return (
            <ListRow
              icon="vaccine"
              iconTone={overdue ? 'warning' : 'default'}
              title={vaccine.name}
              // Read at noon, so no time zone moves it to another day
              detail={`${vaccine.petName} · ${formatDate(`${vaccine.due_date}T12:00:00`, locale)}`}
              badge={{
                label: text(overdue ? 'vaccines.overdue' : 'vaccines.due'),
                tone: overdue ? 'pending' : 'neutral',
              }}
              onPress={go('/vaccination')}
            />
          );
        }}
      </ListSection>

      <ListSection
        title={text('reminders.title')}
        seeAll="/reminders"
        state={remindersState}
        items={reminders}
        hideWhenEmpty={isNew}
        empty={{
          title: text('reminders.empty'),
          action: { route: '/reminders', label: text('reminders.add') },
        }}
      >
        {(reminder) => (
          <ListRow
            icon="bell"
            title={reminder.title}
            detail={[petNames.get(reminder.petId), formatDateTime(reminder.remindAt, locale)]
              .filter(Boolean)
              .join(' · ')}
            badge={
              Date.parse(reminder.remindAt) < now
                ? { label: text('reminders.missed'), tone: 'pending' }
                : undefined
            }
            onPress={go('/reminders')}
          />
        )}
      </ListSection>

      {isScreenOpen('/shop') && (
        <ListSection
          title={text('orders.title')}
          seeAll="/shop/orders"
          state={ordersState}
          items={orders}
          hideWhenEmpty={isNew}
          empty={{
            title: text('orders.empty'),
            action: { route: '/shop', label: text('quick.shop') },
          }}
        >
          {(order) => (
            <ListRow
              icon="package"
              title={order.code}
              detail={`${formatDate(order.created_at, locale)} · ${formatCurrency(Number(order.total), locale)}`}
              badge={{
                label: text(`orders.status.${order.status}`),
                tone: ORDER_TONE[order.status] ?? 'neutral',
              }}
              onPress={go('/shop/orders')}
            />
          )}
        </ListSection>
      )}

      {isScreenOpen('/adoption') && (
        <ListSection
          title={text('adoption.title')}
          seeAll="/adoption/applications"
          state={applicationsState}
          items={applications}
          hideWhenEmpty={isNew}
          empty={{
            title: text('adoption.empty'),
            action: { route: '/adoption', label: text('adoption.browse') },
          }}
        >
          {({ listing, created_at, status }) => (
            <ListRow
              icon="heart"
              title={
                (isBangla && listing?.title_bn) ||
                listing?.title_en ||
                listing?.title_bn ||
                text('adoption.closedListing')
              }
              detail={formatDate(created_at, locale)}
              badge={{
                label: t(`adoption:application.status.${APPLICATION[status].key}`),
                tone: APPLICATION[status].tone,
              }}
              onPress={go('/adoption/applications')}
            />
          )}
        </ListSection>
      )}

      {isScreenOpen('/rescue/report') && (
        <ListSection
          title={text('reports.title')}
          seeAll="/rescue/status"
          state={reportsState}
          items={reports}
          hideWhenEmpty={isNew}
          empty={{
            title: text('reports.empty'),
            action: { route: '/rescue/report', label: text('quick.rescue') },
          }}
        >
          {(report) => (
            <ListRow
              icon="rescue"
              title={`${t(`rescue:report.types.${report.kind}`)} · ${t(`pets:species.${report.species}`)}`}
              detail={formatDate(report.created_at, locale)}
              badge={{
                label: text(`reports.status.${report.status}`),
                tone: REPORT_TONE[report.status],
              }}
              onPress={() => router.push(`/rescue/status?id=${report.id}` as never)}
            />
          )}
        </ListSection>
      )}

      {roles.every((r) => r.role === 'owner') && (
        <Card style={{ padding: 0 }}>
          <ListRow
            icon="user-plus"
            title={t('dash-core:requests.hintTitle')}
            detail={t('dash-core:requests.hintText')}
            onPress={go('/onboarding/roles')}
          />
        </Card>
      )}
    </Page>
  );
}

/** One thing that cannot wait, and the page where it is dealt with. */
function AttentionRow({ title, onPress }: { title: string; onPress: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: colors.warningLine,
        backgroundColor: colors.card,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <IconTile name="alert" tone="warning" />
      <Text
        style={{ flex: 1, fontSize: 16, lineHeight: 24, fontWeight: '600', color: colors.text }}
      >
        {title}
      </Text>
      <AppIcon name="chevron-right" size={20} color={colors.warningText} />
    </Pressable>
  );
}

/** A pet with its photo. Without a pet, the card that adds one. */
function PetCard({ pet, onPress }: { pet?: PetRow; onPress: () => void }) {
  const { t, locale } = useLocale();
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => ({
        minHeight: pet ? 88 : 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        padding: pet ? 16 : 12,
        borderRadius: radius.card,
        borderWidth: 1,
        borderStyle: pet ? 'solid' : 'dashed',
        borderColor: colors.borderStrong,
        backgroundColor: pet ? colors.card : undefined,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {!pet ? (
        <IconTile name="plus" />
      ) : pet.photo_url ? (
        <Image
          source={{ uri: pet.photo_url }}
          style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.elevated }}
        />
      ) : (
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accentSoft,
          }}
        >
          <Text style={{ fontSize: 20, lineHeight: 30, fontWeight: '700', color: colors.accent }}>
            {pet.name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
      )}
      {pet ? (
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, lineHeight: 27, fontWeight: '600', color: colors.text }}>
            {pet.name}
          </Text>
          <Text style={{ fontSize: 14, lineHeight: 21, color: colors.textMuted }}>
            {[
              t(`pets:species.${pet.species}`),
              pet.date_of_birth && formatPetAge(pet.date_of_birth, locale),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ) : (
        <Text
          style={{ flex: 1, fontSize: 16, lineHeight: 24, fontWeight: '600', color: colors.accent }}
        >
          {t('dash-consumer:pets.add')}
        </Text>
      )}
    </Pressable>
  );
}

/** The most used services, two in a row, or one with large text. Emergency stands out in red. */
function QuickActions({ items }: { items: typeof QUICK }) {
  const { t } = useLocale();
  const { colors, radius } = useTheme();
  const { fontScale } = useWindowDimensions();
  const router = useRouter();
  return (
    <AppSection title={t('dash-consumer:quick.title')}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {items.map(({ route, icon, label }) => {
          const isEmergency = route === '/emergency';
          return (
            <Pressable
              key={route}
              onPress={() => router.navigate(route as never)}
              accessibilityRole="link"
              style={({ pressed }) => ({
                flexGrow: 1,
                flexBasis: fontScale > 1.3 ? '100%' : '45%',
                minHeight: 64,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 12,
                borderRadius: radius.card,
                borderWidth: 1,
                borderColor: isEmergency ? colors.dangerLine : colors.border,
                backgroundColor: colors.card,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <IconTile name={icon} tone={isEmergency ? 'danger' : 'default'} />
              <Text
                style={{
                  flex: 1,
                  fontSize: 15,
                  lineHeight: 23,
                  fontWeight: '600',
                  color: isEmergency ? colors.dangerText : colors.text,
                }}
              >
                {t(`dash-consumer:${label}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </AppSection>
  );
}
