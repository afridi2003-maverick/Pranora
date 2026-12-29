import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import {
  ADMIN_ORDER_VIEWS,
  awaitsApproval,
  listAdminOrders,
  needsAdvance,
  type AdminOrder,
  type AdminOrderView,
  type Page as ListPage,
} from '@pranora/api';
import { formatCurrency, formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { useLiveData } from '../../hooks/useLiveData';
import { webApi, WebApiError } from '../../lib/web-api';
import { Btn, Card, Choices, Notice, Page, Row, StatusTag, Txt } from '../payments/kit';

/** What has arrived so far, whether it was the advance or the full price. */
function received(order: AdminOrder): number {
  if (order.payment_status === 'paid') return Number(order.total);
  return order.advance_paid_at ? Number(order.advance_amount ?? 0) : 0;
}

/** Every shop order, for an admin to look at. The shop approves its own orders. */
export function AdminOrders() {
  const { t, locale, isBangla } = useLocale();
  const text = (key: string) => t(`dash-admin:orders.${key}`);
  const [view, setView] = useState<AdminOrderView>('waiting');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [{ items, hasMore }, state] = useLiveData<ListPage<AdminOrder>>(
    (client) => listAdminOrders(client, { view, page }),
    {
      empty: { items: [], hasMore: false },
      sample: { items: [], hasMore: false },
      deps: [view, page],
    }
  );
  useStepBack(state.status, items.length, page, setPage);

  const resendReceipt = async (order: AdminOrder) => {
    setBusy(true);
    let done = '';
    const { error } = await state.save(
      async (client) => {
        const { email } = await webApi<{ email: string }>(client, '/api/admin/orders', {
          method: 'POST',
          body: { orderId: order.id },
        });
        done = t(`dash-work:vendor.orders.email.${email}`);
      },
      (problem) =>
        text(problem instanceof WebApiError && problem.status === 409 ? 'changed' : 'failed')
    );
    setBusy(false);
    setNotice(error ?? done);
  };

  const nameOf = (names?: { name_bn?: string | null; name_en?: string | null } | null) =>
    (isBangla ? names?.name_bn || names?.name_en : names?.name_en || names?.name_bn) ?? '';
  const stateOf = (order: AdminOrder) => {
    if (awaitsApproval(order)) return text('views.waiting');
    if (needsAdvance(order)) return text('views.unpaid');
    return t(`dash-work:vendor.status.${order.status}`);
  };
  const money = (amount: number) => formatCurrency(amount, locale);

  return (
    <Page title={text('title')} subtitle={text('text')}>
      <Choices
        value={view}
        onChange={(value) => {
          setPage(0);
          setNotice(null);
          setView(value);
        }}
        options={ADMIN_ORDER_VIEWS.map((id) => ({ id, label: text(`views.${id}`) }))}
      />
      <Notice text={notice} />
      <LoadGate state={state}>
        {items.length === 0 && <Txt tone="textSecondary">{text('empty')}</Txt>}
        {items.map((order) => {
          const isApproved = !['placed', 'cancelled'].includes(order.status);
          return (
            <Card key={order.id}>
              <Txt size={16} bold>
                {order.code}
              </Txt>
              <View style={{ flexDirection: 'row' }}>
                <StatusTag status={order.status} label={stateOf(order)} />
              </View>
              <Txt size={13} tone="textSecondary">
                {`${formatDateTime(order.created_at, locale)} · ${text('shop')}: ${nameOf(order.shop)}`}
              </Txt>
              <Txt>
                {(order.items ?? [])
                  .map((item) => `${nameOf(item.product)} × ${formatNumber(item.quantity, locale)}`)
                  .join('\n')}
              </Txt>
              <Txt size={13} tone="textSecondary">
                {[
                  order.shipping_address,
                  order.guest_email && `${text('guest')}: ${order.guest_email}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Txt>
              <Row label={t('dash-work:vendor.orders.total')} value={money(Number(order.total))} />
              <Row label={text('received')} value={money(received(order))} />
              <Row
                strong
                label={text('due')}
                value={money(Number(order.total) - received(order))}
              />
              {isApproved && (
                <Txt size={13} tone="textSecondary">
                  {text(order.receipt_sent_at ? 'receiptSent' : 'receiptMissing')}
                </Txt>
              )}
              <Btn
                kind="secondary"
                label={`${t('dash-work:vendor.orders.phone')}: ${order.phone}`}
                onPress={() => void Linking.openURL(`tel:${order.phone}`).catch(() => undefined)}
              />
              {isApproved && (
                <Btn
                  kind="secondary"
                  label={text('resend')}
                  disabled={busy}
                  onPress={() => void resendReceipt(order)}
                />
              )}
            </Card>
          );
        })}
        <Pager page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>
    </Page>
  );
}
