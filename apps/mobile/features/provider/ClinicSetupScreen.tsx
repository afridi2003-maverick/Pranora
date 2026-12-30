import React, { useState } from 'react';
import { View } from 'react-native';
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
  type TypedSupabaseClient,
} from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import {
  ClinicContactSchema,
  ClinicServiceInputSchema,
  wrongOpeningDay,
  type OpeningPeriod,
} from '@pranora/validation';
import { BusinessPicker } from '../../components/BusinessPicker';
import { EmptyCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { SwitchRow } from '../../components/SwitchRow';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { readBusinessChoice } from '../../lib/businessChoice';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Choices, Notice, Page, Txt } from '../payments/kit';
import { NoClinicNotice } from './NoClinicNotice';

interface Contact {
  phone: string;
  address_en: string;
  address_bn: string;
  is_24h: boolean;
  has_emergency: boolean;
  offers_home_visit: boolean;
}

interface Setup {
  locationId: string;
  contact: Contact;
  periods: OpeningPeriod[];
  services: ClinicServiceRow[];
  catalogue: ServiceOption[];
}

const toNumber = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : null);

/** The owner's own clinic page: contact, opening hours, services and prices. */
export function ClinicSetupScreen() {
  return (
    <BusinessPicker kind="clinic">
      <ClinicSetup />
    </BusinessPicker>
  );
}

function ClinicSetup() {
  const { t } = useLocale();
  const [data, state] = useLiveData<Setup | null>(
    async (client) => {
      const clinic = await getMyClinic(client, await readBusinessChoice('clinic'));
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
    { empty: null, sample: null }
  );

  return (
    <LoadGate state={state}>
      <Page title={t('dash-work:clinicSetup.title')} subtitle={t('dash-work:clinicSetup.text')}>
        {data ? (
          <>
            <ContactCard data={data} save={state.save} />
            {/* A saved day gets an id, and the form starts again from the saved rows */}
            <HoursCard key={data.periods.map((p) => p.id).join()} data={data} save={state.save} />
            <ServicesCard data={data} save={state.save} />
          </>
        ) : (
          <NoClinicNotice />
        )}
      </Page>
    </LoadGate>
  );
}

interface CardProps {
  data: Setup;
  save: LiveState['save'];
}

/** Runs one save and keeps the message to show for it. */
function useSave(save: LiveState['save']) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const run = async (action: (client: TypedSupabaseClient) => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    const { error } = await save(action, () => t('dash-work:clinicSetup.failed'));
    setBusy(false);
    setNotice(error ?? t('dash-work:clinicSetup.saved'));
  };
  return { busy, notice, setNotice, run };
}

