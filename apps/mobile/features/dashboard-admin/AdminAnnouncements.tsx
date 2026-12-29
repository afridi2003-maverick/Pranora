import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AppTextField } from '../../components/ui';
import { useSession } from '../../hooks/useSession';
import { AUDIENCE_ROLES, type AudienceRole } from '../../lib/adminLists';
import { webApi, WebApiError } from '../../lib/web-api';
import { Btn, Card, Choices, Notice, Page, Txt } from '../payments/kit';

const EMPTY = { title_bn: '', title_en: '', body_bn: '', body_en: '' };

/** A message in the app to everyone, or only to some roles. */
export function AdminAnnouncements() {
  const { t, locale } = useLocale();
  const { supabase } = useSession();
  const text = (key: string, params?: Record<string, string>) => t(`admin:announce.${key}`, params);
  const [values, setValues] = useState(EMPTY);
  /** No roles means everyone. */
  const [roles, setRoles] = useState<AudienceRole[]>([]);
  const [isForEveryone, setIsForEveryone] = useState(true);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const field = (name: keyof typeof EMPTY, label: string, maxLength: number) => ({
    label: text(label),
    value: values[name],
    maxLength,
    onChangeText: (value: string) => setValues((prev) => ({ ...prev, [name]: value })),
  });

  const choose = (id: AudienceRole | 'everyone') => {
    if (id === 'everyone') {
      setIsForEveryone(!isForEveryone);
      setRoles([]);
      return;
    }
    setIsForEveryone(false);
    setRoles(AUDIENCE_ROLES.filter((other) => (other === id) !== roles.includes(other)));
  };

  // The same text the server sends: a missing language falls back to the other one
  const title = { bn: values.title_bn.trim(), en: values.title_en.trim() };
  const body = { bn: values.body_bn.trim(), en: values.body_en.trim() };
  const preview = [
    `${title.bn || title.en}\n${body.bn || body.en}`,
    `${title.en || title.bn}\n${body.en || body.bn}`,
  ].filter((item, index, all) => all.indexOf(item) === index);

  const askToSend = () => {
    if (!(title.bn || title.en) || !(body.bn || body.en)) setNotice(text('required'));
    else if (!isForEveryone && !roles.length) setNotice(text('chooseRole'));
    else {
      setNotice(null);
      setIsConfirming(true);
    }
  };

  const send = async () => {
    setIsSending(true);
    try {
      if (!supabase) throw new Error('No server is set up');
      const { recipients } = await webApi<{ recipients: number }>(
        supabase,
        '/api/admin/announcements',
        { method: 'POST', body: { ...values, ...(!isForEveryone && { roles }) } }
      );
      if (recipients) {
        setNotice(text('sent', { count: formatNumber(recipients, locale) }));
        setValues(EMPTY);
      } else {
        setNotice(text('noOne'));
      }
    } catch (error) {
      // Part of the list may already be notified, and the server says how many
      const code = error instanceof WebApiError ? error.code : null;
      setNotice(code?.includes('notified before') ? code : t('common:load.actionFailed'));
    } finally {
      setIsSending(false);
      setIsConfirming(false);
    }
  };

  const sendLabel = text(isForEveryone ? 'send' : 'sendRoles');
  return (
    <Page title={t('dash-admin:nav.announcements')} subtitle={text('subtitle')}>
      <Card>
        <Txt bold>{text('audience')}</Txt>
        <Choices<AudienceRole | 'everyone'>
          value={isForEveryone ? ['everyone'] : roles}
          onChange={choose}
          options={[
            { id: 'everyone', label: text('everyone') },
            ...AUDIENCE_ROLES.map((id) => ({ id, label: t(`dash-core:roles.${id}`) })),
          ]}
        />
        <Txt size={13} tone="textSecondary">
          {text('audienceHelp')}
        </Txt>
      </Card>
      <AppTextField {...field('title_bn', 'titleBn', 120)} />
      <AppTextField {...field('title_en', 'titleEn', 120)} />
      <AppTextField {...field('body_bn', 'bodyBn', 1000)} multiline />
      <AppTextField {...field('body_en', 'bodyEn', 1000)} multiline />
      <Notice text={notice} />
      <Btn
        label={isSending ? text('sending') : sendLabel}
        disabled={isSending}
        onPress={askToSend}
      />

      {isConfirming && (
        <ConfirmDialog
          title={text(isForEveryone ? 'confirmTitle' : 'confirmRolesTitle')}
          text={[
            isForEveryone
              ? text('confirm')
              : text('confirmRoles', {
                  roles: roles.map((role) => t(`dash-core:roles.${role}`)).join(', '),
                }),
            ...preview,
          ].join('\n\n')}
          confirmLabel={sendLabel}
          busy={isSending}
          onConfirm={() => void send()}
          onClose={() => setIsConfirming(false)}
        />
      )}
    </Page>
  );
}
