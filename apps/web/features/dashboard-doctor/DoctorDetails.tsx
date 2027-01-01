'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { FilterTabs, PageHeading } from '../../components/dashboard';
import { useSession } from '../../hooks/useSession';
import { ClinicDoctors } from './ClinicDoctors';
import { ClinicSetup } from './ClinicSetup';
import { DoctorProfile } from './DoctorProfile';

const SECTIONS = { profile: DoctorProfile, clinic: ClinicSetup, doctors: ClinicDoctors };
type Section = keyof typeof SECTIONS;
const NAMES = Object.keys(SECTIONS) as Section[];

/** Everything about the doctor in one place: their own details, their clinic and who works there. */
export function DoctorDetails() {
  const { t } = useLocale();
  const { roles } = useSession();
  // A clinic can be registered by someone who is no vet, and has no details of their own here
  const isVet = roles.some((r) => r.role === 'vet' && r.status === 'verified');
  const [section, setSection] = useState<Section>(() => {
    const asked = new URLSearchParams(window.location.search).get('section');
    return NAMES.find((name) => name === asked) ?? (isVet ? 'profile' : 'clinic');
  });
  const Current = SECTIONS[section];

  return (
    <>
      <PageHeading
        title={t('dash-work:doctor.details.title')}
        text={t('dash-work:doctor.details.text')}
      />
      <FilterTabs
        label={t('dash-work:doctor.details.sections')}
        value={section}
        onChange={setSection}
        options={NAMES.map((value) => ({ value, label: t(`dash-work:doctor.details.${value}`) }))}
      />
      <Current inDetails />
    </>
  );
}
