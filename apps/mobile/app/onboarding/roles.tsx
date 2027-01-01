import React, { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { readSignupRoles, reapplyForRole, requestRole, type DashboardKey, type SignupRole } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import type { UserRole } from '@pranora/types';
import { licenceNumberSchema } from '@pranora/validation';
import { AuthField } from '../../features/auth/AuthForm';
import { Btn, Card, Dialog, Loading, Notice, Page, StatusTag, Txt } from '../../features/payments/kit';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';

const ROLES = ['rescuer', 'doctor', 'vendor', 'provider', 'shelter'] as const;
type ListedRole = (typeof ROLES)[number];
type AskedRole = Extract<UserRole, 'rescuer' | 'vet' | 'shelter' | 'provider'>;

const TAG = { verified: 'completed', pending: 'pending', rejected: 'rejected' } as const;

/** The requests behind a dashboard, the most likely one first. */
const BEHIND: Record<ListedRole, AskedRole[]> = {
  rescuer: ['rescuer'],
  shelter: ['shelter'],
  doctor: ['vet', 'provider'],
  vendor: ['provider'],
  provider: ['provider'],
};

/**
 * The work roles a person holds or waits for, same as RoleRequests on the web. Rescuers and vets
 * apply here, businesses have their own form. An admin decides every request.
 */
export default function MobileRolesScreen() {
  const { t } = useLocale();
  const router = useRouter();
  const { apply } = useLocalSearchParams<{ apply?: string }>();
  const { supabase, user, roles, reloadRoles } = useSession();
  const { status, access } = useDashboardAccess();
  const [asking, setAsking] = useState<{ role: AskedRole; again: boolean } | null>(null);
  const [number, setNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const text = (key: string) => t(`dash-core:requests.${key}`);

  const stateOf = (key: DashboardKey) => {
    if (access.allowed.includes(key)) return 'verified';
    if (access.pending.includes(key)) return 'pending';
    return access.rejected.includes(key) ? 'rejected' : 'none';
  };

  const ask = (role: AskedRole, again = false) => {
    setNumber('');
    setError(null);
    setNotice(null);
    setAsking({ role, again });
  };

  // Roles chosen at sign up come first, and their requests open one after the other
  const chosen = readSignupRoles(apply);
  const opened = useRef(new Set<SignupRole>());
  useEffect(() => {
    if (status !== 'ready' || asking || sending) return;
    const following = chosen.find(
      (key) => (key === 'doctor' || key === 'rescuer') && !opened.current.has(key) && stateOf(key) === 'none'
    );
    if (!following) return;
    opened.current.add(following);
    ask(following === 'doctor' ? 'vet' : 'rescuer');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, apply, asking, sending]);

  const send = async () => {
    if (!asking || !user || sending) return;
    const value = number.trim();
    if ((asking.role === 'vet' || value) && !licenceNumberSchema.safeParse(value).success) {
      setError(text('number.invalid'));
      return;
    }
    // Without a project there is nobody to send it to; never claim it was sent
    if (!supabase) {
      setError(text('failed'));
      return;
    }
    setSending(true);
    setError(null);
    try {
      const result = asking.again
        ? await reapplyForRole(supabase, asking.role, value)
        : await requestRole(supabase, user.id, asking.role, value);
      // 23505: already asked, for example on the website. Loading again shows where it stands.
      if (!result.success && result.code !== '23505') {
        setError(text('failed'));
        return;
      }
      await reloadRoles();
      setAsking(null);
      if (result.success) setNotice(text('sent'));
    } catch {
      setError(text('failed'));
    } finally {
      setSending(false);
    }
  };

  if (status === 'loading') return <Loading />;
  if (status === 'error') {
    return (
      <Page title={text('title')}>
        <Notice text={t('dash-core:gate.errorText')} />
        <Btn label={t('common:load.retry')} onPress={() => void reloadRoles()} />
      </Page>
    );
  }

  /** A pet owner needs no approval. */
  const becomeOwner = async () => {
    if (!user || sending) return;
    setNotice(null);
    setSending(true);
    try {
      const result = supabase ? await requestRole(supabase, user.id, 'owner') : null;
      if (!result?.success && result?.code !== '23505') throw new Error(result?.error);
      await reloadRoles();
    } catch {
      setNotice(text('ownerFailed'));
    } finally {
      setSending(false);
    }
  };

  const renderRole = (key: ListedRole) => {
    const state = stateOf(key);
    // Only a rejected request can be sent again. A suspended role is for the admins to restore.
    const again =
      state === 'rejected'
        ? BEHIND[key].find((role) => roles.some((r) => r.role === role && r.status === 'rejected'))
        : undefined;
    return (
      <Card key={key}>
        <Txt size={16} bold>
          {t(`dash-core:roles.${key}`)}
        </Txt>
        {state !== 'none' && (
          <StatusTag status={TAG[state]} label={text(`state.${state}`)} />
        )}
        <Txt tone="textSecondary">
          {text(
            again ? 'againText' : state === 'pending' || state === 'rejected' ? `${state}Text` : `about.${key}`
          )}
        </Txt>
        {state === 'verified' && <Btn label={text('open')} onPress={() => router.navigate('/' as never)} />}
        {again && <Btn label={text('again')} onPress={() => ask(again, true)} />}
        {state === 'none' && (key === 'rescuer' || key === 'doctor') && (
          <Btn label={text('apply')} onPress={() => ask(key === 'rescuer' ? 'rescuer' : 'vet')} />
        )}
        {state === 'none' && key !== 'rescuer' && (
          <Btn
            kind={key === 'doctor' ? 'secondary' : 'primary'}
            label={text(key === 'doctor' ? 'registerClinic' : 'register')}
            onPress={() => router.push((key === 'shelter' ? '/shelter/onboarding' : '/provider/onboarding') as never)}
          />
        )}
      </Card>
    );
  };

  const close = () => !sending && setAsking(null);
  return (
    <Page title={text('title')} subtitle={text(chosen.length > 0 ? 'chosenText' : 'text')}>
      <Notice text={notice} />
      {[...chosen, ...ROLES.filter((key) => !chosen.includes(key))].map(renderRole)}
      <Card>
        <Txt size={16} bold>
          {t('dash-core:roles.consumer')}
        </Txt>
        {stateOf('consumer') !== 'none' && (
          <StatusTag
            status={TAG[stateOf('consumer') as keyof typeof TAG]}
            label={text(`state.${stateOf('consumer')}`)}
          />
        )}
        <Txt tone="textSecondary">{text('about.consumer')}</Txt>
        {stateOf('consumer') === 'none' && (
          <Btn
            kind="secondary"
            label={text('becomeOwner')}
            disabled={sending}
            onPress={() => void becomeOwner()}
          />
        )}
      </Card>
      {asking && (
        <Dialog
          title={
            asking.role === 'rescuer'
              ? text('confirmTitle')
              : t(`dash-core:roles.${asking.role === 'vet' ? 'doctor' : asking.role}`)
          }
          onClose={close}
        >
          <Txt tone="textSecondary">{text(asking.role === 'rescuer' ? 'confirmText' : 'confirmOther')}</Txt>
          <AuthField
            label={text(`number.${asking.role === 'vet' || asking.role === 'rescuer' ? asking.role : 'business'}`)}
            value={number}
            onChangeText={(value) => {
              setNumber(value);
              setError(null);
            }}
            maxLength={40}
          />
          <Txt size={12} tone="textSecondary">
            {text('number.help')}
          </Txt>
          {error && <Txt tone="dangerText">{error}</Txt>}
          <Btn label={text('send')} disabled={sending} onPress={() => void send()} />
          <Btn kind="secondary" label={text('cancel')} disabled={sending} onPress={close} />
        </Dialog>
      )}
    </Page>
  );
}
