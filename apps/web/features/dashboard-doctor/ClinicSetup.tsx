'use client';

import React, { useState } from 'react';
import {
  getMyClinic,
  getOpeningPeriods,
  listClinicServices,
  listSellableServices,
  saveClinicContact,
  saveClinicService,
  saveOpeningPeriods,
  type ClinicServiceRow,
  type ServiceOption,
} from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import {
  ClinicContactSchema,
  ClinicServiceInputSchema,
  wrongOpeningDay,
  type ClinicServiceInput,
  type OpeningPeriod,
} from '@pranora/validation';
import { DashboardSection, EmptyState, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { readBusinessChoice } from '../../lib/businessChoice';
import { demoWork } from '../../lib/demoWork';
import { CheckField } from '../provider/CheckField';
import { NoClinicNotice } from '../provider/NoClinicNotice';
import { SelectField } from '../provider/SelectField';

interface Contact {
  phone: string;
  address_en: string;
  address_bn: string;
  is_24h: boolean;
  has_emergency: boolean;
  offers_home_visit: boolean;
}

export interface ClinicSetupData {
  locationId: string;
  contact: Contact;
  periods: OpeningPeriod[];
  services: ClinicServiceRow[];
  catalogue: ServiceOption[];
}

const toNumber = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : null);

/** The owner's own clinic page: contact, opening hours, services and prices. */
export function ClinicSetup({ inDetails = false }: { inDetails?: boolean }) {
  const { t } = useLocale();
  const [data, , loadState] = useLiveData<ClinicSetupData | null>(
    async (client) => {
      const clinic = await getMyClinic(client, readBusinessChoice('clinic'));
      if (!clinic) return null;
      const { location, provider } = clinic;
      const [periods, services, catalogue] = await Promise.all([
        getOpeningPeriods(client, location.id),
        listClinicServices(client, location.id),
        listSellableServices(client),
      ]);
      return {
        locationId: location.id,
        contact: {
          phone: location.phone ?? provider.phone,
          address_en: location.address_en ?? '',
          address_bn: location.address_bn ?? '',
          is_24h: location.is_24h,
          has_emergency: location.has_emergency,
          offers_home_visit: location.offers_home_visit,
        },
        periods,
        services,
        catalogue,
      };
    },
    { empty: null, sample: () => demoWork().setup }
  );

  return (
    <>
      {!inDetails && (
        <PageHeading
          title={t('dash-work:clinicSetup.title')}
          text={t('dash-work:clinicSetup.text')}
        />
      )}
      <LoadGate state={loadState}>
        {data ? (
          <div className="space-y-6">
            <ContactCard locationId={data.locationId} saved={data.contact} />
            <HoursCard
              locationId={data.locationId}
              saved={data.periods}
              onSaved={loadState.reload}
            />
            <ServicesCard data={data} onSaved={loadState.reload} />
          </div>
        ) : (
          <NoClinicNotice />
        )}
      </LoadGate>
    </>
  );
}

/** Runs one save and tells the person how it went. */
function useSave() {
  const { t } = useLocale();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save(action: () => Promise<void>, onSaved?: () => void) {
    setBusy(true);
    setProblem(null);
    try {
      await action();
      showToast({ type: 'success', message: t('dash-work:clinicSetup.saved') });
      onSaved?.();
    } catch {
      setProblem(t('dash-work:clinicSetup.failed'));
    } finally {
      setBusy(false);
    }
  }
  return { busy, problem, setProblem, save };
}

function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-base text-danger">
      {text}
    </p>
  ) : null;
}

