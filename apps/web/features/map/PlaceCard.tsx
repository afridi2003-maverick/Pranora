'use client';

import React from 'react';
import Link from 'next/link';
import { formatCurrency, formatDistance, formatNumber, useLocale } from '@pranora/i18n';
import { buildDirectionsUrl, buildTelUrl, type NearbyClinicResult } from '@pranora/api';
import { CalendarCheck, Navigation, Phone, ShoppingBag, Star } from '@pranora/ui';
import { localAddress, localName } from './localName';
import { layerOf, placeLinks } from './placeKinds';

interface PlaceCardProps {
  place: NearbyClinicResult;
  isSelected: boolean;
  emergency: boolean;
  onSelect: () => void;
  onHover: (isOver: boolean) => void;
}

const BUTTON =
  'inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-pill px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus';
const FILLED = `${BUTTON} bg-green-600 text-white hover:bg-green-700`;
const OUTLINED = `${BUTTON} border border-stroke-medium text-accent hover:bg-app-tinted`;

export function PlaceCard({ place, isSelected, emergency, onSelect, onHover }: PlaceCardProps) {
  const { t, locale } = useLocale();
  const name = localName(place, locale);
  const address = localAddress(place, locale);
  const links = placeLinks(place, name);
  const isVet = layerOf(place) === 'vet';

  const facts = [
    place.feeFrom !== null && t('map:card.fee', { fee: formatCurrency(place.feeFrom, locale) }),
    place.delivery &&
      t('map:card.delivery', { fee: formatCurrency(place.delivery.feeFrom, locale) }),
    place.offersHomeVisit && t('map:clinic.homeVisit'),
    place.isGovernment && t('map:clinic.govt'),
    isVet && place.hasEmergency && t('map:clinic.emergency'),
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <li
      id={`place-${place.locationId}`}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={`rounded-card border bg-app-card p-4 ${
        isSelected ? 'border-stroke-active ring-2 ring-stroke-active' : 'border-stroke-subtle'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={isSelected}
        aria-label={t('map:card.showOnMap', { name })}
        className="block w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="text-lg font-bold leading-snug text-content-primary">{name}</span>
          <span className="shrink-0 pt-0.5 text-base font-semibold text-accent">
            {formatDistance(place.distanceM, locale)}
          </span>
        </span>
        {address && <span className="mt-1 block text-base text-content-secondary">{address}</span>}
        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
          <span
            className={
              place.isOpenNow || place.is24h
                ? 'font-semibold text-accent'
                : 'text-content-secondary'
            }
          >
            {place.is24h
              ? t('map:clinic.open247')
              : place.isOpenNow
                ? t('map:filters.openNow')
                : t('map:card.closedNow')}
          </span>
          {place.ratingCount > 0 && (
            <span className="inline-flex items-center gap-1 text-content-primary">
              <Star className="h-4 w-4 fill-current text-star" aria-hidden="true" />
              {t('map:card.rating', {
                rating: formatNumber(place.ratingAvg, locale, { maximumFractionDigits: 1 }),
                count: formatNumber(place.ratingCount, locale),
              })}
            </span>
          )}
          {facts.map((fact) => (
            <span key={fact} className="text-content-secondary">
              {fact}
            </span>
          ))}
        </span>
      </button>

      {emergency && place.phone && (
        <a
          href={buildTelUrl(place.phone)}
          className="mt-3 flex min-h-[56px] items-center justify-center gap-2 rounded-pill bg-emergency-600 px-4 text-lg font-bold text-white hover:bg-emergency-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
        >
          <Phone className="h-6 w-6" aria-hidden="true" />
          {t('map:emergency.call')}
        </a>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {!emergency && links.action && (
          <Link href={`/${locale}${links.action.href}`} className={FILLED}>
            {links.action.label === 'order' ? (
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            ) : (
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            )}
            {t(`map:card.${links.action.label}`)}
          </Link>
        )}
        {!emergency && place.phone && (
          <a href={buildTelUrl(place.phone)} className={OUTLINED}>
            <Phone className="h-5 w-5" aria-hidden="true" />
            {t('map:card.call')}
          </a>
        )}
        <a
          href={buildDirectionsUrl(place.lat, place.lng)}
          target="_blank"
          rel="noopener noreferrer"
          className={OUTLINED}
        >
          <Navigation className="h-5 w-5" aria-hidden="true" />
          {t('map:card.directions')}
        </a>
        {links.detail && layerOf(place) !== 'shop' && (
          <Link
            href={`/${locale}${links.detail}`}
            aria-label={t('map:card.detailOf', { name })}
            className={`${BUTTON} text-accent underline`}
          >
            {t('map:card.detail')}
          </Link>
        )}
      </div>
    </li>
  );
}
