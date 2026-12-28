import React from 'react';
import { Redirect } from 'expo-router';
import { useSession } from '../hooks/useSession';

/**
 * Shows a sample-only screen when no Supabase project is set up. Otherwise it moves on to
 * `liveHref`, the real screen for the same job.
 */
export function DemoOnly({ liveHref, children }: { liveHref: string; children: React.ReactNode }) {
  const { supabase } = useSession();
  return supabase ? <Redirect href={liveHref as never} /> : <>{children}</>;
}
