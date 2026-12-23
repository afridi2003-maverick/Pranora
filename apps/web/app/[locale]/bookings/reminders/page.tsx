import React from 'react';
import { BookingRemindersCard } from '@/features/booking';

export default function BookingRemindersPage() {
  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        <BookingRemindersCard />
      </main>
    </div>
  );
}
