import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { getMyServiceJobs } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { useLiveData } from '../../hooks/useLiveData';
import { Btn } from '../payments/kit';

/** The way to a sitter's or trainer's own bookings. Other people do not see it. */
export function WorkerJobsButton() {
  const { t } = useLocale();
  const router = useRouter();
  const [isWorker] = useLiveData<boolean>(async (client) => (await getMyServiceJobs(client)).isWorker, {
    empty: false,
    sample: false,
  });
  if (!isWorker) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <Btn
        kind="secondary"
        label={t('sitting:jobs.link')}
        onPress={() => router.navigate('/sitting/jobs' as never)}
      />
    </View>
  );
}
