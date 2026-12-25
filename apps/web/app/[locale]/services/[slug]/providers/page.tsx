'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  Button,
  Card,
  Chip,
  SearchBar,
  EmptyState,
  Modal,
  Stethoscope,
  ClipboardList,
  MapIcon,
  Target,
  Hospital,
  Landmark,
  Check,
  Star,
  MapPin,
  Clock,
  Calendar,
  Phone,
  Syringe,
  Siren,
  House,
  type LucideIcon,
} from '@pranora/ui';
import {
  getServiceBySlug,
  getServiceName,
  getProvidersByServiceSlug,
  listServiceOfferings,
  type ProviderServiceOffering,
  buildBookingUrl,
  buildDirectionsUrl,
  buildTelUrl,
  getDivisions,
  getDistrictsByDivision,
  getUpazilasByDistrict,
  getUpazilaById,
} from '@pranora/api';
import { useLiveData } from '../../../../../hooks/useLiveData';
import { LoadGate } from '../../../../../components/LoadGate';

const DEFAULT_DHAKA_COORDS = { lat: 23.7465, lng: 90.3752 };

const SERVICE_ICONS: Record<string, LucideIcon> = {
  vaccine_clinic: Syringe,
  emergency_care: Siren,
  home_vet_visit: House,
};

export default function ServiceProvidersPage() {
  const params = useParams();
  const router = useRouter();
  const { isBangla, locale } = useLocale();

  const slug = (params?.slug as string) || 'clinic_visit';
  const service = useMemo(() => getServiceBySlug(slug), [slug]);
  const ServiceIcon = SERVICE_ICONS[slug] ?? Stethoscope;

  // Location & Filter state
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(DEFAULT_DHAKA_COORDS);
  const [locationName, setLocationName] = useState<string>(isBangla ? 'ধানমন্ডি, ঢাকা' : 'Dhanmondi, Dhaka');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  // Filters
  const [filterOpenNow, setFilterOpenNow] = useState(false);
  const [filterGovt, setFilterGovt] = useState<'all' | 'govt' | 'private'>('all');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Selected clinic for map preview
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);

  // Area Picker state
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [selectedDivisionId, setSelectedDivisionId] = useState(3);
  const [selectedDistrictId, setSelectedDistrictId] = useState(18);
  const [selectedUpazilaId, setSelectedUpazilaId] = useState(1801);

  // Geolocation
  useEffect(() => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocationName(isBangla ? 'আমার বর্তমান অবস্থান' : 'My Current Location');
        },
        () => {},
        { timeout: 6000 }
      );
    }
  }, [isBangla]);

  const [storedName] = useLiveData((client) => getServiceName(client, slug), {
    empty: null,
    sample: null,
    deps: [slug],
  });
  const name = service ?? storedName;
  const serviceName = (isBangla ? name?.nameBn : name?.nameEn) ?? (isBangla ? 'সেবা' : 'Service');

  // Fetch Providers
  const searchOptions = {
    lat: userCoords.lat,
    lng: userCoords.lng,
    openNow: filterOpenNow,
    govt: filterGovt,
    maxPrice: maxPrice ?? undefined,
  };
  const [providers, , loadState] = useLiveData<ProviderServiceOffering[]>(
    (client) => listServiceOfferings(client, slug, searchOptions),
    {
      empty: [],
      sample: () => getProvidersByServiceSlug(slug, searchOptions),
      deps: [slug, userCoords.lat, userCoords.lng, filterOpenNow, filterGovt, maxPrice],
      requireAuth: false,
    }
  );

  // Filtered by Search Query
  const displayedProviders = useMemo(() => {
    if (!searchQuery.trim()) return providers;
    const q = searchQuery.toLowerCase();
    return providers.filter(
      (p) =>
        p.clinicNameBn.toLowerCase().includes(q) ||
        p.clinicNameEn.toLowerCase().includes(q) ||
        p.addressBn.toLowerCase().includes(q) ||
        p.addressEn.toLowerCase().includes(q)
    );
  }, [providers, searchQuery]);

  const selectedProvider = useMemo(() => {
    return displayedProviders.find((p) => p.locationId === selectedLocationId) || displayedProviders[0];
  }, [displayedProviders, selectedLocationId]);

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

  const handleBook = (p: ProviderServiceOffering) => {
    const url = buildBookingUrl({
      locationId: p.locationId,
      serviceId: p.serviceId,
      bookingType: 'slot',
    });
    router.push(`/${locale}${url}`);
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      {/* Top Banner & Breadcrumb */}
      <div className="bg-app-card border-b border-stroke-subtle">
        <div className="max-w-6xl mx-auto px-4 py-4 sm:py-6">
          <div className="flex items-center gap-2 text-xs text-content-secondary mb-3">
            <button
              onClick={() => router.push(`/${locale}/services`)}
              className="hover:underline flex items-center gap-1 font-bangla"
            >
              <span>←</span>
              <span>{isBangla ? 'সকল সেবা' : 'All Services'}</span>
            </button>
            <span>/</span>
            <span className="text-content-primary font-semibold font-bangla">
              {serviceName}
            </span>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="text-4xl p-3 bg-app-tinted rounded-2xl border border-stroke-medium select-none">
                <ServiceIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
              </span>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h1 className="text-2xl font-bold font-bangla text-content-primary">
                    {serviceName}
                  </h1>
                  {service && (
                    <span className="text-xs bg-app-tinted text-accent px-2.5 py-0.5 rounded-full font-bold font-bangla">
                      {isBangla ? service.priceRangeBn : service.priceRangeEn}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-content-secondary font-bangla max-w-2xl">
                  {isBangla ? service?.descriptionBn : service?.descriptionEn}
                </p>
              </div>
            </div>

            {/* List / Map Switcher */}
            <div className="flex items-center gap-1 bg-app-elevated p-1 rounded-xl self-start md:self-auto shrink-0 shadow-inner">
              <button
                onClick={() => setViewMode('list')}
                className={`px-4 py-2 rounded-lg text-xs font-bangla font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-app-card text-accent shadow-sm'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                <span><ClipboardList className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                <span>{isBangla ? 'তালিকা ভিউ' : 'List View'}</span>
              </button>
              <button
                onClick={() => setViewMode('map')}
                className={`px-4 py-2 rounded-lg text-xs font-bangla font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'map'
                    ? 'bg-app-card text-accent shadow-sm'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                <span><MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                <span>{isBangla ? 'ম্যাপ ভিউ' : 'Map View'}</span>
              </button>
            </div>
          </div>

          {/* 3 Steps Guide Accordion/Pills */}
          <div className="mt-5 pt-4 border-t border-stroke-subtle grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(isBangla ? service?.howItWorksBn : service?.howItWorksEn)?.map((step, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2.5 text-xs text-content-secondary font-bangla bg-app-elevated p-2.5 rounded-xl border border-stroke-subtle"
              >
                <span className="w-5 h-5 rounded-full bg-green-700 text-white font-bold flex items-center justify-center text-[10px] shrink-0">
                  {formatNumber(idx + 1, locale)}
                </span>
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="sticky top-0 z-30 bg-app-card/95 backdrop-blur-xs border-b border-stroke-subtle py-3 px-4 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Location Chip */}
          <button
            onClick={() => setAreaModalOpen(true)}
            className="px-3 py-1.5 rounded-full border border-stroke-medium bg-app-tinted text-accent flex items-center gap-1.5 font-bangla font-semibold text-xs transition hover:opacity-90 shadow-sm cursor-pointer"
          >
            <span><Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{locationName}</span>
            <span className="text-[10px] bg-app-tinted px-1.5 py-0.5 rounded-md">
              {isBangla ? 'পরিবর্তন' : 'Change'}
            </span>
          </button>

          {/* Search Input */}
          <div className="w-full sm:w-64">
            <SearchBar
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isBangla ? 'ক্লিনিকের নাম বা ঠিকানা...' : 'Clinic name or address...'}
              onClear={() => setSearchQuery('')}
            />
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
            <Chip
              label={isBangla ? 'এখন খোলা' : 'Open Now'}
              isSelected={filterOpenNow}
              onSelect={() => setFilterOpenNow((p) => !p)}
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
            <Chip
              label={maxPrice ? (isBangla ? `ফি ≤ ৳${formatNumber(maxPrice, 'bn')}` : `Max ৳${formatNumber(maxPrice, 'en')}`) : (isBangla ? 'ফি: যেকোনো' : 'Fee: Any')}
              isSelected={maxPrice !== null}
              onSelect={() => setMaxPrice((p) => (p ? null : 600))}
            />
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 py-6">
        <LoadGate state={loadState}>
        {displayedProviders.length === 0 ? (
          <EmptyState
            icon={<span className="text-2xl"><Hospital className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>}
            title={isBangla ? 'কোনো ক্লিনিক পাওয়া যায়নি' : 'No Clinics Found'}
            description={
              isBangla
                ? 'আপনার নির্বাচিত ফিল্টার বা এলাকার জন্য কোনো ক্লিনিক এই মুহূর্তে এই সেবাটি দিচ্ছে না।'
                : 'No clinics offering this service match your current location or filter criteria.'
            }
          />
        ) : viewMode === 'list' ? (
          /* List View */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {displayedProviders.map((p) => {
              const distanceKm = formatNumber(p.distanceM / 1000, locale, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              });
              return (
                <Card
                  key={p.locationId}
                  className="p-5 flex flex-col justify-between border hover:shadow-md transition-shadow bg-app-card"
                >
                  <div>
                    {/* Header: Verified / Govt Badge & Rating */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-base font-bangla text-content-primary">
                          {isBangla ? p.clinicNameBn : p.clinicNameEn}
                        </span>
                        {p.isGovernment ? (
                          <span className="text-[11px] bg-app-elevated text-content-primary px-2 py-0.5 rounded font-bangla font-semibold">
                            <Landmark className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'সরকারি' : 'Govt'}
                          </span>
                        ) : (
                          <span className="text-[11px] bg-app-tinted text-accent px-2 py-0.5 rounded font-bangla font-semibold">
                            <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'যাচাইকৃত' : 'Verified'}
                          </span>
                        )}
                        {p.isOpenNow ? (
                          <span className="text-[11px] bg-app-tinted text-accent px-2 py-0.5 rounded font-bangla font-medium">
                            ● {isBangla ? 'খোলা' : 'Open'}
                          </span>
                        ) : (
                          <span className="text-[11px] bg-app-elevated text-content-secondary px-2 py-0.5 rounded font-bangla">
                            {isBangla ? 'বন্ধ' : 'Closed'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-xs font-bold text-warning shrink-0">
                        <span><Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /></span>
                        <span>{formatNumber(p.ratingAvg, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
                        <span className="text-content-secondary font-normal">({formatNumber(p.ratingCount, locale)})</span>
                      </div>
                    </div>

                    {/* Address & Distance */}
                    <p className="text-xs text-content-secondary font-bangla mb-3">
                      <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? p.addressBn : p.addressEn} •{' '}
                      <span className="font-bold text-accent">
                        {distanceKm} {isBangla ? 'কিমি দূরে' : 'km away'}
                      </span>
                    </p>

                    {/* Service Price Box */}
                    <div className="bg-app-tinted p-3 rounded-xl border border-stroke-medium flex items-center justify-between mb-4">
                      <div>
                        <div className="text-xs font-semibold text-content-primary font-bangla">
                          {isBangla ? p.serviceNameBn : p.serviceNameEn}
                        </div>
                        <div className="text-[11px] text-content-secondary font-bangla">
                          <Clock className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? `${formatNumber(p.durationMinutes, 'bn')} মিনিট` : `${p.durationMinutes} mins`}
                          {p.vetsCount > 0 &&
                            ` • ${isBangla ? `${formatNumber(p.vetsCount, 'bn')} জন ডাক্তার` : `${p.vetsCount} Doctor(s)`}`}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-accent font-bangla">
                          ৳{formatNumber(p.price, locale)}
                        </div>
                        {p.isGovernment && (
                          <div className="text-[10px] text-content-primary font-bangla">
                            {isBangla ? 'সরকারি ভর্তুকি' : 'Govt Subsidized'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-2 border-t border-stroke-subtle">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleBook(p)}
                      className="flex-1 font-bangla font-bold"
                    >
                      <Calendar className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'বুক করুন' : 'Book Now'}
                    </Button>
                    <button
                      onClick={() => window.open(buildDirectionsUrl(p.lat, p.lng), '_blank')}
                      className="p-2 rounded-lg border border-stroke-subtle hover:bg-app-elevated text-content-primary text-xs font-bangla flex items-center gap-1 cursor-pointer"
                      title={isBangla ? 'পথ দেখুন' : 'Directions'}
                    >
                      <span><MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                      <span className="sr-only sm:not-sr-only">{isBangla ? 'পথ' : 'Map'}</span>
                    </button>
                    <button
                      onClick={() => (window.location.href = buildTelUrl(p.phone))}
                      className="p-2 rounded-lg border border-stroke-subtle hover:bg-app-elevated text-content-primary text-xs font-bangla flex items-center gap-1 cursor-pointer"
                      title={isBangla ? 'কল করুন' : 'Call'}
                    >
                      <span><Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
                      <span className="sr-only sm:not-sr-only">{isBangla ? 'কল' : 'Call'}</span>
                    </button>
                    <button
                      onClick={() => router.push(`/${locale}/clinics/${p.locationId}`)}
                      className="px-3 py-2 rounded-lg border border-stroke-subtle hover:bg-app-elevated text-content-primary text-xs font-bangla cursor-pointer"
                    >
                      {isBangla ? 'বিস্তারিত' : 'Detail'}
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          /* Map View (Radar Interactive Display) */
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Left Column: Interactive Radar Canvas */}
            <div className="lg:col-span-2 bg-slate-900 rounded-3xl p-6 relative overflow-hidden shadow-2xl min-h-[500px] flex items-center justify-center">
              {/* Radar Grid Circles */}
              <div className="absolute w-[450px] h-[450px] rounded-full border border-stroke-medium" />
              <div className="absolute w-[320px] h-[320px] rounded-full border border-stroke-medium" />
              <div className="absolute w-[180px] h-[180px] rounded-full border border-stroke-medium" />

              {/* User Center Pin */}
              <div className="z-10 flex flex-col items-center">
                <div className="w-5 h-5 rounded-full bg-blue-500 border-2 border-white shadow-xl animate-pulse" />
                <span className="text-[11px] font-bold text-blue-200 bg-black/70 px-2 py-0.5 rounded-full mt-1.5">
                  {isBangla ? 'আপনার অবস্থান' : 'You'}
                </span>
              </div>

              {/* Provider Pins on Map */}
              {displayedProviders.map((p) => {
                const dx = (p.lng - userCoords.lng) * 2800;
                const dy = (userCoords.lat - p.lat) * 2800;
                const isSelected = p.locationId === selectedProvider?.locationId;

                return (
                  <button
                    key={p.locationId}
                    onClick={() => setSelectedLocationId(p.locationId)}
                    style={{
                      transform: `translate(${dx}px, ${dy}px)`,
                    }}
                    className={`absolute z-20 flex flex-col items-center group transition cursor-pointer ${
                      isSelected ? 'scale-125 z-30' : 'hover:scale-110'
                    }`}
                  >
                    <div
                      className={`px-2 py-1 rounded-full text-white font-bold text-[11px] shadow-lg flex items-center gap-1 border-2 border-white ${
                        p.isGovernment ? 'bg-green-600' : 'bg-green-700'
                      }`}
                    >
                      <span>৳{formatNumber(p.price, locale)}</span>
                    </div>
                    <span className="text-[10px] text-gray-200 bg-black/70 px-1.5 py-0.5 rounded font-bangla mt-1 max-w-[120px] truncate">
                      {isBangla ? p.clinicNameBn : p.clinicNameEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right Column: Selected Provider Floating Card */}
            {selectedProvider && (
              <Card className="p-5 border border-stroke-medium shadow-xl bg-app-card space-y-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs bg-app-tinted text-accent px-2 py-0.5 rounded font-bold font-bangla">
                      {selectedProvider.isGovernment ? 'সরকারি হাসপাতাল' : 'যাচাইকৃত ক্লিনিক'}
                    </span>
                    <span className="text-xs text-warning font-bold">
                      <Star className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {formatNumber(selectedProvider.ratingAvg, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-bangla text-content-primary">
                    {isBangla ? selectedProvider.clinicNameBn : selectedProvider.clinicNameEn}
                  </h3>
                  <p className="text-xs text-content-secondary font-bangla mt-1">
                    <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? selectedProvider.addressBn : selectedProvider.addressEn}
                  </p>
                  <p className="text-xs font-bold text-accent font-bangla mt-1">
                    {formatNumber((selectedProvider.distanceM / 1000), locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} {isBangla ? 'কিমি দূরে' : 'km away'}
                  </p>
                </div>

                <div className="p-3 bg-app-elevated rounded-xl border border-stroke-subtle flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-content-primary font-bangla">
                      {isBangla ? selectedProvider.serviceNameBn : selectedProvider.serviceNameEn}
                    </div>
                    <div className="text-[11px] text-content-secondary font-bangla">
                      {formatNumber(selectedProvider.durationMinutes, locale)} {isBangla ? 'মিনিট' : 'mins'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold text-accent font-bangla">
                      ৳{formatNumber(selectedProvider.price, locale)}
                    </div>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="md"
                  onClick={() => handleBook(selectedProvider)}
                  className="w-full font-bangla font-bold py-3 text-sm shadow-md"
                >
                  <Calendar className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'সরাসরি বুক করুন' : 'Book Appointment'}
                </Button>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stroke-subtle">
                  <button
                    onClick={() => window.open(buildDirectionsUrl(selectedProvider.lat, selectedProvider.lng), '_blank')}
                    className="p-2 border rounded-lg text-xs font-bangla font-semibold text-center hover:bg-app-elevated cursor-pointer"
                  >
                    <MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'দিকনির্দেশনা' : 'Directions'}
                  </button>
                  <button
                    onClick={() => (window.location.href = buildTelUrl(selectedProvider.phone))}
                    className="p-2 border rounded-lg text-xs font-bangla font-semibold text-center hover:bg-app-elevated cursor-pointer"
                  >
                    <Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'কল করুন' : 'Call'}
                  </button>
                </div>
              </Card>
            )}
          </div>
        )}
        </LoadGate>
      </main>

      {/* Cascading Area Picker Modal */}
      <Modal
        isOpen={areaModalOpen}
        onClose={() => setAreaModalOpen(false)}
        title={isBangla ? 'এলাকা নির্বাচন করুন' : 'Select Location'}
      >
        <div className="space-y-4">

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-content-secondary mb-1">{isBangla ? '১. বিভাগ' : '1. Division'}</label>
              <div className="grid grid-cols-4 gap-1">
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
                    className={`p-1.5 rounded-lg text-xs font-bangla border ${
                      selectedDivisionId === div.id ? 'bg-green-700 text-white font-bold' : 'bg-app-elevated'
                    }`}
                  >
                    {isBangla ? div.nameBn : div.nameEn}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-content-secondary mb-1">{isBangla ? '২. জেলা' : '2. District'}</label>
              <div className="grid grid-cols-3 gap-1 max-h-36 overflow-y-auto p-1 border rounded-lg">
                {availableDistricts.map((dist) => (
                  <button
                    key={dist.id}
                    onClick={() => {
                      setSelectedDistrictId(dist.id);
                      const upazilas = getUpazilasByDistrict(dist.id);
                      const firstUpazila = upazilas[0];
                      if (firstUpazila) setSelectedUpazilaId(firstUpazila.id);
                    }}
                    className={`p-1.5 rounded-md text-xs font-bangla border ${
                      selectedDistrictId === dist.id ? 'bg-green-600 text-white font-bold' : 'bg-app-elevated'
                    }`}
                  >
                    {isBangla ? dist.nameBn : dist.nameEn}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-content-secondary mb-1">{isBangla ? '৩. উপজেলা/থানা' : '3. Upazila/Thana'}</label>
              <div className="grid grid-cols-2 gap-1 max-h-36 overflow-y-auto p-1 border rounded-lg">
                {availableUpazilas.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => setSelectedUpazilaId(u.id)}
                    className={`p-1.5 rounded-md text-xs font-bangla border text-left ${
                      selectedUpazilaId === u.id ? 'bg-app-tinted border-stroke-active font-bold' : 'bg-app-elevated'
                    }`}
                  >
                    {isBangla ? u.nameBn : u.nameEn}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAreaModalOpen(false)}>
              {isBangla ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="primary" size="sm" onClick={handleConfirmAreaPicker}>
              <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'নিশ্চিত করুন' : 'Confirm'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
