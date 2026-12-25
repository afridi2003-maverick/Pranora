'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  Button,
  Chip,
  SearchBar,
  EmptyState,
  Modal,
  MapPin,
  Target,
  Pencil,
  ClipboardList,
  MapIcon,
  X,
  Siren,
  Settings,
  Plus,
  Globe,
  Stethoscope,
  ShoppingBag,
  Scissors,
  Hotel,
  House,
  Ambulance,
  Ruler,
  AlertTriangle,
  Wifi,
  Search,
  Landmark,
  Hospital,
  Star,
  Truck,
  Clock,
  Phone,
  ShoppingCart,
  Calendar,
  Check,
} from '@pranora/ui';
import {
  getNearbyClinicsWithFallback,
  getNearbyShopsWithFallback,
  type NearbyClinicResult,
  buildBookingUrl,
  buildDirectionsUrl,
  buildShopDeepLink,
  buildTelUrl,
  searchAreas,
  getDivisions,
  getDistrictsByDivision,
  getUpazilasByDistrict,
  getUpazilaById,
  type AreaSearchResult,
  autoExpandRadius,
  RADIUS_TIERS_KM,
  saveNearbyCache,
  getNearbyCache,
  getNearbyRespondersWithFallback,
  type NearbyResponder,
} from '@pranora/api';
import { useSession } from '../../../hooks/useSession';
import { registerTileCache } from '../../../features/map/registerTileCache';

// MapLibre is browser-only; load the map component without SSR.
const ClinicMap = dynamic(
  () => import('../../../features/map/ClinicMap').then((m) => m.ClinicMap),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 grid place-items-center bg-app-elevated text-content-secondary text-sm font-bangla">
        …
      </div>
    ),
  }
);

const DEFAULT_DHAKA_COORDS = { lat: 23.7465, lng: 90.3752 }; // Dhanmondi

