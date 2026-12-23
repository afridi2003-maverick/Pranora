import React from 'react';
import { ShelterDashboard } from '@/features/shelter';

export default function ShelterDashboardPage() {
  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <ShelterDashboard />
      </main>
    </div>
  );
}
