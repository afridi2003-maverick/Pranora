'use client';

import React from 'react';
import { AlertCircle, Card } from '@pranora/ui';

interface AuthCardProps {
  title: string;
  subtitle: string;
  error: string | null;
  children: React.ReactNode;
}

/** Page frame shared by login, sign up and the OTP step. */
export function AuthCard({ title, subtitle, error, children }: AuthCardProps) {
  return (
    <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <span className="text-4xl mb-2 inline-block" aria-hidden="true">
            🐾
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-800 dark:text-lime-400">{title}</h1>
          <p className="text-sm text-content-secondary mt-1">{subtitle}</p>
        </div>

        <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-stroke-subtle">
          {error && (
            <div
              role="alert"
              className="p-3 mb-5 text-sm text-red-700 bg-red-50 dark:bg-red-900/30 dark:text-red-200 rounded-lg border border-red-200 dark:border-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {children}
        </Card>
      </div>
    </main>
  );
}
