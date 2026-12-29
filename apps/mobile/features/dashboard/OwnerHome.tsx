import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { listReminders, listUserBookings, type BookingDetails, type ReminderItem } from '@pranora/api';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppListTile, type AppIconName } from '../../components/ui';
import { useAppStatus } from '../../hooks/useAppStatus';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useSession } from '../../hooks/useSession';
import { formatVisitTime } from '../../lib/booking';
import { SAMPLE_BOOKINGS, SAMPLE_REMINDERS } from '../../lib/samples';
import { Btn, Card, Page, Txt } from '../payments/kit';

const ROWS = 3;

const QUICK: { route: string; icon: AppIconName; label: string }[] = [
  { route: '/clinics', icon: 'clinic', label: 'quick.vet' },
  { route: '/assistant', icon: 'sparkles', label: 'quick.assistant' },
  { route: '/rescue/report', icon: 'emergency', label: 'quick.rescue' },
  { route: '/shop', icon: 'shop', label: 'quick.shop' },
  { route: '/adoption', icon: 'heart', label: 'adoption.browse' },
];

const isOpen = (booking: BookingDetails) => ['pending', 'confirmed', 'in_progress'].includes(booking.status);

/** The pet owner's dashboard: pets, coming visits, reminders and the most used services. */
export function OwnerHome() {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const { user, profile, roles } = useSession();
  const text = (key: string) => t(`dash-consumer:${key}`);
  const { isOpen: isScreenOpen } = useAppStatus();
  const go = (route: string) => () => router.navigate(route as never);

  // Separate requests: one failure leaves the others alone
  const { pets, petsState } = useMyPets();
  const [bookings, bookingsState] = useLiveData<BookingDetails[]>(
    // Newest first from the server; the nearest visit matters most here
    async (client) => (await listUserBookings(client)).filter(isOpen).reverse().slice(0, ROWS),
    { empty: [], sample: SAMPLE_BOOKINGS.filter(isOpen).slice(0, ROWS) }
  );
  const [reminders, remindersState] = useLiveData<ReminderItem[]>(
    (client) => listReminders(client, { ownerId: user!.id, limit: ROWS }),
    { empty: [], sample: SAMPLE_REMINDERS.slice(0, ROWS) }
  );

  return (
    <Page title={profile?.full_name || text('title')} subtitle={text('subtitle')}>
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
        {bookings.map((booking) => (
          <Line
            key={booking.id}
            title={(isBangla ? booking.clinicNameBn : booking.clinicNameEn) || booking.clinicNameEn || booking.code}
            detail={booking.startsAt ? formatVisitTime(booking.startsAt, locale) : text('bookings.noTime')}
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
