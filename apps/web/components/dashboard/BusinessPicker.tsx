'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { listBusinessesFor, type ProviderRow } from '@pranora/api';
import { SelectField } from '../../features/provider/SelectField';
import { useLiveData } from '../../hooks/useLiveData';
import { readBusinessChoice, saveBusinessChoice, type BusinessKind } from '../../lib/businessChoice';

/** Lets someone with several businesses choose one. A new choice loads the page inside again. */
export function BusinessPicker({
  kind,
  children,
}: {
  kind: BusinessKind;
  children: React.ReactNode;
}) {
  const { t, isBangla } = useLocale();
  const [chosen, setChosen] = useState(() => readBusinessChoice(kind));
  const [businesses] = useLiveData<ProviderRow[]>((client) => listBusinessesFor(client, kind), {
    empty: [],
    sample: [],
  });
  const current = businesses.find((b) => b.id === chosen) ?? businesses[0];

  return (
    <>
      {current && businesses.length > 1 && (
        <div className="sm:max-w-sm print:hidden">
          <SelectField
            label={t('dash-work:common.business')}
            value={current.id}
            options={businesses.map((b) => ({
              value: b.id,
              label: (isBangla && b.name_bn) || b.name_en,
            }))}
            onChange={(id) => {
              saveBusinessChoice(kind, id);
              setChosen(id);
            }}
          />
        </div>
      )}
      <React.Fragment key={chosen ?? 'first'}>{children}</React.Fragment>
    </>
  );
}
