import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  bookingErrorKey,
  canJoinVisitCall,
  completeBooking,
  confirmBooking,
  getDoctorWorkplace,
  listDoctorVisits,
  markNoShow,
  rejectBooking,
  startConsultation,
  type BookingStatus,
  type DoctorVisit,
  type DoctorVisitQuery,
  type DoctorWorkplace,
  type Page as ListPage,
  type TypedSupabaseClient,
} from '@pranora/api';
import { formatNumber, useLocale } from '@pranora/i18n';
import { BusinessPicker } from '../../components/BusinessPicker';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyCard, RecordCard, StatGrid } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { ReasonDialog } from '../../components/ReasonDialog';
import { AppSection, type AppIconName } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { useSession } from '../../hooks/useSession';
import { formatVisitDay, formatVisitHour, toDhakaDate } from '../../lib/booking';
import { readBusinessChoice } from '../../lib/businessChoice';
import { webApi } from '../../lib/web-api';
import { JoinCallButton } from '../calls/JoinCallButton';
import { useTheme } from '../../theme/ThemeProvider';
import { Btn, Notice, Page, StatusTag, Txt } from '../payments/kit';
import { ClinicTiles } from './ClinicTiles';
import { NoClinicNotice } from './NoClinicNotice';
import { PatientDialog } from './PatientDialog';
import { STATUS_KEY } from './ProviderBookingsScreen';

const DAY_MS = 24 * 60 * 60_000;
const COUNT_LIMIT = 100;
const NO_VISITS = { items: [], hasMore: false };
const TOTALS: { key: string; icon: AppIconName; route?: string }[] = [
  { key: 'requests', icon: 'clipboard', route: '/provider/bookings' },
  { key: 'today', icon: 'calendar-check' },
  { key: 'done', icon: 'done' },
  { key: 'online', icon: 'video', route: '/provider/online' },
];

/** The counts are already written in the person's language. */
const hasSome = (count?: string) => count !== undefined && !['0', '০'].includes(count);

/** The doctor's Home, at their clinic or the one they work for: totals, requests, then today. */
export function DoctorVisitsScreen() {
  return (
    <BusinessPicker kind="clinic">
      <DoctorVisits />
    </BusinessPicker>
  );
}

function DoctorVisits() {
  const { t } = useLocale();
  const { user } = useSession();
  const router = useRouter();
  const text = (key: string) => t(`dash-work:doctor.${key}`);
  const [today] = useState(() => new Date(`${toDhakaDate(Date.now())}T00:00:00+06:00`));
  /** Goes up when a visit changes, so every list here loads again. */
  const [version, setVersion] = useState(0);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [workplace, state] = useLiveData<DoctorWorkplace | null>(
    async (client) => getDoctorWorkplace(client, user!.id, await readBusinessChoice('clinic')),
    { empty: null, sample: null }
  );
  const day: DoctorVisitQuery = {
    statuses: ['confirmed', 'in_progress', 'completed', 'no_show'],
    from: today.toISOString(),
    to: new Date(today.getTime() + DAY_MS).toISOString(),
  };
  const shared = {
    version,
    onOpenPatient: setPatientId,
    onNotice: setNotice,
    onChanged: () => setVersion((n) => n + 1),
  };

  return (
    <Page title={text('title')} subtitle={text('help')}>
      <Notice text={notice} />
      <LoadGate state={state}>
        {!workplace ? (
          <NoClinicNotice />
        ) : (
          <>
            <Totals workplace={workplace} today={today} day={day} version={version} />
            <AppSection
              title={text('requests')}
              actionTitle={t('dash-work:common.seeAll')}
              onAction={() => router.navigate('/provider/bookings' as never)}
            >
              <VisitList
                {...shared}
                workplace={workplace}
                query={{ statuses: ['pending'] }}
                emptyText={text('empty.requests')}
              />
            </AppSection>
            <AppSection title={text('today')}>
              <VisitList
                {...shared}
                showQueue
                workplace={workplace}
                query={{ ...day, pageSize: 50 }}
                emptyText={text('empty.today')}
              />
            </AppSection>
          </>
        )}
      </LoadGate>
      <ClinicTiles />
      {patientId && <PatientDialog petId={patientId} onClose={() => setPatientId(null)} />}
    </Page>
  );
}