function ContactCard({ data, save }: CardProps) {
  const { t } = useLocale();
  const [values, setValues] = useState(data.contact);
  const [invalid, setInvalid] = useState<string[]>([]);
  const { busy, notice, run } = useSave(save);
  const text = (key: string) => t(`dash-work:clinicSetup.${key}`);
  const set = (change: Partial<Contact>) => setValues((prev) => ({ ...prev, ...change }));

  const submit = () => {
    const result = ClinicContactSchema.safeParse({
      ...values,
      phone: toAsciiDigits(values.phone),
      address_bn: values.address_bn.trim() || null,
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (result.success) void run((client) => saveClinicContact(client, data.locationId, result.data));
  };

  return (
    <Card>
      <Txt size={16} bold>
        {text('contact')}
      </Txt>
      <AuthField
        label={text('phone')}
        keyboardType="phone-pad"
        value={values.phone}
        onChangeText={(phone) => set({ phone })}
        error={invalid.includes('phone') ? text('errors.phone') : undefined}
      />
      <AuthField
        label={text('address')}
        value={values.address_en}
        onChangeText={(address_en) => set({ address_en })}
        error={invalid.includes('address_en') ? text('errors.address') : undefined}
      />
      <AuthField
        label={text('addressBn')}
        value={values.address_bn}
        onChangeText={(address_bn) => set({ address_bn })}
        error={invalid.includes('address_bn') ? text('errors.addressBn') : undefined}
      />
      <SwitchRow label={text('is24h')} value={values.is_24h} onChange={(is_24h) => set({ is_24h })} />
      <SwitchRow
        label={text('emergency')}
        value={values.has_emergency}
        onChange={(has_emergency) => set({ has_emergency })}
      />
      <SwitchRow
        label={text('homeVisit')}
        value={values.offers_home_visit}
        onChange={(offers_home_visit) => set({ offers_home_visit })}
      />
      <Notice text={notice} />
      <Btn label={text('save')} disabled={busy} onPress={submit} />
    </Card>
  );
}

function HoursCard({ data, save }: CardProps) {
  const { t } = useLocale();
  const [periods, setPeriods] = useState(data.periods);
  const { busy, notice, setNotice, run } = useSave(save);
  const text = (key: string, params?: Record<string, string>) => t(`dash-work:clinicSetup.${key}`, params);
  const dayName = (weekday: number) => t(`dash-work:doctor.schedule.days.${weekday}`);
  const change = (index: number, next: Partial<OpeningPeriod>) =>
    setPeriods((prev) => prev.map((p, i) => (i === index ? { ...p, ...next } : p)));

  const submit = () => {
    const typed = periods.map((p) => ({
      ...p,
      openTime: toAsciiDigits(p.openTime.trim()),
      closeTime: toAsciiDigits(p.closeTime.trim()),
    }));
    const wrong = wrongOpeningDay(typed);
    if (wrong !== null) setNotice(text('errors.hours', { day: dayName(wrong) }));
    else void run((client) => saveOpeningPeriods(client, data.locationId, typed));
  };

  return (
    <Card>
      <Txt size={16} bold>
        {text('hours')}
      </Txt>
      <Txt tone="textSecondary">{text('hoursNote')}</Txt>
      {periods.map((period, index) => (
        <View key={period.id ?? `day-${period.weekday}`} style={{ gap: 8 }}>
          <SwitchRow
            label={`${dayName(period.weekday)} · ${text(period.isOpen ? 'open' : 'closedDay')}`}
            value={period.isOpen}
            onChange={(isOpen) => change(index, { isOpen })}
          />
          {period.isOpen && (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <AuthField
                  label={text('openTime')}
                  placeholder="09:00"
                  maxLength={5}
                  value={period.openTime}
                  onChangeText={(openTime) => change(index, { openTime })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AuthField
                  label={text('closeTime')}
                  placeholder="18:00"
                  maxLength={5}
                  value={period.closeTime}
                  onChangeText={(closeTime) => change(index, { closeTime })}
                />
              </View>
            </View>
          )}
        </View>
      ))}
      <Notice text={notice} />
      <Btn label={text('save')} disabled={busy} onPress={submit} />
    </Card>
  );
}

function ServicesCard({ data, save }: CardProps) {
  const { t, locale } = useLocale();
  const free = data.catalogue.filter((option) => !data.services.some((s) => s.serviceId === option.id));
  return (
    <>
      <Txt size={16} bold>
        {t('dash-work:clinicSetup.services')}
      </Txt>
      {data.services.length === 0 && (
        <EmptyCard title={t('dash-work:clinicSetup.noServices')} />
      )}
      {data.services.map((service) => (
        <Card key={service.serviceId}>
          <Txt size={15} bold>
            {locale === 'bn' ? service.nameBn || service.nameEn : service.nameEn}
          </Txt>
          <ServiceForm locationId={data.locationId} service={service} save={save} />
        </Card>
      ))}
      <Card>
        <Txt size={15} bold>
          {t('dash-work:clinicSetup.addTitle')}
        </Txt>
        {free.length === 0 ? (
          <Txt>{t('dash-work:clinicSetup.allAdded')}</Txt>
        ) : (
          <ServiceForm key={data.services.length} locationId={data.locationId} options={free} save={save} />
        )}
      </Card>
    </>
  );
}

/** Changes a service, or adds one from `options`. */
function ServiceForm({
  locationId,
  service,
  options,
  save,
}: {
  locationId: string;
  service?: ClinicServiceRow;
  options?: ServiceOption[];
  save: LiveState['save'];
}) {
  const { t, locale } = useLocale();
  const [serviceId, setServiceId] = useState(service?.serviceId ?? options?.[0]?.id ?? 0);
  const [price, setPrice] = useState(service?.price == null ? '' : String(service.price));
  const [duration, setDuration] = useState(service?.durationMin == null ? '' : String(service.durationMin));
  const [isActive, setIsActive] = useState(service?.isActive ?? true);
  const [invalid, setInvalid] = useState<string[]>([]);
  const { busy, notice, run } = useSave(save);
  const text = (key: string) => t(`dash-work:clinicSetup.${key}`);

  const submit = () => {
    const result = ClinicServiceInputSchema.safeParse({
      serviceId,
      price: toNumber(price),
      durationMin: toNumber(duration),
      isActive,
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (result.success) void run((client) => saveClinicService(client, locationId, result.data));
  };

  return (
    <>
      {options && (
        <Choices
          value={String(serviceId)}
          onChange={(id) => setServiceId(Number(id))}
          options={options.map((option) => ({
            id: String(option.id),
            label: locale === 'bn' ? option.name_bn : option.name_en,
          }))}
        />
      )}
      <AuthField
        label={text('price')}
        keyboardType="decimal-pad"
        value={price}
        onChangeText={setPrice}
        error={invalid.includes('price') ? text('errors.price') : undefined}
      />
      <AuthField
        label={text('duration')}
        keyboardType="number-pad"
        value={duration}
        onChangeText={setDuration}
        error={invalid.includes('durationMin') ? text('errors.duration') : undefined}
      />
      {service && <SwitchRow label={text('active')} value={isActive} onChange={setIsActive} />}
      <Notice text={notice} />
      <Btn kind="secondary" label={text(options ? 'add' : 'save')} disabled={busy} onPress={submit} />
    </>
  );
}
