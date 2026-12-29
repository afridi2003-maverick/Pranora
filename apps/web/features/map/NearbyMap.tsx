'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  MAP_LAYERS,
  NO_PLACE_FILTERS,
  buildMapQuery,
  countPlaceFilters,
  parseMapQuery,
  searchAreas,
  type MapQuery,
} from '@pranora/api';
import {
  Button,
  ChevronDown,
  ChevronUp,
  Chip,
  LifeBuoy,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  SearchBar,
  Siren,
  Skeleton,
  SlidersHorizontal,
  X,
} from '@pranora/ui';
import { DHAKA_CENTER, getCurrentCoords } from '../../lib/geolocation';
import { AreaPicker } from './AreaPicker';
import { localName } from './localName';
import { MapFilters } from './MapFilters';
import { PlaceCard } from './PlaceCard';
import { LAYER_ICONS } from './placeKinds';
import { registerTileCache } from './registerTileCache';
import type { Coords } from './useMapLibre';
import { usePlaces, useResponders } from './usePlaces';

// MapLibre needs a browser
const PlacesMap = dynamic(() => import('./PlacesMap'), { ssr: false });

/** Where the search starts. `default` means the person has not told us yet. */
interface Origin {
  coords: Coords;
  from: 'default' | 'gps' | 'area' | 'map';
  name?: string;
}

/** Height of the list on a phone. On a wide screen it always stands beside the map. */
type Sheet = 'low' | 'half' | 'full';
const SHEET_HEIGHT: Record<Sheet, string> = { low: 'h-16', half: 'h-1/2', full: 'h-full' };
const MAP_BOTTOM: Record<Sheet, string> = {
  low: 'bottom-16',
  half: 'bottom-1/2',
  full: 'bottom-1/2',
};

const ICON_BUTTON =
  'grid h-12 w-12 shrink-0 place-items-center rounded-full text-content-primary hover:bg-app-tinted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus';

