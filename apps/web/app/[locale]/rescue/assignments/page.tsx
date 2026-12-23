'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { RescuerDashboard } from '../../../../features/dashboard-rescuer';

export default function RescuerAssignmentsPage() {
  const { t } = useLocale();
  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold">{t('dash-work:rescuer.title')}</h1>
        <RescuerDashboard />
      </main>
    </div>
  );
}
