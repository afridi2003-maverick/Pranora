'use client';

import React from 'react';
import { AlertCircle, Card, PawPrint } from '@pranora/ui';
import { HomeLink } from './HomeLink';

interface AuthCardProps {
  title: string;
  subtitle: string;
  error: string | null;
  /** Why the visitor was sent here. */
  notice?: string;
  children: React.ReactNode;
}

/** Page frame shared by login, sign up and the OTP step. */
export function AuthCard({ title, subtitle, error, notice, children }: AuthCardProps) {
  return (
    <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        <HomeLink />
        <div className="text-center">
          <span className="text-4xl mb-2 inline-block" aria-hidden="true">
            <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-accent">{title}</h1>
          <p className="text-sm text-content-secondary mt-1">{subtitle}</p>
        </div>

        <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-stroke-subtle">
          {notice && !error && (
            <p role="status" className="p-3 mb-5 text-sm text-content-primary bg-app-tinted rounded-lg">
              {notice}
            </p>
          )}
          {error && (
            <div
              role="alert"
              className="p-3 mb-5 text-sm text-danger bg-danger-soft rounded-lg border border-danger-line flex items-start gap-2"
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
