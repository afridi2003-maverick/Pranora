import React from 'react';
import { RescueReviewQueue } from '@/features/shelter';

export default function RescueReviewQueuePage() {
  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <RescueReviewQueue />
      </main>
    </div>
  );
}
