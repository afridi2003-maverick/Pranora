'use client';

import { useSession } from '../../hooks/useSession';

type RescueAction = { reportId: string; accept: boolean } | { caseId: string; rescuerId: string };

/** Sends an admin's decision to the server, and tells whether a rescuer was asked. */
export function useRescueAction(): (action: RescueAction) => Promise<{ sent: boolean }> {
  const { authFetch } = useSession();
  return async (action) => {
    const res = await authFetch('/api/admin/rescue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    });
    if (!res.ok) throw new Error(`The rescue change answered ${res.status}`);
    return res.json();
  };
}
