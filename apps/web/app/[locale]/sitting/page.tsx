import React from 'react';
import { SittingList } from '@/features/sitting/SittingList';

export default function SittingPage() {
  return (
    <main className="min-h-screen bg-app-bg py-6">
      <SittingList />
    </main>
  );
}
