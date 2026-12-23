import React from 'react';
import { OnlineConsultBooking } from '@/features/services';

export default function OnlineConsultPage() {
  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
        <OnlineConsultBooking />
      </main>
    </div>
  );
}
