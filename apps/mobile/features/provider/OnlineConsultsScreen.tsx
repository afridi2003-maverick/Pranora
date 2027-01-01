import React, { useState } from 'react';
import { View } from 'react-native';
import { formatCurrency, useLocale } from '@pranora/i18n';
import {
  acceptErrorKey,
  consultAcceptState,
  consultStatusKey, canJoinVisitCall,
  getDoctorWorkplace,
  listDoctorOnlineConsults,
  type DoctorOnlineConsult,
  type Page as PageOf,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppButton } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { useSession } from '../../hooks/useSession';
import { formatVisitTime } from '../../lib/booking';
import { JoinCallButton } from '../calls/JoinCallButton';
import { webApi } from '../../lib/web-api';
import { Btn, Card, Notice, Page, StatusTag, Txt } from '../payments/kit';

interface Consults extends PageOf<DoctorOnlineConsult> {
  isVet: boolean;
}

/** Consultations booked with this vet. A waiting one can be accepted, and a confirmed one joined around its time. */
export function OnlineConsultsScreen() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const now = useNow();
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [{ isVet, items, hasMore }, state] = useLiveData<Consults>(
    async (client) => {
      const vetId = user ? (await getDoctorWorkplace(client, user.id))?.vetId : null;
      if (!vetId) return { isVet: false, items: [], hasMore: false };
      return { isVet: true, ...(await listDoctorOnlineConsults(client, vetId, { page })) };
    },
    { empty: { isVet: true, items: [], hasMore: false }, sample: { isVet: true, items: [], hasMore: false }, deps: [page] }
  );

  const accept = async (consult: DoctorOnlineConsult) => {
    setBusyId(consult.id);
    setNotice(null);
    let email = 'sent';
    const { error } = await state.save(
      async (client) => {
        // The website's server also emails the owner when and where to join
        ({ email } = await webApi<{ email: string }>(client, '/api/consultations/accept', {
          method: 'POST',
          body: { consultationId: consult.id },
        }));
      },
      (err) => t(`dash-work:doctor.accept.errors.${acceptErrorKey(err)}`)
    );
    setBusyId(null);
    const mail = `${email === 'sent' ? 'acceptOnlineEmail' : 'acceptEmail'}.${email}`;
    setNotice(
      error ?? `${t('dash-work:doctor.accept.done')} ${t(`dash-work:doctor.${mail}`)}`
    );
  };

  return (
    <Page title={t('dash-work:doctor.onlinePage.consults')} subtitle={t('dash-work:doctor.joinHint')}>
      <Notice text={notice} />
      <LoadGate state={state}>
        {items.length === 0 && (
          <Txt tone="textSecondary">
            {t(isVet ? 'dash-work:doctor.empty.consults' : 'dash-work:doctor.onlinePage.noConsults')}
          </Txt>
        )}
        {items.map((consult) => {
          const amount = formatCurrency(consult.feeBdt, locale);
          const isOpen = consult.status === 'confirmed' || consult.status === 'in_call';
          const pet = consult.petName ?? t('dash-work:doctor.unknownPet');
          return (
            <Card key={consult.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Txt size={16} bold>{pet}</Txt>
                </View>
                <View>
                  <StatusTag
                    status={consult.status}
                    label={t(`dash-work:doctor.consultStatus.${consultStatusKey(consult)}`)}
                  />
                </View>
              </View>
              <Txt>
                {`${formatVisitTime(consult.scheduledAt, locale)} · ${t(
                  consult.callMode === 'video' ? 'calls:room.titleVideo' : 'calls:room.titleAudio'
                )}`}
              </Txt>
              <Txt tone="textSecondary">{consult.complaint}</Txt>
              {consultAcceptState(consult, now) === 'open' && (
                <>
                  <Txt tone="textSecondary">{t('dash-work:doctor.accept.hint', { amount })}</Txt>
                  <AppButton
                    title={t('dash-work:doctor.accept.action')}
                    accessibilityLabel={`${t('dash-work:doctor.accept.action')}: ${pet}`}
                    loading={busyId === consult.id}
                    disabled={busyId !== null}
                    onPress={() => void accept(consult)}
                  />
                </>
              )}
              {isOpen && consult.paymentStatus === 'pending' && (
                <Txt>{t('dash-work:doctor.accept.feeOwed', { amount })}</Txt>
              )}
              {isOpen &&
                canJoinVisitCall({ type: 'online', status: 'confirmed', startsAt: consult.scheduledAt }, now) && (
                  <JoinCallButton kind="consult" id={consult.id} who={pet} />
                )}
            </Card>
          );
        })}
        {(page > 0 || hasMore) && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn
              flex
              kind="secondary"
              disabled={page === 0}
              label={t('dash-work:common.previous')}
              onPress={() => setPage(page - 1)}
            />
            <Btn
              flex
              kind="secondary"
              disabled={!hasMore}
              label={t('dash-work:common.next')}
              onPress={() => setPage(page + 1)}
            />
          </View>
        )}
      </LoadGate>
    </Page>
  );
}