function Totals({
  workplace,
  today,
  day,
  version,
}: {
  workplace: DoctorWorkplace;
  today: Date;
  day: DoctorVisitQuery;
  version: number;
}) {
  const { t, locale } = useLocale();
  const [counts, state] = useLiveData<string[]>(
    async (client) => {
      const queries: DoctorVisitQuery[] = [
        { statuses: ['pending'] },
        day,
        { ...day, statuses: ['completed'] },
        { statuses: ['confirmed', 'in_progress'], types: ['online'], from: today.toISOString() },
      ];
      const pages = await Promise.all(
        queries.map((query) =>
          listDoctorVisits(client, workplace, { ...query, pageSize: COUNT_LIMIT })
        )
      );
      return pages.map(
        ({ items, hasMore }) => formatNumber(items.length, locale) + (hasMore ? '+' : '')
      );
    },
    { empty: [], sample: [], deps: [workplace, version, locale] }
  );
  return (
    <AppSection title={t('dash-work:doctor.totals.title')}>
      <LoadGate state={state}>
        <StatGrid
          stats={TOTALS.map(({ key, ...look }, index) => ({
            ...look,
            key,
            label: t(`dash-work:doctor.totals.${key}`),
            value: counts[index] ?? null,
            tone: key === 'requests' && hasSome(counts[index]) ? 'warning' : 'default',
          }))}
        />
      </LoadGate>
    </AppSection>
  );
}

