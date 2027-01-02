'use client';

import React, { useCallback, useState } from 'react';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  caseProgress,
  findNearbyRescuers,
  listAcceptedRescues,
  type AcceptedRescue,
  type CaseProgress,
} from '@pranora/api';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { demoState } from '../../lib/demoAdmin';
import { DropdownField } from '../../components/DropdownField';
import { AssignRescuerModal, MOCK_VERIFIED_RESCUERS } from '../rescue';
import { Fact, ReportSummary } from './ReportSummary';
import { UrgencySelect, type UrgencyChoice } from './UrgencySelect';
import { useRescueAction } from './useRescueAction';

const PROGRESS_CHIP: Record<CaseProgress, 'pending' | 'neutral' | 'confirmed'> = {
  no_rescuer: 'pending',
  waiting: 'neutral',
  accepted: 'confirmed',
  finished: 'neutral',
};
const PROGRESS = Object.keys(PROGRESS_CHIP) as CaseProgress[];

/** Accepted cases: whether a rescuer took each one, and how far it is. */
export function AcceptedCases() {
  const { t, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const act = useRescueAction();
  const [cases, , state] = useLiveData<AcceptedRescue[]>(listAcceptedRescues, {
    empty: [],
    sample: () => [...demoState().acceptedRescues],
  });
  const [urgency, setUrgency] = useState<UrgencyChoice>('all');
  const [progress, setProgress] = useState<CaseProgress | 'all'>('all');
  const [choosing, setChoosing] = useState<AcceptedRescue | null>(null);

  const shown = cases.filter(
    (item) =>
      (urgency === 'all' || item.report.urgency === urgency) &&
      (progress === 'all' || caseProgress(item) === progress)
  );

  const findNearby = useCallback(
    async (place: { lat: number; lng: number; radius_m?: number }) => {
      if (!isLive) return MOCK_VERIFIED_RESCUERS;
      const rescuers = await findNearbyRescuers(supabase, place);
      return rescuers.map(({ rescuer_id, display_name, radius_km, ...rest }) => ({
        ...rest,
        id: rescuer_id,
        name: display_name ?? t('dash-admin:rescue.rescuer'),
        name_bn: display_name ?? t('dash-admin:rescue.rescuer'),
        radius_km: Number(radius_km),
      }));
    },
    [isLive, supabase, t]
  );

  const choose = async (caseId: string, rescuerId: string) => {
    try {
      await act({ caseId, rescuerId });
    } catch {
      return { success: false, error: t('dash-admin:rescue.failed') };
    }
    showToast({ type: 'success', message: t('dash-admin:rescue.chosen') });
    state.reload();
    return { success: true };
  };

  return (
    <>
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <UrgencySelect value={urgency} onChange={setUrgency} />
        <DropdownField
          label={t('dash-admin:rescue.progress')}
          value={progress}
          onChange={setProgress}
          options={[
            { value: 'all' as const, label: t('dash-admin:rescue.anyProgress') },
            ...PROGRESS.map((value) => ({ value, label: t(`dash-admin:rescue.state.${value}`) })),
          ]}
        />
        <Button variant="secondary" className="col-span-2 sm:col-span-1" onClick={state.reload}>
          {t('dash-admin:rescue.refresh')}
        </Button>
      </div>
      <LoadGate state={state}>
        {shown.length === 0 ? (
          <EmptyState title={t(`dash-admin:rescue.${cases.length ? 'noMatch' : 'noCases'}`)} />
        ) : (
          <ul className="space-y-4">
            {shown.map((item) => {
              const { offer } = item;
              const now = caseProgress(item);
              const name = offer?.rescuer_name ?? t('dash-admin:rescue.rescuer');
              const time = (value: string | null) => value && formatDateTime(value, locale);
              return (
                <li key={item.id}>
                  <Card className="p-5">
                    <ReportSummary report={item.report}>
                      <div className="space-y-3 border-t border-stroke-subtle pt-3">
                        <Chip
                          variant="status"
                          statusType={PROGRESS_CHIP[now]}
                          label={t(`dash-admin:rescue.state.${now}`)}
                        />
                        {now === 'no_rescuer' ? (
                          <p className="break-words text-base text-content-primary">
                            {offer?.status !== 'declined'
                              ? t('dash-admin:rescue.nobody')
                              : offer.decline_reason
                                ? t('dash-admin:rescue.declinedWhy', {
                                    name,
                                    reason: offer.decline_reason,
                                  })
                                : t('dash-admin:rescue.declined', { name })}
                          </p>
                        ) : (
                          <dl className="grid gap-1 text-sm text-content-secondary sm:grid-cols-2">
                            <Fact label={t('dash-admin:rescue.rescuer')}>{offer && name}</Fact>
                            <Fact label={t('dash-admin:rescue.phone')}>{offer?.rescuer_phone}</Fact>
                            <Fact label={t('dash-admin:rescue.sentAt')}>
                              {time(offer?.created_at ?? null)}
                            </Fact>
                            <Fact label={t('dash-admin:rescue.answeredAt')}>
                              {time(offer?.responded_at ?? null)}
                            </Fact>
                            <Fact label={t('dash-admin:rescue.changedAt')}>
                              {time(item.updated_at)}
                            </Fact>
                            <Fact label={t('dash-admin:rescue.outcome')}>
                              {item.outcome && t(`dash-work:rescuer.outcome.${item.outcome}`)}
                            </Fact>
                          </dl>
                        )}
                        {(now === 'no_rescuer' || now === 'waiting') && (
                          <Button
                            variant={now === 'waiting' ? 'secondary' : 'primary'}
                            onClick={() => setChoosing(item)}
                          >
                            {t(`dash-admin:rescue.${offer ? 'chooseOther' : 'choose'}`)}
                          </Button>
                        )}
                      </div>
                    </ReportSummary>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </LoadGate>
      {choosing && (
        <AssignRescuerModal
          isOpen
          onClose={() => setChoosing(null)}
          caseId={choosing.id}
          reportSpecies={choosing.report.species}
          reportArea={choosing.report.area_text ?? undefined}
          lat={choosing.report.lat ?? undefined}
          lng={choosing.report.lng ?? undefined}
          onAssign={choose}
          onFindNearby={findNearby}
        />
      )}
    </>
  );
}