export function NearbyMap() {
  const { t, locale } = useLocale();
  const address = useSearchParams()?.toString();
  const [query, setQuery] = useState<MapQuery | null>(null);
  const [origin, setOrigin] = useState<Origin>({ coords: DHAKA_CENTER, from: 'default' });
  const [locating, setLocating] = useState(false);
  const [locationMissing, setLocationMissing] = useState(false);
  const [text, setText] = useState('');
  const [open, setOpen] = useState<'filters' | 'area' | null>(null);
  const [sheet, setSheet] = useState<Sheet>('half');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ place: Coords } | null>(null);
  const [movedTo, setMovedTo] = useState<Coords | null>(null);
  const [you, setYou] = useState<Coords | null>(null);
  const [showResponders, setShowResponders] = useState(false);
  const [responderId, setResponderId] = useState<string | null>(null);

  const { status, result, retry } = usePlaces(query, origin.coords);
  const responders = useResponders(showResponders, origin.coords, result.radiusKm);
  const responder = responders.find((r) => r.rescuer_id === responderId);

  // The address holds the layer and the filters, so a link can be shared
  useEffect(() => {
    const asked = parseMapQuery(window.location.search);
    setQuery((old) => (old && buildMapQuery(old) === buildMapQuery(asked) ? old : asked));
    // On a phone the call buttons come before the map in an emergency
    if (asked.emergency) setSheet('full');
  }, [address]);
  useEffect(() => {
    void registerTileCache();
  }, []);
  useEffect(() => {
    if (!query) return;
    // With null, Next.js notices the new address
    window.history.replaceState(null, '', window.location.pathname + buildMapQuery(query));
  }, [query]);

  const moveTo = useCallback((next: Origin) => {
    setOrigin(next);
    setMovedTo(null);
    setSelectedId(null);
    setOpen(null);
    setText('');
  }, []);

  // A slow GPS answer must not undo an area chosen in the meantime
  const lastRequest = useRef(0);
  const goTo = (next: Origin) => {
    lastRequest.current += 1;
    setLocating(false);
    setLocationMissing(false);
    moveTo(next);
  };
  const locate = useCallback(async () => {
    const request = ++lastRequest.current;
    setLocating(true);
    const coords = await getCurrentCoords(10_000);
    if (request !== lastRequest.current) return;
    setLocating(false);
    setLocationMissing(!coords);
    if (!coords) return;
    setYou(coords);
    moveTo({ coords, from: 'gps' });
  }, [moveTo]);
  useEffect(() => {
    void locate();
  }, [locate]);

  const words = text.trim().toLowerCase();
  const areas = useMemo(() => searchAreas(words).slice(0, 5), [words]);
  const places = useMemo(
    () =>
      result.places.filter((place) =>
        [place.nameBn, place.nameEn, place.addressBn, place.addressEn].some((value) =>
          (value ?? '').toLowerCase().includes(words)
        )
      ),
    [result.places, words]
  );

  const change = (next: Partial<MapQuery>) => {
    setQuery((old) => old && { ...old, ...next });
    setSelectedId(null);
  };
  const selectFromMap = (id: string) => {
    setSelectedId(id);
    setResponderId(null);
    setSheet((old) => (old === 'low' ? 'half' : old));
  };
  // After the list has its new height
  useEffect(() => {
    if (!selectedId) return;
    document.getElementById(`place-${selectedId}`)?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  const emergency = query?.emergency ?? false;
  const layer = query?.layer ?? 'vet';
  const filters = query?.filters ?? NO_PLACE_FILTERS;
  const filterCount = countPlaceFilters(filters);
  const km = formatNumber(result.radiusKm, locale);
  const originName =
    origin.from === 'gps'
      ? t('map:origin.gps')
      : origin.from === 'map'
        ? t('map:origin.map')
        : (origin.name ?? t('map:origin.default'));

  const isGuess = origin.from === 'default' && (locating || locationMissing);

  const summary =
    status === 'loading'
      ? t('map:list.loading')
      : status === 'saved'
        ? t('map:list.saved')
        : t(emergency ? 'map:list.countEmergency' : `map:list.count.${layer}`, {
            km,
            count: formatNumber(places.length, locale),
          });

  return (
    <main className="flex h-[calc(100dvh-10.5rem-var(--frame-height,0rem))] min-h-[520px] flex-col md:h-[calc(100dvh-6.5rem-var(--frame-height,0rem))]">
      {emergency ? (
        <div className="flex items-center gap-3 bg-emergency-600 px-4 py-2 text-white">
          <Siren className="h-7 w-7 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold leading-tight">{t('map:emergency.mode')}</h1>
            <p className="text-sm">{t('map:emergency.modeDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => change({ emergency: false })}
            className="inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-pill border border-white px-4 text-base font-semibold hover:bg-emergency-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            {t('map:emergency.exit')}
          </button>
        </div>
      ) : (
        <h1 className="sr-only">{t('map:pageTitle')}</h1>
      )}

      <div className="space-y-2 border-b border-stroke-subtle bg-app-card px-3 py-2 xl:flex xl:items-center xl:gap-3 xl:space-y-0 xl:px-4">
        <div className="flex items-center gap-2 xl:w-[40%] xl:shrink-0">
          <div className="relative min-w-0 flex-1">
            <SearchBar
              value={text}
              onChange={(e) => setText(e.target.value)}
              onClear={() => setText('')}
              aria-label={t('map:searchLabel')}
              placeholder={t('map:searchPlaceholder')}
            />
            {areas.length > 0 && (
              <ul
                aria-label={t('map:areas')}
                className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-card border border-stroke-medium bg-app-card shadow-3"
              >
                {areas.map((area) => (
                  <li key={`${area.type}-${area.id}`}>
                    <button
                      type="button"
                      onClick={() =>
                        goTo({
                          coords: { lat: area.lat, lng: area.lng },
                          from: 'area',
                          name: localName(area, locale),
                        })
                      }
                      className="flex min-h-[48px] w-full items-center gap-3 px-4 py-2 text-left text-base hover:bg-app-tinted focus-visible:bg-app-tinted focus-visible:outline-none"
                    >
                      <MapPin className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                      <span>
                        <span className="font-semibold text-content-primary">
                          {localName(area, locale)}
                        </span>{' '}
                        <span className="text-content-secondary">
                          {locale === 'bn' ? area.parentNameBn : area.parentNameEn}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!emergency && (
            <>
              <button
                type="button"
                onClick={() => setOpen('filters')}
                aria-label={
                  filterCount > 0
                    ? t('map:filters.openWithCount', { count: formatNumber(filterCount, locale) })
                    : t('map:filters.title')
                }
                className={`${ICON_BUTTON} relative border border-stroke-medium`}
              >
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                {filterCount > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-green-600 text-sm font-bold text-white">
                    {formatNumber(filterCount, locale)}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  change({ emergency: true });
                  setSheet('full');
                }}
                className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-pill bg-emergency-600 px-4 text-base font-bold text-white hover:bg-emergency-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
              >
                <Siren className="h-5 w-5" aria-hidden="true" />
                <span className="sr-only md:not-sr-only">{t('map:filters.emergency')}</span>
              </button>
            </>
          )}
        </div>
        {!emergency && (
          <div
            role="group"
            aria-label={t('map:layers.label')}
            className="-mx-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] xl:mx-0 xl:px-1"
          >
            {MAP_LAYERS.map((id) => {
              const Icon = LAYER_ICONS[id];
              return (
                <Chip
                  key={id}
                  label={t(`map:layers.${id}`)}
                  icon={<Icon className="h-4 w-4" aria-hidden="true" />}
                  isSelected={id === layer}
                  // Vet filters such as the fee mean nothing for a shop or a shelter
                  onSelect={() =>
                    change({
                      layer: id,
                      filters: {
                        ...NO_PLACE_FILTERS,
                        openNow: filters.openNow,
                        radiusKm: filters.radiusKm,
                      },
                    })
                  }
                  className="shrink-0"
                />
              );
            })}
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1 md:flex">
        <section
          aria-label={t('map:list.label')}
          className={`absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-2xl border-t border-stroke-medium bg-app-bg shadow-3 md:static md:h-full md:w-2/5 md:rounded-none md:border-r md:border-t-0 md:shadow-none ${SHEET_HEIGHT[sheet]}`}
        >
          <div className="flex min-h-[4rem] items-center gap-1 px-4 py-1">
            <p role="status" className="min-w-0 flex-1 text-base font-semibold text-content-primary">
              {summary}
            </p>
            {sheet !== 'low' && (
              <button
                type="button"
                aria-label={t('map:list.smaller')}
                onClick={() => setSheet(sheet === 'full' ? 'half' : 'low')}
                className={`${ICON_BUTTON} md:hidden`}
              >
                <ChevronDown className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
            {sheet !== 'full' && (
              <button
                type="button"
                aria-label={t('map:list.bigger')}
                onClick={() => setSheet(sheet === 'low' ? 'half' : 'full')}
                className={`${ICON_BUTTON} md:hidden`}
              >
                <ChevronUp className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className={`min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 pb-4 md:block md:px-4 ${
              sheet === 'low' ? 'hidden' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setOpen('area')}
              className={`flex min-h-[48px] w-full items-center gap-2 rounded-card border px-4 py-2 text-left text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus ${
                isGuess
                  ? 'border-warning-line bg-warning-soft'
                  : 'border-stroke-subtle bg-app-card hover:bg-app-tinted'
              }`}
            >
              <MapPin className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <span role="status" className="min-w-0 flex-1 text-content-primary">
                {t(
                  !isGuess
                    ? 'map:origin.from'
                    : locating
                      ? 'map:origin.locating'
                      : 'map:locationDenied',
                  { place: originName }
                )}
              </span>
              <span className="shrink-0 font-semibold text-accent">{t('map:origin.change')}</span>
            </button>
            {status === 'ready' && result.expanded && places.length > 0 && (
              <p className="hidden px-1 text-base text-content-secondary md:block">
                {t('map:list.expanded', { km })}
              </p>
            )}

            {status === 'loading' && result.places.length === 0 && (
              <div className="space-y-3" aria-hidden="true">
                <Skeleton className="h-40 w-full" />
                <Skeleton className="h-40 w-full" />
              </div>
            )}
            {status === 'error' && (
              <div role="alert" className="space-y-3 rounded-card border border-danger-line p-4">
                <p className="text-base text-danger">{t('map:list.failed')}</p>
                <Button variant="secondary" onClick={retry}>
                  {t('map:list.retry')}
                </Button>
              </div>
            )}
            {(status === 'ready' || status === 'saved') && places.length === 0 && (
              <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                <Search className="h-10 w-10 text-accent" aria-hidden="true" />
                <p className="text-lg font-bold text-content-primary">
                  {t(words ? 'map:list.noMatch' : 'map:list.empty')}
                </p>
                <p className="text-base text-content-secondary">{t('map:list.emptyHint')}</p>
                {!emergency && filterCount > 0 && (
                  <Button variant="secondary" onClick={() => change({ filters: NO_PLACE_FILTERS })}>
                    {t('map:filters.clear')}
                  </Button>
                )}
              </div>
            )}

            <ul className="space-y-3" aria-busy={status === 'loading'}>
              {places.map((place) => (
                <PlaceCard
                  key={place.locationId}
                  place={place}
                  emergency={emergency}
                  isSelected={place.locationId === selectedId}
                  onSelect={() => {
                    setSelectedId(place.locationId);
                    setFocus({ place: { lat: place.lat, lng: place.lng } });
                    setSheet('half');
                  }}
                  onHover={(isOver) => setHoveredId(isOver ? place.locationId : null)}
                />
              ))}
            </ul>

            {emergency ? (
              <Link
                href={`/${locale}/emergency`}
                className="flex min-h-[56px] items-center justify-center gap-2 rounded-card border border-danger-line bg-danger-soft px-4 text-center text-base font-semibold text-danger"
              >
                <LifeBuoy className="h-5 w-5 shrink-0" aria-hidden="true" />
                {t('map:emergency.firstAid')}
              </Link>
            ) : (
              layer === 'vet' && (
                <Link
                  href={`/${locale}/clinics/suggest`}
                  className="flex min-h-[48px] items-center justify-center gap-2 text-base font-semibold text-accent underline"
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                  {t('map:suggest.title')}
                </Link>
              )
            )}
          </div>
        </section>

        <section
          aria-label={t('map:map.title')}
          className={`absolute inset-x-0 top-0 isolate md:relative md:inset-auto md:h-full md:flex-1 ${MAP_BOTTOM[sheet]}`}
        >
          <PlacesMap
            center={origin.coords}
            you={you}
            radiusKm={result.radiusKm}
            places={places}
            responders={responders}
            selectedId={selectedId}
            hoveredId={hoveredId}
            focus={focus}
            keepView={origin.from === 'map'}
            onSelect={selectFromMap}
            onSelectResponder={setResponderId}
            onMoved={setMovedTo}
          />
          {movedTo && (
            <button
              type="button"
              onClick={() => goTo({ coords: movedTo, from: 'map' })}
              className="absolute left-1/2 top-3 z-10 inline-flex min-h-[48px] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-pill bg-green-600 px-5 text-base font-semibold text-white shadow-3 hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
              {t('map:map.searchHere')}
            </button>
          )}
          <button
            type="button"
            onClick={locate}
            disabled={locating}
            aria-label={t('map:useMyLocation')}
            className="absolute bottom-10 right-3 z-10 grid h-12 w-12 place-items-center rounded-full border border-stroke-medium bg-app-card text-accent shadow-3 hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
          >
            <LocateFixed
              className={`h-6 w-6 ${locating ? 'motion-safe:animate-pulse' : ''}`}
              aria-hidden="true"
            />
          </button>
          {responder && (
            <div className="absolute inset-x-3 bottom-3 z-20 rounded-card border border-stroke-medium bg-app-card p-4 shadow-3 md:right-auto md:w-80">
              <div className="flex items-start justify-between gap-2">
                <p className="text-lg font-bold text-content-primary">
                  {responder.display_name ?? t('map:responders.layer')}
                </p>
                <button
                  type="button"
                  aria-label={t('map:responders.close')}
                  onClick={() => setResponderId(null)}
                  className={`${ICON_BUTTON} -mr-2 -mt-2`}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-base text-content-primary">
                {responder.is_available && <>{t('map:responders.available')} · </>}
                {t('map:responders.coverage', { radius: formatNumber(responder.radius_km, locale) })}
              </p>
              <p className="mt-1 text-sm text-content-secondary">{t('map:responders.approxNote')}</p>
            </div>
          )}
        </section>
      </div>

      <MapFilters
        isOpen={open === 'filters'}
        onClose={() => setOpen(null)}
        layer={layer}
        filters={filters}
        onChange={(next) => change({ filters: next })}
        showResponders={showResponders}
        onShowResponders={setShowResponders}
      />
      <AreaPicker
        isOpen={open === 'area'}
        onClose={() => setOpen(null)}
        onPick={(coords, name) => goTo({ coords, from: 'area', name })}
        onUseMyLocation={() => {
          setOpen(null);
          void locate();
        }}
      />
    </main>
  );
}