export default function WebMapPage() {
  const router = useRouter();
  const { t, isBangla, locale } = useLocale();
  const { supabase, isLive, isAuthenticated } = useSession();

  // Location state
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(DEFAULT_DHAKA_COORDS);
  const [locationPermission, setLocationPermission] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [locationName, setLocationName] = useState<string>(isBangla ? 'ধানমন্ডি, ঢাকা' : 'Dhanmondi, Dhaka');

  // Search & Filter state (MAP-3)
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterOpenNow, setFilterOpenNow] = useState<boolean>(false);
  const [filter24h, setFilter24h] = useState<boolean>(false);
  const [filterEmergency, setFilterEmergency] = useState<boolean>(false);
  const [filterHomeVisit, setFilterHomeVisit] = useState<boolean>(false);
  const [filterGovt, setFilterGovt] = useState<'all' | 'govt' | 'private'>('all');
  const [selectedSpecies, setSelectedSpecies] = useState<'all' | 'dog' | 'cat' | 'bird' | 'rabbit'>('all');
  const [maxFee, setMaxFee] = useState<number | null>(null);
  const [filterModalOpen, setFilterModalOpen] = useState<boolean>(false);

  // Radius Slider (MAP-8)
  const [radiusKm, setRadiusKm] = useState<number>(10);
  const [autoExpandNotice, setAutoExpandNotice] = useState<string | null>(null);

  // Service Layers (MAP-10)
  const [activeLayer, setActiveLayer] = useState<'all' | 'vet' | 'grooming' | 'boarding' | 'home_visit' | 'emergency' | 'shop'>('all');

  // Area Picker state (MAP-4)
  const [areaModalOpen, setAreaModalOpen] = useState<boolean>(false);
  const [selectedDivisionId, setSelectedDivisionId] = useState<number>(3); // Default Dhaka
  const [selectedDistrictId, setSelectedDistrictId] = useState<number>(18); // Default Dhaka district
  const [selectedUpazilaId, setSelectedUpazilaId] = useState<number>(1801); // Default Dhanmondi
  const [showAreaSuggestions, setShowAreaSuggestions] = useState<boolean>(false);

  const areaSuggestions = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchAreas(searchQuery);
  }, [searchQuery]);

  const handleSelectArea = (result: AreaSearchResult) => {
    setUserCoords({ lat: result.lat, lng: result.lng });
    setLocationName(isBangla ? result.nameBn : result.nameEn);
    setShowAreaSuggestions(false);
    setSearchQuery('');
  };

  const availableDivisions = useMemo(() => getDivisions(), []);
  const availableDistricts = useMemo(() => getDistrictsByDivision(selectedDivisionId), [selectedDivisionId]);
  const availableUpazilas = useMemo(() => getUpazilasByDistrict(selectedDistrictId), [selectedDistrictId]);

  const handleConfirmAreaPicker = () => {
    const upazila = getUpazilaById(selectedUpazilaId) || availableUpazilas[0];
    if (upazila) {
      setUserCoords({ lat: upazila.lat, lng: upazila.lng });
      setLocationName(isBangla ? upazila.nameBn : upazila.nameEn);
    }
    setAreaModalOpen(false);
  };

  // View state
  const [mobileView, setMobileView] = useState<'split' | 'map' | 'list'>('split');
  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(null);
  const [clinics, setClinics] = useState<NearbyClinicResult[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  // Rescue responder layer (MAP P3) — authenticated only
  const [showResponders, setShowResponders] = useState<boolean>(false);
  const [responders, setResponders] = useState<NearbyResponder[]>([]);
  const [selectedResponderId, setSelectedResponderId] = useState<string | null>(null);
  const [tilesCached, setTilesCached] = useState<boolean>(false);

  // Read URL query parameters on mount for shareable filter links (docs/app-flow.md §4)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('open') === '1') setFilterOpenNow(true);
      if (searchParams.get('open24') === '1') setFilter24h(true);
      if (searchParams.get('emergency') === '1') setFilterEmergency(true);
      if (searchParams.get('homeVisit') === '1') setFilterHomeVisit(true);
      const g = searchParams.get('govt');
      if (g === 'govt' || g === 'private') setFilterGovt(g);
      const sp = searchParams.get('species');
      if (sp === 'dog' || sp === 'cat' || sp === 'bird' || sp === 'rabbit') setSelectedSpecies(sp);
      const fee = searchParams.get('maxFee');
      if (fee && !isNaN(Number(fee))) setMaxFee(Number(fee));
    }
  }, []);

  // Sync state changes to URL query parameters without reloading
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams();
      if (filterOpenNow) searchParams.set('open', '1');
      if (filter24h) searchParams.set('open24', '1');
      if (filterEmergency) searchParams.set('emergency', '1');
      if (filterHomeVisit) searchParams.set('homeVisit', '1');
      if (filterGovt !== 'all') searchParams.set('govt', filterGovt);
      if (selectedSpecies !== 'all') searchParams.set('species', selectedSpecies);
      if (maxFee !== null) searchParams.set('maxFee', maxFee.toString());

      const queryStr = searchParams.toString();
      const newUrl = queryStr ? `${window.location.pathname}?${queryStr}` : window.location.pathname;
      window.history.replaceState(null, '', newUrl);
    }
  }, [filterOpenNow, filter24h, filterEmergency, filterHomeVisit, filterGovt, selectedSpecies, maxFee]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterOpenNow) count++;
    if (filter24h) count++;
    if (filterEmergency) count++;
    if (filterHomeVisit) count++;
    if (filterGovt !== 'all') count++;
    if (selectedSpecies !== 'all') count++;
    if (maxFee !== null) count++;
    return count;
  }, [filterOpenNow, filter24h, filterEmergency, filterHomeVisit, filterGovt, selectedSpecies, maxFee]);

  const handleResetFilters = () => {
    setFilterOpenNow(false);
    setFilter24h(false);
    setFilterEmergency(false);
    setFilterHomeVisit(false);
    setFilterGovt('all');
    setSelectedSpecies('all');
    setMaxFee(null);
    setSearchQuery('');
  };

  // Request browser geolocation on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocationPermission('granted');
          setLocationName(isBangla ? 'আমার বর্তমান অবস্থান' : 'My Current Location');
        },
        () => {
          setLocationPermission('denied');
        },
        { timeout: 8000, enableHighAccuracy: true }
      );
    }
  }, [isBangla]);

  // Fetch / compute nearby clinics
  useEffect(() => {
    let active = true;
    async function fetchClinics() {
      setLoading(true);
      setLoadFailed(false);

      // MAP-12: Offline cache check if navigator is offline
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const cached = getNearbyCache(userCoords);
        if (cached && cached.clinics.length > 0) {
          setClinics(cached.clinics);
          setIsOffline(true);
          setLoading(false);
          return;
        }
      }

      try {
        const client = isLive ? supabase : null;
        const wantsVet = activeLayer !== 'shop';
        const wantsShop = activeLayer === 'shop' || activeLayer === 'all';
        const baseParams = {
          lat: userCoords.lat,
          lng: userCoords.lng,
          radiusM: radiusKm * 1000,
          openNow: filterOpenNow,
          limit: 50,
        };
        const [vetResults, shopResults] = await Promise.all([
          wantsVet
            ? getNearbyClinicsWithFallback(
                {
                  ...baseParams,
                  emergency: filterEmergency || activeLayer === 'emergency',
                  homeVisit: filterHomeVisit || activeLayer === 'home_visit',
                  species: selectedSpecies !== 'all' ? selectedSpecies : undefined,
                  maxFee: maxFee !== null ? maxFee : undefined,
                },
                client
              )
            : Promise.resolve([]),
          wantsShop ? getNearbyShopsWithFallback(baseParams, client) : Promise.resolve([]),
        ]);
        const results = [...vetResults, ...shopResults].sort((a, b) => a.distanceM - b.distanceM);

        if (active) {
          // MAP-12: Cache results for offline resilience
          saveNearbyCache(results, userCoords, radiusKm * 1000);
          setIsOffline(false);

          if (results.length === 0) {
            // Auto-expand search radius if nothing found (MAP-8)
            const expansion = autoExpandRadius(radiusKm, 0);
            if (expansion.didExpand) {
              setRadiusKm(expansion.nextRadiusKm);
              setAutoExpandNotice(
                isBangla
                  ? `${formatNumber(radiusKm, 'bn')} কিমিতে কোনো ক্লিনিক পাওয়া যায়নি, অনুসন্ধান পরিধি বাড়িয়ে ${formatNumber(expansion.nextRadiusKm, 'bn')} কিমি করা হয়েছে`
                  : `No clinics found within ${radiusKm} km, automatically expanded search to ${expansion.nextRadiusKm} km`
              );
            }
          } else {
            setAutoExpandNotice(null);
          }

          setClinics(results);
          if (results.length > 0 && !selectedClinicId) {
            setSelectedClinicId(results[0]?.locationId ?? null);
          }
        }
      } catch (err) {
        console.error('Failed to load nearby clinics:', err);
        // MAP-12: Fallback to cached results if available
        const cached = getNearbyCache(userCoords);
        if (cached && cached.clinics.length > 0) {
          setClinics(cached.clinics);
          setIsOffline(true);
        } else if (active) {
          setClinics([]);
          setLoadFailed(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchClinics();
    return () => {
      active = false;
    };
  }, [userCoords, radiusKm, activeLayer, filterOpenNow, filterEmergency, filterHomeVisit, selectedSpecies, maxFee, isLive, supabase, isBangla]);

  // MAP-12: Online/offline event listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => {
      const cached = getNearbyCache(userCoords);
      if (cached && cached.clinics.length > 0) {
        setClinics(cached.clinics);
        setIsOffline(true);
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [userCoords]);

  // MAP P3: register the service worker that caches map tiles for offline use.
  useEffect(() => {
    let active = true;
    registerTileCache().then((ok) => {
      if (active && ok) setTilesCached(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // MAP P3: load opt-in rescue responders when the layer is on (signed-in only).
  useEffect(() => {
    if (!showResponders || !isAuthenticated) {
      setResponders([]);
      return;
    }
    let active = true;
    (async () => {
      try {
        const client = isLive ? supabase : null;
        const result = await getNearbyRespondersWithFallback(
          { lat: userCoords.lat, lng: userCoords.lng, radiusM: radiusKm * 1000 },
          client
        );
        if (active) setResponders(result);
      } catch (err) {
        console.error('Failed to load responders:', err);
        if (active) setResponders([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [showResponders, isAuthenticated, userCoords, radiusKm, isLive, supabase]);

  const selectedResponder = useMemo(
    () => responders.find((r) => r.rescuer_id === selectedResponderId) ?? null,
    [responders, selectedResponderId]
  );

  // Client-side search and ownership filter (MAP-3 & MAP-10)
  const displayedClinics = useMemo(() => {
    return clinics.filter((c) => {
      const name = (isBangla ? c.nameBn : c.nameEn) || c.nameEn || '';
      const address = (isBangla ? c.addressBn : c.addressEn) || c.addressEn || '';
      const matchesSearch =
        name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        address.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (filter24h && !c.is24h) return false;
      if (filterGovt === 'govt' && !c.isGovernment) return false;
      if (filterGovt === 'private' && c.isGovernment) return false;
      if (maxFee !== null && (c.feeFrom ?? 500) > maxFee) return false;

      // Layer filtering (MAP-10)
      if (activeLayer === 'grooming' && !c.nameEn?.toLowerCase().includes('animal') && !c.offersHomeVisit) {
        return false;
      }
      if (activeLayer === 'boarding' && c.isGovernment) {
        return false;
      }
      if (activeLayer === 'home_visit' && !c.offersHomeVisit) {
        return false;
      }
      if (activeLayer === 'emergency' && !c.hasEmergency && !c.is24h) {
        return false;
      }

      return true;
    });
  }, [clinics, searchQuery, filter24h, filterGovt, maxFee, activeLayer, isBangla]);

  const selectedClinic = useMemo(() => {
    return clinics.find((c) => c.locationId === selectedClinicId) || displayedClinics[0];
  }, [clinics, displayedClinics, selectedClinicId]);

  const handleRecenter = () => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocationPermission('granted');
        },
        () => {
          setUserCoords(DEFAULT_DHAKA_COORDS);
        }
      );
    }
  };

  const handleCall = (phone: string | null) => {
    if (phone && typeof window !== 'undefined') {
      window.location.href = buildTelUrl(phone);
    }
  };

  const handleDirections = (lat: number, lng: number) => {
    if (typeof window !== 'undefined') {
      window.open(buildDirectionsUrl(lat, lng), '_blank', 'noopener,noreferrer');
    }
  };

  const handleBook = (locationId: string) => {
    router.push(`/${locale}${buildBookingUrl({ locationId })}`);
  };

  // MAP P1.5: Order directly from a shop card — deep-link into the shop catalog
  // focused on that provider, so the cart + checkout flow targets the right shop.
  const handleOrder = (clinic: NearbyClinicResult) => {
    const name = (isBangla ? clinic.nameBn : clinic.nameEn) || clinic.nameEn || '';
    router.push(`/${locale}${buildShopDeepLink(clinic.providerId, name)}`);
  };

  // Formats a shop's delivery ETA window (in days) for the current locale.
  const formatEtaDays = (minDays: number, maxDays: number) => {
    const range = [...new Set([minDays, maxDays])].map((d) => formatNumber(d, locale)).join('-');
    return isBangla ? `${range} দিন` : `${range} day${maxDays > 1 ? 's' : ''}`;
  };

  return (
    <main className="min-h-screen bg-app-bg flex flex-col text-content-primary">
      {/* Top Search & Filter Bar */}
      <header className="bg-app-card border-b border-stroke-subtle px-4 py-3 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Title & Location indicator */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold font-bangla text-accent flex items-center gap-2">
                <span><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                <span>{isBangla ? 'নিকটস্থ পশু চিকিৎসক ও ক্লিনিক' : 'Nearest Veterinary Map'}</span>
              </h1>
              <p className="text-xs text-content-secondary font-bangla flex items-center gap-1.5 mt-0.5">
                <span><Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                <span className="font-semibold text-content-primary">{locationName}</span>
                <button
                  onClick={() => setAreaModalOpen(true)}
                  className="text-xs text-accent font-bold hover:underline ml-1 flex items-center gap-0.5"
                >
                  <span><Pencil className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                  <span>{isBangla ? 'এলাকা পরিবর্তন' : 'Change Area'}</span>
                </button>
                {locationPermission === 'denied' && (
                  <span className="text-warning ml-1">
                    ({isBangla ? 'ডিফল্ট অবস্থান' : 'default location'})
                  </span>
                )}
              </p>
            </div>

            {/* Mobile View Toggle */}
            <div className="flex md:hidden bg-app-elevated p-0.5 rounded-lg text-xs font-bangla">
              <button
                onClick={() => setMobileView('list')}
                className={`px-3 py-1.5 rounded-md ${
                  mobileView === 'list'
                    ? 'bg-app-card font-bold text-accent shadow-sm'
                    : 'text-content-secondary'
                }`}
              >
                <ClipboardList className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'তালিকা' : 'List'}
              </button>
              <button
                onClick={() => setMobileView('map')}
                className={`px-3 py-1.5 rounded-md ${
                  mobileView === 'map'
                    ? 'bg-app-card font-bold text-accent shadow-sm'
                    : 'text-content-secondary'
                }`}
              >
                <MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'ম্যাপ' : 'Map'}
              </button>
            </div>
          </div>

          {/* Search bar with Area Autocomplete (MAP-4) */}
          <div className="flex-1 max-w-md relative">
            <SearchBar
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowAreaSuggestions(true);
              }}
              placeholder={isBangla ? 'ক্লিনিকের নাম বা এলাকা খুঁজুন...' : 'Search clinic or area...'}
              onClear={() => {
                setSearchQuery('');
                setShowAreaSuggestions(false);
              }}
            />

            {/* Area Suggestions Dropdown (MAP-4) */}
            {showAreaSuggestions && areaSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-app-card rounded-xl shadow-xl border border-stroke-subtle z-50 overflow-hidden divide-y divide-stroke-subtle">
                <div className="px-3 py-1.5 bg-app-elevated text-[11px] font-bangla font-semibold text-content-secondary flex justify-between items-center">
                  <span><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'এলাকা সাজেশন' : 'Area Suggestions'}</span>
                  <button onClick={() => setShowAreaSuggestions(false)}
                aria-label={t('common:actions.close')} className="text-content-secondary hover:text-content-secondary"><X className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></button>
                </div>
                {areaSuggestions.map((area) => (
                  <button
                    key={`${area.type}-${area.id}`}
                    onClick={() => handleSelectArea(area)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-app-tinted flex items-center justify-between transition cursor-pointer"
                  >
                    <div>
                      <div className="font-bangla font-semibold text-content-primary">
                        {isBangla ? area.nameBn : area.nameEn}
                        <span className="text-[10px] text-content-secondary ml-1.5 font-normal">({area.nameEn})</span>
                      </div>
                      <div className="text-[10px] text-content-secondary font-bangla">
                        {isBangla ? area.parentNameBn : area.parentNameEn}
                      </div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-app-elevated text-content-secondary font-bangla">
                      {area.type === 'upazila' ? (isBangla ? 'উপজেলা/থানা' : 'Thana') : (isBangla ? 'জেলা' : 'District')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Emergency Mode Quick Toggle */}
          <Button
            variant={filterEmergency ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setFilterEmergency((prev) => !prev)}
            className={`font-bangla flex items-center justify-center gap-1.5 shrink-0 ${
              filterEmergency
                ? 'bg-emergency-600 hover:bg-emergency-700 text-white animate-pulse'
                : '!text-danger !border-danger-line hover:!bg-danger-soft'
            }`}
          >
            <span><Siren className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{isBangla ? 'জরুরি মোড' : 'Emergency Mode'}</span>
          </Button>
        </div>

        {/* Filter Chips Bar (MAP-3 & MAP-4) */}
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto pt-3 pb-1 no-scrollbar text-xs">
          {/* Area Picker Chip (MAP-4) */}
          <button
            onClick={() => setAreaModalOpen(true)}
            className="px-3 py-1.5 rounded-full border border-stroke-medium bg-app-tinted text-accent flex items-center gap-1.5 font-bangla font-semibold shrink-0 hover:opacity-90 transition shadow-sm cursor-pointer"
          >
            <span><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{locationName}</span>
            <span className="text-[10px] bg-app-tinted text-accent px-1.5 py-0.5 rounded-full">
              {isBangla ? 'পরিবর্তন' : 'Change'}
            </span>
          </button>

          <button
            onClick={() => setFilterModalOpen(true)}
            className={`px-3 py-1.5 rounded-full border flex items-center gap-1.5 font-bangla font-semibold transition shrink-0 ${
              activeFilterCount > 0
                ? 'bg-green-700 text-white border-stroke-active shadow-sm'
                : 'bg-app-card text-content-primary border-stroke-medium hover:bg-app-elevated'
            }`}
          >
            <span><Settings className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{isBangla ? 'ফিল্টার' : 'Filters'}</span>
            {activeFilterCount > 0 && (
              <span className="w-5 h-5 bg-app-card text-accent text-[11px] rounded-full flex items-center justify-center font-bold">
                {formatNumber(activeFilterCount, locale)}
              </span>
            )}
          </button>

          <Chip
            label={isBangla ? 'এখন খোলা' : 'Open Now'}
            isSelected={filterOpenNow}
            onSelect={() => setFilterOpenNow((p) => !p)}
          />
          <Chip
            label={isBangla ? '২৪/৭ খোলা' : '24/7 Open'}
            isSelected={filter24h}
            onSelect={() => setFilter24h((p) => !p)}
          />
          <Chip
            label={isBangla ? 'হোম ভিজিট' : 'Home Visit'}
            isSelected={filterHomeVisit}
            onSelect={() => setFilterHomeVisit((p) => !p)}
          />
          <Chip
            label={isBangla ? 'সরকারি' : 'Govt'}
            isSelected={filterGovt === 'govt'}
            onSelect={() => setFilterGovt((p) => (p === 'govt' ? 'all' : 'govt'))}
          />
          <Chip
            label={isBangla ? 'বেসরকারি' : 'Private'}
            isSelected={filterGovt === 'private'}
            onSelect={() => setFilterGovt((p) => (p === 'private' ? 'all' : 'private'))}
          />

          <span className="w-px h-5 bg-app-elevated mx-1 shrink-0" />

          {/* Fee quick filter */}
          <Chip
            label={maxFee ? (isBangla ? `ফি সর্বোচ্চ ৳${formatNumber(maxFee, 'bn')}` : `Fee ≤ ৳${formatNumber(maxFee, 'en')}`) : (isBangla ? 'ফি: যেকোনো' : 'Fee: Any')}
            isSelected={maxFee !== null}
            onSelect={() => setMaxFee((prev) => (prev ? null : 500))}
          />

          <span className="w-px h-5 bg-app-elevated mx-1 shrink-0" />

          {/* Species filters */}
          {(['all', 'dog', 'cat', 'bird', 'rabbit'] as const).map((sp) => {
            const labels = {
              all: isBangla ? 'সকল প্রজাতি' : 'All Species',
              dog: isBangla ? 'কুকুর' : 'Dogs',
              cat: isBangla ? 'বিড়াল' : 'Cats',
              bird: isBangla ? 'পাখি' : 'Birds',
              rabbit: isBangla ? 'খরগোশ' : 'Rabbits',
            };
            return (
              <Chip
                key={sp}
                label={labels[sp]}
                isSelected={selectedSpecies === sp}
                onSelect={() => setSelectedSpecies(sp)}
              />
            );
          })}

          {activeFilterCount > 0 && (
            <button
              onClick={handleResetFilters}
              className="text-xs text-danger hover:text-danger font-bangla font-semibold px-2 py-1 rounded shrink-0 hover:bg-danger-soft transition"
            >
              <X className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'ফিল্টার মুছুন' : 'Reset'}
            </button>
          )}

          {/* Suggest a Clinic Button (MAP-11) */}
          <button
            onClick={() => router.push(`/${locale}/clinics/suggest`)}
            className="ml-auto text-xs bg-app-tinted hover:opacity-90 text-accent border border-stroke-medium font-bangla font-bold px-3 py-1 rounded-full shrink-0 flex items-center gap-1 transition"
          >
            <span><Plus className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{isBangla ? 'ক্লিনিক যোগ করার অনুরোধ' : 'Suggest Clinic'}</span>
          </button>
        </div>

        {/* Service Layers (MAP-10) & Search Radius Slider (MAP-8) */}
        <div className="max-w-7xl mx-auto pt-2 pb-1 border-t border-stroke-subtle flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
          {/* MAP-10 Service Layers */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <span className="text-[11px] font-bangla font-semibold text-content-secondary shrink-0">
              {isBangla ? 'লেয়ার:' : 'Layers:'}
            </span>
            {[
              { id: 'all', icon: <Globe className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, labelBn: 'সকল সেবা', labelEn: 'All Services' },
              { id: 'vet', icon: <Stethoscope className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, labelBn: 'চিকিৎসা', labelEn: 'Veterinary' },
              { id: 'shop', icon: <ShoppingBag className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, labelBn: 'শপ', labelEn: 'Shop' },
              { id: 'grooming', icon: <Scissors className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, labelBn: 'গ্রুমিং', labelEn: 'Grooming' },
              { id: 'boarding', icon: <Hotel className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, labelBn: 'বোর্ডিং', labelEn: 'Boarding' },
              { id: 'home_visit', icon: <House className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, labelBn: 'হোম ভিজিট', labelEn: 'Home Visit' },
              { id: 'emergency', icon: <Siren className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, labelBn: 'জরুরি ২৪/৭', labelEn: '24/7 Emergency' },
            ].map((layer) => (
              <button
                key={layer.id}
                onClick={() => setActiveLayer(layer.id as any)}
                className={`px-2.5 py-1 rounded-lg font-bangla text-xs flex items-center gap-1 transition shrink-0 ${
                  activeLayer === layer.id
                    ? 'bg-green-700 text-white font-bold shadow-sm'
                    : 'bg-app-elevated text-content-primary hover:opacity-90'
                }`}
              >
                <span>{layer.icon}</span>
                <span>{isBangla ? layer.labelBn : layer.labelEn}</span>
              </button>
            ))}

            {/* MAP P3: Rescue responder overlay toggle (authenticated only) */}
            {isAuthenticated && (
              <button
                onClick={() => setShowResponders((p) => !p)}
                title={t('map:responders.approxNote')}
                className={`px-2.5 py-1 rounded-lg font-bangla text-xs flex items-center gap-1 transition shrink-0 border ${
                  showResponders
                    ? 'bg-teal-600 text-white font-bold border-teal-600 shadow-sm'
                    : 'bg-app-elevated text-content-primary border-stroke-subtle hover:opacity-90'
                }`}
              >
                <span><Ambulance className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                <span>{t('map:responders.layer')}</span>
                {showResponders && responders.length > 0 && (
                  <span className="ml-0.5 text-[10px] bg-white/25 px-1.5 rounded-full">
                    {formatNumber(responders.length, locale)}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* MAP-8 Radius Slider Controls */}
          <div className="flex flex-wrap items-center gap-2 bg-app-elevated px-3 py-1 rounded-xl border border-stroke-subtle">
            <span className="text-[11px] font-bangla font-semibold text-content-secondary">
              <Ruler className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'অনুসন্ধান পরিধি:' : 'Search Radius:'} <strong className="text-accent">{formatNumber(radiusKm, locale)} km</strong>
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {RADIUS_TIERS_KM.map((tier) => (
                <button
                  key={tier}
                  onClick={() => setRadiusKm(tier)}
                  className={`min-w-[44px] px-1.5 py-0.5 rounded text-xs font-bold font-bangla transition ${
                    radiusKm === tier
                      ? 'bg-green-600 text-white shadow-sm'
                      : 'bg-app-card text-content-secondary hover:bg-app-elevated'
                  }`}
                >
                  {formatNumber(tier, locale)} {isBangla ? 'কিমি' : 'km'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* MAP-8 Auto-Expansion Notification Banner */}
        {autoExpandNotice && (
          <div className="max-w-7xl mx-auto mt-1 px-3 py-1.5 bg-warning-soft border border-warning-line text-warning rounded-lg text-xs font-bangla flex items-center justify-between animate-fade-in">
            <div className="flex items-center gap-2">
              <span><AlertTriangle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
              <span>{autoExpandNotice}</span>
            </div>
            <button onClick={() => setAutoExpandNotice(null)}
                aria-label={t('common:actions.close')} className="text-warning font-bold hover:underline"><X className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></button>
          </div>
        )}

        {/* MAP-12 Offline Cache Warning Banner */}
        {isOffline && (
          <div className="max-w-7xl mx-auto mt-1 px-3 py-1.5 bg-warning-soft border border-warning-line text-warning rounded-lg text-xs font-bangla flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm"><Wifi className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
              <div>
                <span className="font-bold">
                  {isBangla ? 'অফলাইন মোড:' : 'Offline Mode:'}
                </span>
                <span className="ml-1 text-[11px]">
                  {isBangla
                    ? 'ইন্টারনেট সংযোগ নেই। পূর্বে সংরক্ষিত নিকটস্থ ক্লিনিক তালিকা প্রদর্শিত হচ্ছে।'
                    : 'No internet connection. Displaying locally cached nearby clinics.'}
                </span>
              </div>
            </div>
            <span className="text-[10px] bg-warning-soft text-warning font-mono font-bold px-2 py-0.5 rounded">
              OFFLINE CACHE
            </span>
          </div>
        )}
      </header>

      {/* Main Split View Area (MAP-1b Desktop Split / Mobile Toggle) */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* Left Panel: Distance-Sorted Clinic List (MAP-2) */}
        <section
          className={`w-full md:w-[45%] lg:w-[40%] flex flex-col bg-app-card border-r border-stroke-subtle overflow-y-auto ${
            mobileView === 'map' ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Results Summary Header */}
          <div className="px-4 py-3 bg-app-elevated border-b border-stroke-subtle flex items-center justify-between text-xs font-bangla text-content-secondary">
            <span>
              {isBangla
                ? `কাছাকাছি ${formatNumber(displayedClinics.length, 'bn')}টি ক্লিনিক পাওয়া গেছে (দূরত্ব অনুযায়ী সাজানো)`
                : `Found ${displayedClinics.length} clinics nearby (sorted by distance)`}
            </span>
            <span className="text-[11px] text-accent font-semibold">
              ● {formatNumber(displayedClinics.filter((c) => c.isOpenNow).length, locale)} {isBangla ? 'এখন খোলা' : 'open now'}
            </span>
          </div>

          {/* Clinic Cards List */}
          {loading ? (
            <div className="p-4 space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 bg-app-elevated rounded-xl animate-pulse" />
              ))}
            </div>
          ) : displayedClinics.length === 0 ? (
            <div className="p-8 text-center my-auto">
              <EmptyState
                icon={<span className="text-3xl"><Search className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>}
                title={loadFailed ? t('common:load.failed') : isBangla ? 'কোনো ক্লিনিক পাওয়া যায়নি' : 'No Clinics Found'}
                description={
                  loadFailed
                    ? ''
                    : isBangla
                    ? 'আপনার ফিল্টারের সাথে মিলে এমন কোনো পশু চিকিৎসালয় খুঁজে পাওয়া যায়নি। ফিল্টার পরিবর্তন করে পুনরায় চেষ্টা করুন।'
                    : 'No clinics match your current search and filter settings. Try relaxing filters.'
                }
              />
              <div className="mt-4 flex justify-center">
                <Button size="sm" variant="secondary" onClick={handleResetFilters}>
                  {isBangla ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-stroke-subtle p-2 space-y-2">
              {displayedClinics.map((clinic) => {
                const isSelected = clinic.locationId === selectedClinicId;
                const name = (isBangla ? clinic.nameBn : clinic.nameEn) || clinic.nameEn;
                const address = (isBangla ? clinic.addressBn : clinic.addressEn) || clinic.addressEn;
                const distanceKm = formatNumber(clinic.distanceM / 1000, locale, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                });

                return (
                  <div
                    key={clinic.locationId}
                    onClick={() => setSelectedClinicId(clinic.locationId)}
                    className={`p-4 rounded-xl transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-app-tinted border-stroke-active shadow-sm'
                        : 'bg-app-card border-stroke-subtle hover:border-stroke-medium'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-base font-bold font-bangla text-content-primary">
                            {name}
                          </h3>
                          {clinic.isGovernment ? (
                            <span className="text-[10px] bg-app-elevated text-content-primary font-semibold px-2 py-0.5 rounded-full">
                              <Landmark className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'সরকারি' : 'Govt'}
                            </span>
                          ) : (
                            <span className="text-[10px] bg-app-elevated text-content-primary font-semibold px-2 py-0.5 rounded-full">
                              <Hospital className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'বেসরকারি' : 'Private'}
                            </span>
                          )}
                          {clinic.is24h && (
                            <span className="text-[10px] bg-app-tinted text-accent font-semibold px-2 py-0.5 rounded-full">
                              {isBangla ? '২৪/৭' : '24/7'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-content-secondary font-bangla mt-1 truncate">
                          <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {address}
                        </p>
                      </div>

                      {/* Distance Badge (MAP-2 core requirement) */}
                      <div className="text-right shrink-0">
                        <span className="inline-block bg-app-tinted text-accent text-xs font-bold px-2 py-0.5 rounded font-bangla">
                          {isBangla ? `${distanceKm} কিমি দূরে` : `${distanceKm} km`}
                        </span>
                        <div className="text-[11px] font-bangla mt-1">
                          {clinic.isOpenNow ? (
                            <span className="text-accent font-bold">
                              ● {isBangla ? 'এখন খোলা' : 'Open'}
                            </span>
                          ) : (
                            <span className="text-danger font-bold">
                              ● {isBangla ? 'বন্ধ' : 'Closed'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Stats row — delivery info for shops, consultation fee for clinics */}
                    <div className="flex items-center gap-3 text-xs font-bangla text-content-secondary mt-2 pt-2 border-t border-stroke-subtle">
                      <span className="text-warning font-bold flex items-center gap-1">
                        <Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {formatNumber(clinic.ratingAvg, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ({formatNumber(clinic.ratingCount, locale)})
                      </span>
                      {clinic.type === 'pet_shop' && clinic.delivery ? (
                        <>
                          <span>•</span>
                          <span className="text-accent font-semibold flex items-center gap-1">
                            <Truck className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> ৳{formatNumber(clinic.delivery.feeFrom, locale)}
                          </span>
                          <span>•</span>
                          <span className="text-content-secondary flex items-center gap-1">
                            <Clock className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {formatEtaDays(clinic.delivery.etaMinDays, clinic.delivery.etaMaxDays)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>•</span>
                          <span className="text-accent font-semibold">
                            {isBangla ? 'পরামর্শ ফি: ৳' : 'Fee: ৳'}
                            {formatNumber(clinic.feeFrom ?? 500, locale)}
                          </span>
                          {clinic.offersHomeVisit && (
                            <>
                              <span>•</span>
                              <span className="text-content-secondary">
                                <House className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'হোম সার্ভিস' : 'Home visit'}
                              </span>
                            </>
                          )}
                        </>
                      )}
                    </div>

                    {/* Action Row: Call, Directions, Book, Detail (MAP-6 Integrated) */}
                    <div className="grid grid-cols-4 gap-1.5 mt-3 pt-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCall(clinic.phone);
                        }}
                        className="py-1 px-2 text-xs font-bangla flex items-center justify-center gap-1"
                      >
                        <span><Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                        <span className="sr-only sm:not-sr-only">{isBangla ? 'কল' : 'Call'}</span>
                      </Button>

                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDirections(clinic.lat, clinic.lng);
                        }}
                        className="py-1 px-2 text-xs font-bangla flex items-center justify-center gap-1"
                      >
                        <span><MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                        <span className="sr-only sm:not-sr-only">{isBangla ? 'পথ' : 'Dir'}</span>
                      </Button>

                      <Button
                        size="sm"
                        variant="primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (clinic.type === 'pet_shop') {
                            handleOrder(clinic);
                          } else {
                            handleBook(clinic.locationId);
                          }
                        }}
                        className="py-1 px-2 text-xs font-bangla flex items-center justify-center gap-1 bg-green-700 hover:bg-green-800 text-white font-bold"
                      >
                        <span>{clinic.type === 'pet_shop' ? <ShoppingCart className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : <Calendar className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}</span>
                        <span>
                          {clinic.type === 'pet_shop'
                            ? isBangla
                              ? 'অর্ডার'
                              : 'Order'
                            : isBangla
                              ? 'বুক'
                              : 'Book'}
                        </span>
                      </Button>

                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/${locale}/clinics/${clinic.locationId}`);
                        }}
                        className="py-1 px-2 text-xs font-bangla flex items-center justify-center gap-1"
                      >
                        <span><Search className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                        <span>{isBangla ? 'বিস্তারিত' : 'Detail'}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Panel: Interactive Map View with Markers (MAP-1b Core) */}
        <section
          className={`flex-1 relative bg-app-elevated overflow-hidden ${
            mobileView === 'list' ? 'hidden md:block' : 'block'
          }`}
        >
          {/* Real interactive map (MapLibre GL) — MAP P0 */}
          <ClinicMap
            userCoords={userCoords}
            clinics={displayedClinics}
            selectedClinicId={selectedClinicId}
            onSelectClinic={setSelectedClinicId}
            radiusKm={radiusKm}
            isBangla={isBangla}
            responders={showResponders ? responders : []}
            selectedResponderId={selectedResponderId}
            onSelectResponder={setSelectedResponderId}
          />

          {/* Re-center GPS control (bottom-left, clear of MapLibre zoom buttons) */}
          <div className="absolute bottom-6 left-6 flex flex-col gap-2 z-30">
            <button
              onClick={handleRecenter}
              title={isBangla ? 'আমার অবস্থানে ফিরে যান' : 'Re-center GPS'}
              aria-label={isBangla ? 'আমার অবস্থানে ফিরে যান' : 'Re-center GPS'}
              className="w-11 h-11 bg-app-card text-content-primary rounded-full shadow-lg border border-stroke-subtle flex items-center justify-center text-lg hover:bg-app-elevated active:scale-95 transition"
            >
              <Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
            </button>
          </div>

          {/* Selected Clinic Preview Card Overlay (on Map) */}
            {selectedClinic && (
              <div className="absolute top-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-80 bg-app-card/95 backdrop-blur-md p-4 rounded-2xl shadow-xl border border-stroke-subtle z-30 animate-fade-in">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h4 className="text-sm font-bold font-bangla text-content-primary truncate">
                    {isBangla ? selectedClinic.nameBn ?? selectedClinic.nameEn : selectedClinic.nameEn}
                  </h4>
                  <span className="text-xs bg-app-tinted text-accent font-bold px-1.5 py-0.5 rounded font-bangla shrink-0">
                    {formatNumber((selectedClinic.distanceM / 1000), locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} {isBangla ? 'কিমি' : 'km'}
                  </span>
                </div>
                <p className="text-xs text-content-secondary font-bangla truncate mb-2">
                  <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? selectedClinic.addressBn : selectedClinic.addressEn}
                </p>

                {/* Delivery summary for shops (MAP P1.5) */}
                {selectedClinic.type === 'pet_shop' && selectedClinic.delivery && (
                  <div className="flex items-center gap-2 text-[11px] font-bangla text-content-secondary mb-3">
                    <span className="text-accent font-semibold"><Truck className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> ৳{formatNumber(selectedClinic.delivery.feeFrom, locale)}</span>
                    <span>•</span>
                    <span><Clock className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {formatEtaDays(selectedClinic.delivery.etaMinDays, selectedClinic.delivery.etaMaxDays)}</span>
                    <span>•</span>
                    <span className={selectedClinic.isOpenNow ? 'text-accent font-semibold' : 'text-danger font-semibold'}>
                      ● {selectedClinic.isOpenNow ? (isBangla ? 'খোলা' : 'Open') : (isBangla ? 'বন্ধ' : 'Closed')}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleCall(selectedClinic.phone)}
                    className="py-1 text-xs font-bangla"
                  >
                    <Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'কল' : 'Call'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleDirections(selectedClinic.lat, selectedClinic.lng)}
                    className="py-1 text-xs font-bangla"
                  >
                    <MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'পথ' : 'Dir'}
                  </Button>
                  {selectedClinic.type === 'pet_shop' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleOrder(selectedClinic)}
                      className="py-1 text-xs font-bangla bg-green-700 hover:bg-green-800 text-white"
                    >
                      <ShoppingCart className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'অর্ডার' : 'Order'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => router.push(`/${locale}/clinics/${selectedClinic.locationId}`)}
                      className="py-1 text-xs font-bangla bg-green-700 hover:bg-green-800 text-white"
                    >
                      <Search className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'বিস্তারিত' : 'Detail'}
                    </Button>
                  )}
                </div>
              </div>
            )}

          {/* MAP P3: Responder preview card — approximate area only, no phone/address */}
          {showResponders && selectedResponder && (
            <div className="absolute bottom-6 right-6 w-72 bg-app-card/95 backdrop-blur-md p-4 rounded-2xl shadow-xl border border-teal-500/40 z-30 animate-fade-in">
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg shrink-0"><Ambulance className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                  <h4 className="text-sm font-bold font-bangla text-content-primary truncate">
                    {selectedResponder.display_name ?? t('map:responders.layer')}
                  </h4>
                </div>
                <button
                  onClick={() => setSelectedResponderId(null)}
                  className="text-content-secondary hover:text-content-primary text-xs shrink-0"
                  aria-label="close"
                >
                  <X className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
                </button>
              </div>
              {selectedResponder.is_available && (
                <p className="text-[11px] text-teal-600 font-bold font-bangla mb-1">
                  ● {t('map:responders.available')}
                </p>
              )}
              <p className="text-[11px] text-content-secondary font-bangla">
                {t('map:responders.coverage', { radius: selectedResponder.radius_km })}
                {' · '}
                {t('map:responders.activeCases', { count: selectedResponder.active_cases_count })}
              </p>
              {selectedResponder.species.length > 0 && (
                <p className="text-[11px] text-content-secondary font-bangla mt-1">
                  {t('map:responders.species')}: {selectedResponder.species.join(', ')}
                </p>
              )}
              <p className="text-[10px] text-content-secondary/80 font-bangla mt-2 pt-2 border-t border-stroke-subtle">
                <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {t('map:responders.approxNote')}
              </p>
            </div>
          )}

          {/* MAP P3: offline map tiles cached indicator */}
          {tilesCached && (
            <div className="absolute bottom-6 left-20 z-30 bg-app-card/90 border border-stroke-subtle rounded-full px-2.5 py-1 shadow text-[10px] font-bangla text-content-secondary flex items-center gap-1">
              <span><MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
              <span>{t('map:offlineTiles.cached')}</span>
            </div>
          )}
        </section>
      </div>

      {/* Advanced Filter Modal (MAP-3) */}
      <Modal
        isOpen={filterModalOpen}
        onClose={() => setFilterModalOpen(false)}
        title={isBangla ? 'উন্নত ফিল্টার' : 'Advanced Filters'}
      >
        <div>

          <div className="py-4 space-y-4 text-sm">
            {/* Ownership */}
            <div>
              <label className="block text-xs font-bold text-content-secondary uppercase tracking-wider mb-2">
                {isBangla ? 'ক্লিনিকের ধরন' : 'Ownership & Type'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'all', label: isBangla ? 'সকল' : 'All' },
                  { id: 'govt', label: isBangla ? 'সরকারি' : 'Govt' },
                  { id: 'private', label: isBangla ? 'বেসরকারি' : 'Private' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setFilterGovt(opt.id as any)}
                    className={`p-2 rounded-lg text-xs font-semibold border transition ${
                      filterGovt === opt.id
                        ? 'bg-app-tinted border-stroke-active text-accent'
                        : 'border-stroke-subtle text-content-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Operating Features */}
            <div>
              <label className="block text-xs font-bold text-content-secondary uppercase tracking-wider mb-2">
                {isBangla ? 'সেবা ও সময়' : 'Operating Facilities'}
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-app-elevated cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterOpenNow}
                    onChange={(e) => setFilterOpenNow(e.target.checked)}
                    className="rounded text-accent focus:ring-stroke-focus w-4 h-4"
                  />
                  <span className="font-medium text-content-primary">
                    {isBangla ? 'এখন খোলা' : 'Open Now'}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-app-elevated cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filter24h}
                    onChange={(e) => setFilter24h(e.target.checked)}
                    className="rounded text-accent focus:ring-stroke-focus w-4 h-4"
                  />
                  <span className="font-medium text-content-primary">
                    {isBangla ? 'সার্বক্ষণিক ২৪/৭ খোলা' : '24/7 Always Open'}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-app-elevated cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterEmergency}
                    onChange={(e) => setFilterEmergency(e.target.checked)}
                    className="rounded text-danger focus:ring-emergency-600 w-4 h-4"
                  />
                  <span className="font-medium text-content-primary">
                    <Siren className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'জরুরি সেবা উপলব্ধ' : 'Emergency Facilities'}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-app-elevated cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterHomeVisit}
                    onChange={(e) => setFilterHomeVisit(e.target.checked)}
                    className="rounded text-accent focus:ring-stroke-focus w-4 h-4"
                  />
                  <span className="font-medium text-content-primary">
                    <House className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'বাসায় ডাক্তার সেবা' : 'Home Vet Visit Available'}
                  </span>
                </label>
              </div>
            </div>

            {/* Consultation Fee Slider / Filter */}
            <div>
              <label className="block text-xs font-bold text-content-secondary uppercase tracking-wider mb-2">
                {isBangla ? 'পরামর্শ ফি সীমা (টাকা)' : 'Max Consultation Fee (BDT)'}
              </label>
              <div className="grid grid-cols-4 gap-2 mb-2">
                {[
                  { val: null, label: isBangla ? 'যেকোনো' : 'Any' },
                  { val: 100, label: isBangla ? '≤ ৳১০০' : '≤ ৳100' },
                  { val: 500, label: isBangla ? '≤ ৳৫০০' : '≤ ৳500' },
                  { val: 1000, label: isBangla ? '≤ ৳১০০০' : '≤ ৳1000' },
                ].map((fee) => (
                  <button
                    key={fee.label}
                    onClick={() => setMaxFee(fee.val)}
                    className={`p-2 rounded-lg text-xs font-semibold border transition ${
                      maxFee === fee.val
                        ? 'bg-app-tinted border-stroke-active text-accent'
                        : 'border-stroke-subtle text-content-primary'
                    }`}
                  >
                    {fee.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Species Treated */}
            <div>
              <label className="block text-xs font-bold text-content-secondary uppercase tracking-wider mb-2">
                {isBangla ? 'চিকিৎসা করা প্রজাতি' : 'Species Treated'}
              </label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: isBangla ? 'সকল' : 'All' },
                  { id: 'dog', label: isBangla ? 'কুকুর' : 'Dog' },
                  { id: 'cat', label: isBangla ? 'বিড়াল' : 'Cat' },
                  { id: 'bird', label: isBangla ? 'পাখি' : 'Bird' },
                  { id: 'rabbit', label: isBangla ? 'খরগোশ' : 'Rabbit' },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSelectedSpecies(s.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      selectedSpecies === s.id
                        ? 'bg-green-600 text-white border-stroke-active'
                        : 'border-stroke-subtle text-content-primary'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Modal Actions */}
          <div className="pt-4 border-t border-stroke-subtle flex justify-between items-center">
            <button
              onClick={handleResetFilters}
              className="text-xs text-danger hover:text-danger font-semibold"
            >
              <X className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'সব মুছুন' : 'Reset All'}
            </button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setFilterModalOpen(false)}
              className="px-6 font-bangla"
            >
              {isBangla ? 'ফিল্টার প্রয়োগ করুন' : 'Apply Filters'}
            </Button>
          </div>
        </div>
      </Modal>
      {/* Cascading Area Picker Modal (MAP-4) */}
      <Modal
        isOpen={areaModalOpen}
        onClose={() => setAreaModalOpen(false)}
        title={isBangla ? 'বিভাগ, জেলা ও এলাকা নির্বাচন করুন' : 'Select Division, District & Area'}
      >
        <div className="space-y-4">

          <p className="text-xs text-content-secondary font-bangla">
            {isBangla
              ? 'আপনার কাঙ্ক্ষিত এলাকা বেছে নিলে ম্যাপটি স্বয়ংক্রিয়ভাবে সেখানে স্থানান্তরিত হবে।'
              : 'Selecting an area will automatically center the map and show nearby clinics there.'}
          </p>

          <div className="space-y-4">
            {/* Step 1: Division */}
            <div>
              <label className="block text-xs font-bold text-content-secondary font-bangla mb-1.5">
                {isBangla ? '১' : '1'}. {isBangla ? 'বিভাগ বেছে নিন' : 'Select Division'}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {availableDivisions.map((div) => (
                  <button
                    key={div.id}
                    onClick={() => {
                      setSelectedDivisionId(div.id);
                      const districts = getDistrictsByDivision(div.id);
                      const firstDistrict = districts[0];
                      if (firstDistrict) {
                        setSelectedDistrictId(firstDistrict.id);
                        const upazilas = getUpazilasByDistrict(firstDistrict.id);
                        const firstUpazila = upazilas[0];
                        if (firstUpazila) setSelectedUpazilaId(firstUpazila.id);
                      }
                    }}
                    className={`p-2 rounded-lg text-xs font-bangla text-center border transition cursor-pointer ${
                      selectedDivisionId === div.id
                        ? 'bg-green-700 text-white border-stroke-active font-bold shadow-sm'
                        : 'border-stroke-subtle text-content-primary hover:bg-app-elevated'
                    }`}
                  >
                    {isBangla ? div.nameBn : div.nameEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: District */}
            <div>
              <label className="block text-xs font-bold text-content-secondary font-bangla mb-1.5">
                {isBangla ? '২' : '2'}. {isBangla ? 'জেলা বেছে নিন' : 'Select District'}
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto p-1 border border-stroke-subtle rounded-lg">
                {availableDistricts.map((dist) => (
                  <button
                    key={dist.id}
                    onClick={() => {
                      setSelectedDistrictId(dist.id);
                      const upazilas = getUpazilasByDistrict(dist.id);
                      const firstUpazila = upazilas[0];
                      if (firstUpazila) setSelectedUpazilaId(firstUpazila.id);
                    }}
                    className={`p-1.5 rounded-md text-xs font-bangla text-center border transition cursor-pointer ${
                      selectedDistrictId === dist.id
                        ? 'bg-green-600 text-white border-stroke-active font-bold shadow-sm'
                        : 'border-stroke-subtle text-content-primary hover:bg-app-elevated'
                    }`}
                  >
                    {isBangla ? dist.nameBn : dist.nameEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 3: Upazila / Thana */}
            <div>
              <label className="block text-xs font-bold text-content-secondary font-bangla mb-1.5">
                {isBangla ? '৩' : '3'}. {isBangla ? 'উপজেলা বা থানা বেছে নিন' : 'Select Upazila / Thana'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto p-1 border border-stroke-subtle rounded-lg">
                {availableUpazilas.length > 0 ? (
                  availableUpazilas.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => setSelectedUpazilaId(u.id)}
                      className={`p-2 rounded-md text-xs font-bangla text-left border transition flex items-center justify-between cursor-pointer ${
                        selectedUpazilaId === u.id
                          ? 'bg-app-tinted border-stroke-active text-accent font-bold'
                          : 'border-stroke-subtle text-content-primary hover:bg-app-elevated'
                      }`}
                    >
                      <span>{isBangla ? u.nameBn : u.nameEn}</span>
                      {selectedUpazilaId === u.id && <span className="text-accent"><Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>}
                    </button>
                  ))
                ) : (
                  <div className="col-span-full py-4 text-center text-xs text-content-secondary font-bangla">
                    {isBangla ? 'কোনো নির্দিষ্ট থানা পাওয়া যায়নি, জেলা সদর প্রযোজ্য' : 'District Sadar applies'}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-stroke-subtle flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAreaModalOpen(false)}>
              {isBangla ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="primary" size="sm" onClick={handleConfirmAreaPicker} className="px-6 font-bangla">
              <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'অবস্থান নিশ্চিত করুন' : 'Confirm Location'}
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
