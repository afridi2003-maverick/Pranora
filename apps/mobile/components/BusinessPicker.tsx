import React, { useState } from 'react';
import { View } from 'react-native';
import { listBusinessesFor, type ProviderRow } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { useLiveData } from '../hooks/useLiveData';
import { readBusinessChoice, saveBusinessChoice, type BusinessKind } from '../lib/businessChoice';
import { useTheme } from '../theme/ThemeProvider';
import { PickField } from './PickField';

interface Businesses {
  list: ProviderRow[];
  chosen: string | null;
}
const NONE: Businesses = { list: [], chosen: null };

/** Lets someone with several clinics or shops choose one. A new choice loads the page inside again. */
export function BusinessPicker({
  kind,
  children,
}: {
  kind: BusinessKind;
  children: React.ReactNode;
}) {
  const { t, isBangla } = useLocale();
  const { colors } = useTheme();
  const [picked, setPicked] = useState<string | null>(null);
  const [{ list, chosen }] = useLiveData<Businesses>(
    async (client) => ({
      list: await listBusinessesFor(client, kind),
      chosen: await readBusinessChoice(kind),
    }),
    { empty: NONE, sample: NONE }
  );
  const current = list.find(({ id }) => id === (picked ?? chosen)) ?? list[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {current && list.length > 1 && (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <PickField
            label={t('dash-work:common.business')}
            value={current.id}
            options={list.map((b) => ({ id: b.id, label: (isBangla && b.name_bn) || b.name_en }))}
            onChange={(id) => {
              saveBusinessChoice(kind, id);
              setPicked(id);
            }}
          />
        </View>
      )}
      <React.Fragment key={picked ?? 'first'}>{children}</React.Fragment>
    </View>
  );
}
