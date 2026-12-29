import React, { useState } from 'react';
import { Image, Linking, View } from 'react-native';
import { getReportSightings, shareSightingContact, type LostFoundSightingRow } from '@pranora/api';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { Btn, Card, Notice, Txt } from '../payments/kit';

/** What others saw of the animal in this lost or found report. Only its reporter gets any rows. */
export function ReportSightings({ reportId }: { reportId: string }) {
  const { t, locale } = useLocale();
  const [sightings, state] = useLiveData<LostFoundSightingRow[]>(
    (client) => getReportSightings(client, reportId),
    { empty: [], sample: [], deps: [reportId] }
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const share = async (id: string) => {
    setBusy(true);
    const { error } = await state.save(
      async (client) => {
        await shareSightingContact(client, id);
      },
      () => t('rescue:sightings.failed')
    );
    setNotice(error ?? null);
    setBusy(false);
  };

  return (
    <View style={{ gap: 12, paddingVertical: 16 }}>
      <Txt size={16} bold>
        {t('rescue:sightings.title')}
      </Txt>
      <Notice text={notice} />
      <LoadGate state={state}>
        {sightings.length === 0 && <Txt>{t('rescue:sightings.empty')}</Txt>}
        {sightings.map((sighting) => (
          <Card key={sighting.id}>
            <Txt size={15}>{sighting.message}</Txt>
            {sighting.location_text && (
              <Txt tone="textSecondary">{t('rescue:sightings.place', { place: sighting.location_text })}</Txt>
            )}
            <Txt tone="textSecondary">{formatDateTime(sighting.created_at, locale)}</Txt>
            {!!sighting.photos?.length && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {sighting.photos.map((uri, index) => (
                  <Image
                    key={uri}
                    source={{ uri }}
                    accessibilityLabel={t('rescue:sightings.photo', { number: formatNumber(index + 1, locale) })}
                    style={{ width: 96, height: 96, borderRadius: 12 }}
                  />
                ))}
              </View>
            )}
            {sighting.contact_phone ? (
              <Btn
                label={t('rescue:sightings.call', { phone: sighting.contact_phone })}
                onPress={() => void Linking.openURL(`tel:${sighting.contact_phone}`)}
              />
            ) : (
              <Txt tone="textSecondary">{t('rescue:sightings.noPhone')}</Txt>
            )}
            {sighting.contact_shared ? (
              <Txt bold>{t('rescue:sightings.shared')}</Txt>
            ) : (
              <>
                <Btn
                  kind="secondary"
                  label={t('rescue:sightings.share')}
                  disabled={busy}
                  onPress={() => void share(sighting.id)}
                />
                <Txt tone="textSecondary">{t('rescue:sightings.shareText')}</Txt>
              </>
            )}
          </Card>
        ))}
      </LoadGate>
    </View>
  );
}
