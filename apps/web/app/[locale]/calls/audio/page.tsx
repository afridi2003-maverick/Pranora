import React from 'react';
import { AudioCallRoom } from '@/features/calls';

export default function AudioCallPage() {
  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        <AudioCallRoom />
      </main>
    </div>
  );
}
