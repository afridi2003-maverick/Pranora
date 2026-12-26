'use client';

import React, { useState } from 'react';
import { toBanglaDigits, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Phone, Video } from '@pranora/ui';
import {
  getCallHistory,
  sampleCallHistory,
  type CallHistoryItem,
  type CallType,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';

function formatDuration(seconds: number | undefined, locale: 'bn' | 'en'): string {
  if (!seconds) return locale === 'bn' ? '০০:০০' : '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const time = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return locale === 'bn' ? toBanglaDigits(time) : time;
}

export function CallHistoryList() {
  const { t, locale } = useLocale();
  const isBangla = locale === 'bn';

  const [filterType, setFilterType] = useState<'all' | CallType>('all');
  const query = { call_type: filterType === 'all' ? undefined : filterType, limit: 20, offset: 0 };
  const [items, , loadState] = useLiveData<CallHistoryItem[]>(
    (client) => getCallHistory(client, query),
    { empty: [], sample: () => sampleCallHistory(query), deps: [filterType] }
  );

  const statusChipType = (status: CallHistoryItem['status']) => {
    if (status === 'ended') return 'completed';
    if (status === 'missed' || status === 'declined') return 'emergency';
    if (status === 'active') return 'confirmed';
    return 'pending';
  };

  const statusText = (status: CallHistoryItem['status']) => {
    switch (status) {
      case 'ended':
        return isBangla ? 'সম্পন্ন' : 'Completed';
      case 'missed':
        return isBangla ? 'মিসড' : 'Missed';
      case 'declined':
        return isBangla ? 'প্রত্যাখ্যাত' : 'Declined';
      case 'active':
        return isBangla ? 'সক্রিয়' : 'Active';
      default:
        return isBangla ? 'অপেক্ষামান' : 'Pending';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">
            {isBangla ? 'কল ইতিহাস' : 'Call History'}
          </h1>
          <p className="text-sm text-content-secondary">
            {isBangla ? 'আপনার গত পরামর্শসমূহ' : 'Your past consultations'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={filterType === 'all' ? 'primary' : 'ghost'}
            onClick={() => setFilterType('all')}
          >
            {isBangla ? 'সব' : 'All'}
          </Button>
          <Button
            variant={filterType === 'audio' ? 'primary' : 'ghost'}
            onClick={() => setFilterType('audio')}
          >
            {isBangla ? 'অডিও' : 'Audio'}
          </Button>
          <Button
            variant={filterType === 'video' ? 'primary' : 'ghost'}
            onClick={() => setFilterType('video')}
          >
            {isBangla ? 'ভিডিও' : 'Video'}
          </Button>
        </div>
      </div>

      <LoadGate state={loadState}>
        {items.length === 0 ? (
          <Card className="p-8 text-center space-y-2">
            <p className="text-base font-medium text-content-primary">
              {isBangla ? 'এখনো কোনো কল ইতিহাস নেই' : 'No call history yet'}
            </p>
            <p className="text-sm text-content-secondary">
              {isBangla
                ? 'পশু চিকিৎসকদের সাথে আপনার অডিও ও ভিডিও পরামর্শ এখানে দেখাবে।'
                : 'Your audio and video consultations with vets will appear here.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              return (
                <Card
                  key={item.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-app-tinted flex items-center justify-center text-xl">
                      {item.callType === 'video' ? (
                        <Video className="h-5 w-5 text-accent" aria-hidden="true" />
                      ) : (
                        <Phone className="h-5 w-5 text-accent" aria-hidden="true" />
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-content-primary">
                        {(isBangla ? item.otherNameBn : item.otherNameEn) ||
                          item.otherParticipantName ||
                          t('booking:consult.callName')}
                      </p>
                      <p className="text-xs text-content-secondary">
                        {item.callType === 'video'
                          ? isBangla
                            ? 'ভিডিও কল'
                            : 'Video Call'
                          : isBangla
                            ? 'অডিও কল'
                            : 'Audio Call'}{' '}
                        •{' '}
                        {new Date(item.createdAt).toLocaleDateString(isBangla ? 'bn-BD' : 'en-US')}
                        {item.durationSeconds ? ` • ${formatDuration(item.durationSeconds, locale)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <Chip
                      variant="status"
                      statusType={statusChipType(item.status)}
                      label={statusText(item.status)}
                    />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </LoadGate>
    </div>
  );
}
