'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveDeliveryPlace } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { SignUpForm } from '../auth/SignUpForm';
import { useSession } from '../../hooks/useSession';
import { safeNextPath } from '../../lib/safeNextPath';
import { AddressFields, missingPlace, type DeliveryPlace } from './DeliveryDetails';

/** One sign up for shoppers: the account and where their orders go. */
export function ShopSignUp() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { isAuthenticated, isLive, supabase, user } = useSession();
  const [place, setPlace] = useState<DeliveryPlace>({ divisionId: null, districtId: null, home: '' });
  const [next, setNext] = useState(`/${locale}/shop`);
  const isLeaving = useRef(false);

  useEffect(() => {
    setNext(safeNextPath(new URLSearchParams(window.location.search).get('next'), `/${locale}/shop`));
  }, [locale]);

  useEffect(() => {
    if (!isAuthenticated || !user || isLeaving.current) return;
    isLeaving.current = true;
    const leave = async () => {
      // Empty for somebody who was signed in already
      if (isLive && place.districtId) {
        try {
          await saveDeliveryPlace(supabase, user.id, place);
        } catch (err) {
          // The account is open; the checkout asks for the address again
          console.error('Could not save the address', err);
        }
      }
      router.replace(safeNextPath(new URLSearchParams(window.location.search).get('next'), `/${locale}/shop`));
    };
    void leave();
  }, [isAuthenticated, user, isLive, supabase, place, locale, router]);

  return (
    <SignUpForm
      title={t('services:shop.signup.title')}
      subtitle={t('services:shop.signup.text')}
      next={next}
      after={<AddressFields value={place} onChange={setPlace} />}
      checkExtra={() => {
        const problem = missingPlace(place);
        return problem && t(problem);
      }}
    />
  );
}
