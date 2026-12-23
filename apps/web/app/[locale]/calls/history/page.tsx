import React from 'react';
import { CallHistoryList } from '@/features/calls';

export default function CallHistoryPage() {
  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
        <CallHistoryList />
      </main>
    </div>
  );
}
