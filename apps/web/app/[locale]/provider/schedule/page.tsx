import React from 'react';
import { VetScheduleManager } from '@/features/provider';

export default function VetSchedulePage() {
  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <VetScheduleManager />
      </main>
    </div>
  );
}
