import { useEffect, useState } from 'react';
import { GUEST_ORDER_MESSAGES, GuestOrderError, checkGuestOrderCode, sendGuestOrderCode } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import type { GuestOrderProof } from '@pranora/validation';
import { apiBaseUrl } from './auth-api';

const RESEND_SECONDS = 60;
const NO_PROOF: GuestOrderProof = { email: '', code: '', token: '' };

/** Sends and checks the emailed code of an order without an account. */
export function useEmailCode() {
  const { t, locale } = useLocale();
  const [proof, setProof] = useState(NO_PROOF);
  const [wait, setWait] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  /** True when it worked. The reason is in `problem` when it did not. */
  const attempt = async (work: () => Promise<void>) => {
    setProblem(null);
    setIsBusy(true);
    try {
      await work();
      return true;
    } catch (err) {
      setProblem(t(GUEST_ORDER_MESSAGES[err instanceof GuestOrderError ? err.code : 'failed']));
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const send = () =>
    attempt(async () => {
      const token = await sendGuestOrderCode(proof.email, locale, apiBaseUrl());
      setProof({ ...proof, code: '', token });
      setWait(RESEND_SECONDS);
    });

  const check = () => attempt(() => checkGuestOrderCode(proof, apiBaseUrl()));

  return { proof, setProof, wait, isBusy, problem, setProblem, send, check };
}