function VisitList({
  workplace,
  query,
  emptyText,
  version,
  showQueue = false,
  onChanged,
  onNotice,
  onOpenPatient,
}: {
  workplace: DoctorWorkplace;
  query: DoctorVisitQuery;
  emptyText: string;
  version: number;
  /** Shows which serial is being seen and how many are waiting. */
  showQueue?: boolean;
  onChanged: () => void;
  onNotice: (message: string | null) => void;
  onOpenPatient: (petId: string) => void;
}) {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const now = useNow();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-work:doctor.${key}`, params);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<{ kind: 'decline' | 'noShow'; id: string } | null>(null);
  const [{ items, hasMore }, state] = useLiveData<ListPage<DoctorVisit>>(
    (client) => listDoctorVisits(client, workplace, { ...query, page }),
    { empty: NO_VISITS, sample: NO_VISITS, deps: [workplace, page, version] }
  );
  // Answering the last request on a page must not leave the doctor on an empty one
  useStepBack(state.status, items.length, page, setPage);

  const change = async (
    status: BookingStatus,
    save: (client: TypedSupabaseClient) => Promise<unknown>,
    /** Read after saving, and added to the message. */
    more = () => ''
  ) => {
    setBusy(true);
    onNotice(null);
    const { error } = await state.save(
      async (client) => void (await save(client)),
      (problem) => t(`booking:errors.${bookingErrorKey(problem, 'updateFailed')}`)
    );
    setBusy(false);
    setAsking(null);
    onNotice(error ?? `${text(`done.${status}`)} ${more()}`.trim());
    if (!error) onChanged();
  };

  /** The website's server accepts a visit in person, and emails the owner which clinic to come to. */
  const accept = async (visit: DoctorVisit) => {
    if (visit.type === 'online') return change('confirmed', (c) => confirmBooking(c, visit.id));
    let email = 'already';
    await change(
      'confirmed',
      async (client) => {
        ({ email } = await webApi<{ email: string }>(client, '/api/bookings/accept', {
          method: 'POST',
          body: { bookingId: visit.id },
        }));
      },
      () => text(`acceptEmail.${email}`)
    );
  };

  const serials = items.filter((visit) => visit.type === 'serial');
  const serving = serials.find((visit) => visit.status === 'in_progress');
  const waiting = serials.filter((visit) => ['pending', 'confirmed'].includes(visit.status));

  return (
    <LoadGate state={state}>
      {showQueue && serials.length > 0 && (
        <QueueNote>
          {[
            serving?.serialNo != null &&
              text('nowServing', { serial: formatNumber(serving.serialNo, locale) }),
            text('waiting', { count: formatNumber(waiting.length, locale) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </QueueNote>
      )}
      {items.length === 0 && <EmptyCard title={emptyText} />}
      {items.map((visit) => {
        const { id, petId, status } = visit;
        const isCall = visit.type === 'online' && ['confirmed', 'in_progress'].includes(status);
        return (
          <RecordCard
            key={id}
            isCurrent={status === 'in_progress'}
            lead={<VisitTime startsAt={visit.startsAt} />}
            title={visit.petName ?? text('unknownPet')}
            chip={<StatusTag status={status} label={t(`booking:status.${STATUS_KEY[status]}`)} />}
            actions={
              <>
                {status === 'pending' && (
                  <>
                    <Btn
                      label={text('actions.confirm')}
                      disabled={busy}
                      onPress={() => void accept(visit)}
                    />
                    <Btn
                      kind="secondary"
                      label={text('actions.decline')}
                      disabled={busy}
                      onPress={() => setAsking({ kind: 'decline', id })}
                    />
                  </>
                )}
                {status === 'confirmed' && (
                  <>
                    <Btn
                      label={text('actions.start')}
                      disabled={busy}
                      onPress={() => void change('in_progress', (c) => startConsultation(c, id))}
                    />
                    <Btn
                      kind="secondary"
                      label={text('actions.noShow')}
                      disabled={busy}
                      onPress={() => setAsking({ kind: 'noShow', id })}
                    />
                  </>
                )}
                {status === 'in_progress' && (
                  <Btn
                    label={text('actions.complete')}
                    disabled={busy}
                    onPress={() => void change('completed', (c) => completeBooking(c, id))}
                  />
                )}
                {isCall && canJoinVisitCall(visit, now) && (
                  <JoinCallButton kind="booking" id={id} who={visit.petName} />
                )}
                {petId && (
                  <Btn
                    kind="secondary"
                    label={text('actions.patient')}
                    onPress={() => onOpenPatient(petId)}
                  />
                )}
                {visit.type === 'online' &&
                  workplace.vetId &&
                  petId &&
                  ['in_progress', 'completed'].includes(status) && (
                  <Btn
                    kind="secondary"
                    label={text('actions.prescribe')}
                    onPress={() => router.push(`/provider/prescription?booking=${id}` as never)}
                  />
                )}
              </>
            }
          >
            <Txt size={14} tone="textSecondary">
              {[
                visit.serialNo != null &&
                  text('serial', { serial: formatNumber(visit.serialNo, locale) }),
                visit.ownerName,
                (isBangla && visit.serviceNameBn) || visit.serviceNameEn || visit.serviceNameBn,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Txt>
            {visit.problemNote ? <Txt size={15}>{visit.problemNote}</Txt> : null}
            {isCall && !canJoinVisitCall(visit, now) && (
              <Txt size={14} tone="textSecondary">
                {text('joinHint')}
              </Txt>
            )}
          </RecordCard>
        );
      })}
      <Pager page={page} hasMore={hasMore} onChange={setPage} />

      {asking?.kind === 'decline' && (
        <ReasonDialog
          danger
          title={text('decline.title')}
          label={text('decline.reason')}
          minLength={1}
          confirmLabel={text('actions.decline')}
          cancelLabel={text('actions.keep')}
          busy={busy}
          onConfirm={(reason) =>
            void change('cancelled_by_provider', (c) => rejectBooking(c, asking.id, reason))
          }
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.kind === 'noShow' && (
        <ConfirmDialog
          danger
          title={text('noShow.title')}
          text={text('noShow.text')}
          confirmLabel={text('actions.noShow')}
          cancelLabel={text('actions.keep')}
          busy={busy}
          onConfirm={() => void change('no_show', (c) => markNoShow(c, asking.id))}
          onClose={() => setAsking(null)}
        />
      )}
    </LoadGate>
  );
}

/** The hour in large with the day under it, at the start of a visit. */
function VisitTime({ startsAt }: { startsAt: string | null }) {
  const { t, locale } = useLocale();
  const { colors, radius } = useTheme();
  return (
    <View
      style={{
        width: 88,
        alignSelf: 'flex-start',
        paddingHorizontal: 4,
        paddingVertical: 8,
        borderRadius: radius.md,
        backgroundColor: colors.elevated,
      }}
    >
      {startsAt && (
        <Txt size={15} bold align="center">
          {formatVisitHour(startsAt, locale)}
        </Txt>
      )}
      <Txt size={13} tone="textSecondary" align="center">
        {startsAt ? formatVisitDay(startsAt, locale) : t('dash-work:doctor.noTime')}
      </Txt>
    </View>
  );
}

function QueueNote({ children }: { children: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ padding: 16, borderRadius: radius.card, backgroundColor: colors.accentSoft }}>
      <Txt size={15} bold>
        {children}
      </Txt>
    </View>
  );
}