function ContactCard({ locationId, saved }: { locationId: string; saved: Contact }) {
  const { t } = useLocale();
  const { supabase, isLive } = useSession();
  const [values, setValues] = useState(saved);
  const [invalid, setInvalid] = useState<string[]>([]);
  const { busy, problem, save } = useSave();
  const set = (change: Partial<Contact>) => setValues((prev) => ({ ...prev, ...change }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = ClinicContactSchema.safeParse({
      ...values,
      phone: toAsciiDigits(values.phone),
      address_bn: values.address_bn.trim() || null,
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (!result.success) return;
    void save(async () => {
      if (isLive) await saveClinicContact(supabase, locationId, result.data);
      else demoWork().setup.contact = values;
    });
  }

  return (
    <DashboardSection title={t('dash-work:clinicSetup.contact')}>
      <Card className="p-4 border-stroke-subtle">
        <form className="space-y-4" noValidate onSubmit={submit}>
          <Input
            label={t('dash-work:clinicSetup.phone')}
            type="tel"
            value={values.phone}
            onChange={(e) => set({ phone: e.target.value })}
            error={invalid.includes('phone') ? t('dash-work:clinicSetup.errors.phone') : undefined}
          />
          <Input
            label={t('dash-work:clinicSetup.address')}
            value={values.address_en}
            onChange={(e) => set({ address_en: e.target.value })}
            error={
              invalid.includes('address_en') ? t('dash-work:clinicSetup.errors.address') : undefined
            }
          />
          <Input
            label={t('dash-work:clinicSetup.addressBn')}
            value={values.address_bn}
            onChange={(e) => set({ address_bn: e.target.value })}
            error={
              invalid.includes('address_bn')
                ? t('dash-work:clinicSetup.errors.addressBn')
                : undefined
            }
          />
          <CheckField
            label={t('dash-work:clinicSetup.is24h')}
            checked={values.is_24h}
            onChange={(is_24h) => set({ is_24h })}
          />
          <CheckField
            label={t('dash-work:clinicSetup.emergency')}
            checked={values.has_emergency}
            onChange={(has_emergency) => set({ has_emergency })}
          />
          <CheckField
            label={t('dash-work:clinicSetup.homeVisit')}
            checked={values.offers_home_visit}
            onChange={(offers_home_visit) => set({ offers_home_visit })}
          />
          <Problem text={problem} />
          <Button type="submit" disabled={busy}>
            {t('dash-work:clinicSetup.save')}
          </Button>
        </form>
      </Card>
    </DashboardSection>
  );
}

function HoursCard({
  locationId,
  saved,
  onSaved,
}: {
  locationId: string;
  saved: OpeningPeriod[];
  onSaved: () => void;
}) {
  const { t } = useLocale();
  const { supabase, isLive } = useSession();
  const [periods, setPeriods] = useState(saved);
  const { busy, problem, setProblem, save } = useSave();
  const change = (index: number, next: Partial<OpeningPeriod>) =>
    setPeriods((prev) => prev.map((p, i) => (i === index ? { ...p, ...next } : p)));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const wrong = wrongOpeningDay(periods);
    if (wrong !== null) {
      setProblem(
        t('dash-work:clinicSetup.errors.hours', { day: t(`dash-work:doctor.schedule.days.${wrong}`) })
      );
      return;
    }
    // The saved rows get their ids, so the next save changes them instead of adding more
    void save(async () => {
      if (isLive) await saveOpeningPeriods(supabase, locationId, periods);
      else demoWork().setup.periods = periods;
    }, onSaved);
  }

  return (
    <DashboardSection title={t('dash-work:clinicSetup.hours')}>
      <Card className="p-4 border-stroke-subtle">
        <form className="space-y-4" noValidate onSubmit={submit}>
          <p className="text-sm text-content-secondary">{t('dash-work:clinicSetup.hoursNote')}</p>
          <ul className="divide-y divide-stroke-subtle">
            {periods.map((period, index) => {
              const day = t(`dash-work:doctor.schedule.days.${period.weekday}`);
              return (
                <li key={period.id ?? `day-${period.weekday}`} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-4">
                    <span className="text-base font-semibold text-content-primary">{day}</span>
                    <CheckField
                      label={t(`dash-work:clinicSetup.${period.isOpen ? 'open' : 'closedDay'}`)}
                      checked={period.isOpen}
                      onChange={(isOpen) => change(index, { isOpen })}
                    />
                  </div>
                  {period.isOpen && (
                    <div className="grid grid-cols-2 gap-4">
                      <Input
                        type="time"
                        label={t('dash-work:clinicSetup.openTime')}
                        value={period.openTime}
                        onChange={(e) => change(index, { openTime: e.target.value })}
                      />
                      <Input
                        type="time"
                        label={t('dash-work:clinicSetup.closeTime')}
                        value={period.closeTime}
                        onChange={(e) => change(index, { closeTime: e.target.value })}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Problem text={problem} />
          <Button type="submit" disabled={busy}>
            {t('dash-work:clinicSetup.save')}
          </Button>
        </form>
      </Card>
    </DashboardSection>
  );
}

function ServicesCard({ data, onSaved }: { data: ClinicSetupData; onSaved: () => void }) {
  const { t, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { locationId, services, catalogue } = data;
  const free = catalogue.filter((option) => !services.some((s) => s.serviceId === option.id));

  async function store(input: ClinicServiceInput) {
    if (isLive) return saveClinicService(supabase, locationId, input);
    const { setup } = demoWork();
    const named = [...setup.services].find((s) => s.serviceId === input.serviceId);
    const option = catalogue.find((o) => o.id === input.serviceId);
    setup.services = [
      ...setup.services.filter((s) => s.serviceId !== input.serviceId),
      {
        ...input,
        nameEn: named?.nameEn ?? option?.name_en ?? '',
        nameBn: named?.nameBn ?? option?.name_bn ?? '',
      },
    ].sort((a, b) => a.serviceId - b.serviceId);
  }

  return (
    <DashboardSection title={t('dash-work:clinicSetup.services')}>
      {services.length === 0 ? (
        <EmptyState title={t('dash-work:clinicSetup.noServices')} />
      ) : (
        <ul className="space-y-3">
          {services.map((service) => (
            <li key={service.serviceId}>
              <Card className="p-4 border-stroke-subtle space-y-3">
                <h3 className="text-base font-semibold text-content-primary break-words">
                  {locale === 'bn' ? service.nameBn || service.nameEn : service.nameEn}
                </h3>
                <ServiceForm service={service} store={store} onSaved={onSaved} />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Card className="p-4 border-stroke-subtle space-y-3">
        <h3 className="text-base font-semibold text-content-primary">
          {t('dash-work:clinicSetup.addTitle')}
        </h3>
        {free.length === 0 ? (
          <p className="text-base text-content-secondary">{t('dash-work:clinicSetup.allAdded')}</p>
        ) : (
          <ServiceForm key={services.length} options={free} store={store} onSaved={onSaved} />
        )}
      </Card>
    </DashboardSection>
  );
}

/** Changes a service, or adds one from `options`. */
function ServiceForm({
  service,
  options,
  store,
  onSaved,
}: {
  service?: ClinicServiceRow;
  options?: ServiceOption[];
  store: (input: ClinicServiceInput) => Promise<void>;
  onSaved: () => void;
}) {
  const { t, locale } = useLocale();
  const [serviceId, setServiceId] = useState(service?.serviceId ?? options?.[0]?.id ?? 0);
  const [price, setPrice] = useState(service?.price == null ? '' : String(service.price));
  const [duration, setDuration] = useState(
    service?.durationMin == null ? '' : String(service.durationMin)
  );
  const [isActive, setIsActive] = useState(service?.isActive ?? true);
  const [invalid, setInvalid] = useState<string[]>([]);
  const { busy, problem, save } = useSave();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = ClinicServiceInputSchema.safeParse({
      serviceId,
      price: toNumber(price),
      durationMin: toNumber(duration),
      isActive,
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (result.success) void save(() => store(result.data), onSaved);
  }

  return (
    <form className="space-y-3" noValidate onSubmit={submit}>
      {options && (
        <SelectField
          label={t('dash-work:clinicSetup.service')}
          value={String(serviceId)}
          onChange={(value) => setServiceId(Number(value))}
          options={options.map((option) => ({
            value: String(option.id),
            label: locale === 'bn' ? option.name_bn : option.name_en,
          }))}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={t('dash-work:clinicSetup.price')}
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          error={invalid.includes('price') ? t('dash-work:clinicSetup.errors.price') : undefined}
        />
        <Input
          label={t('dash-work:clinicSetup.duration')}
          inputMode="numeric"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
          error={
            invalid.includes('durationMin') ? t('dash-work:clinicSetup.errors.duration') : undefined
          }
        />
      </div>
      {service && (
        <CheckField
          label={t('dash-work:clinicSetup.active')}
          checked={isActive}
          onChange={setIsActive}
        />
      )}
      <Problem text={problem} />
      <Button type="submit" variant="secondary" disabled={busy}>
        {t(`dash-work:clinicSetup.${options ? 'add' : 'save'}`)}
      </Button>
    </form>
  );
}
