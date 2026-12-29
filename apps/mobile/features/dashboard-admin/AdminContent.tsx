import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import type { TypedSupabaseClient } from '@pranora/api';
import { formatNumber, useLocale } from '@pranora/i18n';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { useLiveData } from '../../hooks/useLiveData';
import { webApi, WebApiError } from '../../lib/web-api';
import { Btn, Card, Choices, Notice, Page, StatusTag, Txt } from '../payments/kit';

const PAGE_SIZE = 15;
const NOTHING = { items: [], total: 0 };
const TABS = ['adoption', 'rescue', 'reviews', 'providers', 'suggestions'] as const;
type Tab = (typeof TABS)[number];
type Action = 'approve' | 'reject' | 'hide' | 'unhide';

/** The columns this screen reads. Each kind of content has only some of them. */
interface ContentItem {
  id: string;
  status?: string;
  verification?: string;
  is_hidden?: boolean;
  title_bn?: string | null;
  title_en?: string | null;
  name_bn?: string | null;
  name_en?: string | null;
  name?: string | null;
  address?: string | null;
  phone?: string | null;
  comment?: string | null;
  description?: string | null;
  species?: string | null;
}

/** In which states the server allows each action. It checks again. */
const ALLOWED: Record<Exclude<Tab, 'reviews'>, Record<'approve' | 'reject', string[]>> = {
  adoption: {
    approve: ['draft', 'withdrawn', 'removed'],
    reject: ['draft', 'available', 'withdrawn'],
  },
  rescue: { approve: ['submitted', 'rejected'], reject: ['submitted', 'under_review'] },
  suggestions: {
    approve: ['draft', 'pending', 'rejected'],
    reject: ['draft', 'pending', 'verified'],
  },
  providers: {
    approve: ['draft', 'pending', 'rejected', 'suspended'],
    reject: ['draft', 'pending', 'verified', 'suspended'],
  },
};

function describe(tab: Tab, item: ContentItem): { state: string; actions: Action[] } {
  if (tab === 'reviews') {
    return item.is_hidden
      ? { state: 'hidden', actions: ['unhide'] }
      : { state: 'visible', actions: ['hide'] };
  }
  const state = String(tab === 'providers' ? item.verification : item.status);
  return {
    state,
    actions: (['approve', 'reject'] as const).filter((action) =>
      ALLOWED[tab][action].includes(state)
    ),
  };
}

/** Everything people posted, for an admin to approve, reject, hide or delete. */
export function AdminContent() {
  const { t, locale, isBangla } = useLocale();
  const text = (key: string, params?: Record<string, string>) => t(`admin:content.${key}`, params);
  const inLink = useLocalSearchParams().tab;
  const [tab, setTab] = useState<Tab>(TABS.find((value) => value === inLink) ?? 'adoption');
  const [page, setPage] = useState(0);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [{ items, total }, state] = useLiveData<{ items: ContentItem[]; total: number }>(
    (client) =>
      webApi(client, `/api/admin/content?type=${tab}&page=${page + 1}&pageSize=${PAGE_SIZE}`),
    { empty: NOTHING, sample: NOTHING, deps: [tab, page] }
  );
  useStepBack(state.status, items.length, page, setPage);

  const change = async (
    run: (client: TypedSupabaseClient) => Promise<unknown>,
    conflict: 'changed' | 'inUse'
  ) => {
    setBusy(true);
    const { error } = await state.save(
      async (client) => {
        await run(client);
      },
      (problem) =>
        problem instanceof WebApiError && problem.status === 409
          ? text(conflict)
          : t('common:load.actionFailed')
    );
    setBusy(false);
    setDeleteId(null);
    setNotice(error ?? text('saved'));
  };

  const nameOf = (item: ContentItem) =>
    (isBangla ? item.title_bn || item.name_bn : item.title_en || item.name_en) ||
    item.title_en ||
    item.title_bn ||
    item.name_en ||
    item.name_bn ||
    item.name ||
    item.comment ||
    item.description ||
    item.species ||
    item.id;

  return (
    <Page
      title={t('dash-admin:nav.content')}
      subtitle={text('total', { count: formatNumber(total, locale) })}
    >
      <Choices
        value={tab}
        onChange={(value) => {
          setPage(0);
          setNotice(null);
          setTab(value);
        }}
        options={TABS.map((id) => ({ id, label: text(`tabs.${id}`) }))}
      />
      <Notice text={notice} />
      <LoadGate state={state}>
        {items.length === 0 && <Txt tone="textSecondary">{text('empty')}</Txt>}
        {items.map((item) => {
          const { state: now, actions } = describe(tab, item);
          return (
            <Card key={item.id}>
              <Txt size={16} bold>
                {nameOf(item)}
              </Txt>
              {tab === 'suggestions' && (
                <Txt size={13} tone="textSecondary">
                  {[item.address, item.phone].filter(Boolean).join(' · ')}
                </Txt>
              )}
              <View style={{ flexDirection: 'row' }}>
                <StatusTag status={now} label={text(`state.${now}`)} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {actions.map((action) => (
                  <Btn
                    key={action}
                    flex
                    kind={action === 'approve' ? 'primary' : 'secondary'}
                    label={text(`action.${action}`)}
                    disabled={busy}
                    onPress={() =>
                      void change(
                        (client) =>
                          webApi(client, '/api/admin/content', {
                            method: 'PATCH',
                            body: { type: tab, id: item.id, action },
                          }),
                        'changed'
                      )
                    }
                  />
                ))}
                <Btn
                  flex
                  kind="danger"
                  label={text('action.delete')}
                  disabled={busy}
                  onPress={() => setDeleteId(item.id)}
                />
              </View>
            </Card>
          );
        })}
        <Pager
          page={page}
          hasMore={(page + 1) * PAGE_SIZE < total}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onChange={setPage}
        />
      </LoadGate>

      {deleteId && (
        <ConfirmDialog
          danger
          title={text('deleteTitle')}
          text={text('deleteText')}
          confirmLabel={text('action.delete')}
          busy={busy}
          onConfirm={() =>
            void change(
              (client) =>
                webApi(client, `/api/admin/content?type=${tab}&id=${deleteId}`, {
                  method: 'DELETE',
                }),
              'inUse'
            )
          }
          onClose={() => setDeleteId(null)}
        />
      )}
    </Page>
  );
}
