import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  awaitsApproval,
  cancelShopOrder,
  canCancelOrder,
  canMarkCashReceived,
  cashDue,
  listShopOrders,
  markCashReceived,
  moveShopOrder,
  needsAdvance,
  nextOrderStatus,
  type MyShop,
  type Page,
  type TypedSupabaseClient,
} from '@pranora/api';
import { formatCurrency, formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { OrderStatusSchema, type OrderStatus, type ShopOrder } from '@pranora/validation';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { PickField } from '../../components/PickField';
import { ReasonDialog } from '../../components/ReasonDialog';
import { useLiveData } from '../../hooks/useLiveData';
import { webApi, WebApiError } from '../../lib/web-api';
import { Btn, Card, Dialog, Notice, Row, StatusTag, Txt } from '../payments/kit';

const STATUSES = ['all', ...OrderStatusSchema.options] as const;

/** What is asked before the change is made. */
type Question = 'approve' | 'cancel' | 'return' | 'cash';

interface OrderManagerProps {
  shop: MyShop;
  /** Shows the orders with this status, without the filter. */
  only?: OrderStatus;
  onChanged?: () => void;
}

/** The shop's orders: approve, send, take the cash, cancel, and email the receipt. */
export function OrderManager({ shop, only, onChanged }: OrderManagerProps) {
  const { t, locale, isBangla } = useLocale();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-work:vendor.orders.${key}`, params);
  const inLink = OrderStatusSchema.safeParse(useLocalSearchParams().status);
  const [status, setStatus] = useState<OrderStatus | 'all'>(
    only ?? (inLink.success ? inLink.data : 'all')
  );
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ question: Question; order: ShopOrder } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [{ items, hasMore }, state] = useLiveData<Page<ShopOrder>>(
    (client) =>
      listShopOrders(client, shop.id, { status: status === 'all' ? undefined : status, page }),
    {
      empty: { items: [], hasMore: false },
      sample: { items: [], hasMore: false },
      deps: [shop.id, status, page],
    }
  );
  useStepBack(state.status, items.length, page, setPage);
  const open = items.find((order) => order.id === openId);

  /** Runs one change and says how it ended. `run` gives the message for when it worked. */
  async function change(run: (client: TypedSupabaseClient) => Promise<string>) {
    setBusy(true);
    let done = '';
    const { error } = await state.save(
      async (client) => {
        done = await run(client);
      },
      (problem) => {
        const hasChanged =
          (problem instanceof WebApiError && problem.status === 409) ||
          (problem instanceof Error && problem.message === 'Order has changed');
        return t(`dash-work:vendor.${hasChanged ? 'changed' : 'failed'}`);
      }
    );
    setBusy(false);
    setAsking(null);
    setOpenId(null);
    setNotice(error ?? done);
    onChanged?.();
  }

  /** The server also emails the buyer: the receipt, or why the order was refused. */
  const decide = (action: 'approve' | 'refuse' | 'receipt', order: ShopOrder, reason?: string) =>
    change(async (client) => {
      const { email } = await webApi<{ email: string }>(client, '/api/shop/orders', {
        method: 'POST',
        body: { orderId: order.id, action, reason },
      });
      const mail = text(`email.${email}`);
      if (action === 'receipt') return mail;
      return `${text(action === 'approve' ? 'approved' : 'refused')} ${mail}`;
    });

  const move = (order: ShopOrder, next: OrderStatus) =>
    change(async (client) => {
      await moveShopOrder(client, order, next);
      return text('updated');
    });

  const cancel = (order: ShopOrder, reason: string) =>
    order.status === 'placed'
      ? decide('refuse', order, reason)
      : change(async (client) => {
          await cancelShopOrder(client, order.id, reason);
          return text('updated');
        });

  /** One dialog at a time: the question takes the place of the details. */
  const ask = (question: Question, order: ShopOrder) => () => {
    setOpenId(null);
    setAsking({ question, order });
  };

  const paymentText = (order: ShopOrder) => {
    if (needsAdvance(order)) return t('services:shop.advance.waitingTitle');
    if (awaitsApproval(order)) return t('services:shop.advance.approvalTitle');
    const method = text(order.payment_method === 'cash' ? 'cash' : 'online');
    return `${method} · ${t(`dash-work:vendor.payment.${order.payment_status}`)}`;
  };
  const money = (amount: number) => formatCurrency(amount, locale);

  const close = () => setAsking(null);

  return (
    <View style={{ gap: 12 }}>
      <Notice text={notice} />
      {!only && (
        <PickField
          label={text('filter')}
          value={status}
          onChange={(value) => {
            setPage(0);
            setNotice(null);
            setStatus(value);
          }}
          options={STATUSES.map((id) => ({
            id,
            label: id === 'all' ? text('all') : t(`dash-work:vendor.status.${id}`),
          }))}
        />
      )}

      <LoadGate state={state}>
        {items.length === 0 && (
          <Card>
            <Txt tone="textSecondary">
              {t(only ? 'dash-work:vendor.overview.noNewOrders' : 'dash-work:vendor.orders.empty')}
            </Txt>
          </Card>
        )}
        {items.map((order) => (
          <Card key={order.id}>
            <OrderHead order={order} />
            <Txt size={13} tone="textSecondary">
              {`${formatDateTime(order.created_at, locale)} · ${text('count', {
                count: formatNumber(
                  (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
                  locale
                ),
              })}`}
            </Txt>
            <Txt size={13} tone="textSecondary">
              {paymentText(order)}
            </Txt>
            <Txt size={18} bold>
              {money(order.total)}
            </Txt>
            {awaitsApproval(order) && (
              <Btn label={text('approve')} disabled={busy} onPress={ask('approve', order)} />
            )}
            <Btn
              kind="secondary"
              label={text('details')}
              onPress={() => {
                setNotice(null);
                setOpenId(order.id);
              }}
            />
          </Card>
        ))}
        <Pager page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      {open && (
        <Dialog title={open.code} onClose={() => setOpenId(null)}>
          <OrderHead order={open} hideCode />
          <Txt bold>{text('customer')}</Txt>
          <Txt>{open.shipping_address}</Txt>
          {open.notes ? <Txt tone="textSecondary">{`${text('notes')}: ${open.notes}`}</Txt> : null}
          <Btn
            kind="secondary"
            label={`${text('phone')}: ${open.phone}`}
            onPress={() => void Linking.openURL(`tel:${open.phone}`).catch(() => undefined)}
          />

          <Txt bold>{text('items')}</Txt>
          {(open.items ?? []).map((item) => (
            <Row
              key={item.id}
              label={`${
                (isBangla ? item.product?.name_bn : item.product?.name_en) ?? text('product')
              } × ${formatNumber(item.quantity, locale)}`}
              value={money(item.unit_price * item.quantity)}
            />
          ))}
          <Row label={text('subtotal')} value={money(open.subtotal)} />
          <Row label={text('deliveryFee')} value={money(open.delivery_fee)} />
          <Row strong label={text('total')} value={money(open.total)} />
          {Number(open.advance_amount ?? 0) > 0 && (open.advance_paid_at || needsAdvance(open)) && (
            <Row
              label={t(`services:shop.advance.${open.advance_paid_at ? 'paid' : 'title'}`)}
              value={money(Number(open.advance_amount))}
            />
          )}
          {open.advance_paid_at && open.payment_status === 'pending' ? (
            <Row
              strong
              label={t('services:shop.advance.onDelivery')}
              value={money(cashDue(open))}
            />
          ) : null}
          <Row label={text('payment')} value={paymentText(open)} />
          {needsAdvance(open) && <Notice text={t('services:shop.advance.notPaid')} />}
          {awaitsApproval(open) && <Notice text={text('waitsForYou')} />}
          {!needsAdvance(open) &&
            open.payment_method !== 'cash' &&
            open.payment_status === 'pending' &&
            nextOrderStatus(open.status) && <Notice text={text('unpaidOnline')} />}

          <OrderActions
            order={open}
            busy={busy}
            onAsk={(question) => ask(question, open)()}
            onMove={(next) => void move(open, next)}
            onReceipt={() => void decide('receipt', open)}
          />
          <Btn kind="secondary" label={text('keep')} onPress={() => setOpenId(null)} />
        </Dialog>
      )}

      {asking?.question === 'approve' && (
        <ConfirmDialog
          title={text('approveTitle')}
          text={text('approveText', { code: asking.order.code })}
          confirmLabel={text('approve')}
          cancelLabel={text('keep')}
          busy={busy}
          onConfirm={() => void decide('approve', asking.order)}
          onClose={close}
        />
      )}
      {asking?.question === 'return' && (
        <ConfirmDialog
          danger
          title={text('returnTitle')}
          text={text('returnText')}
          confirmLabel={text('next.returned')}
          cancelLabel={text('keep')}
          busy={busy}
          onConfirm={() => void move(asking.order, 'returned')}
          onClose={close}
        />
      )}
      {asking?.question === 'cash' && (
        <ConfirmDialog
          title={text('cashTitle')}
          text={text('cashText', {
            code: asking.order.code,
            amount: money(cashDue(asking.order)),
          })}
          confirmLabel={text('cashReceived')}
          cancelLabel={text('keep')}
          busy={busy}
          onConfirm={() =>
            void change(async (client) => {
              await markCashReceived(client, asking.order.id);
              return text('updated');
            })
          }
          onClose={close}
        />
      )}
      {asking?.question === 'cancel' && (
        <ReasonDialog
          title={text('cancelTitle')}
          text={text('cancelText')}
          label={text('cancelReason')}
          confirmLabel={text('cancel')}
          cancelLabel={text('keep')}
          busy={busy}
          onConfirm={(reason) => void cancel(asking.order, reason)}
          onClose={close}
        />
      )}
    </View>
  );
}

function OrderHead({ order, hideCode = false }: { order: ShopOrder; hideCode?: boolean }) {
  const { t } = useLocale();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {!hideCode && (
        <View style={{ flexGrow: 1 }}>
          <Txt size={16} bold>
            {order.code}
          </Txt>
        </View>
      )}
      <StatusTag status={order.status} label={t(`dash-work:vendor.status.${order.status}`)} />
    </View>
  );
}

/** The steps this order allows now. The database checks them again. */
function OrderActions({
  order,
  busy,
  onAsk,
  onMove,
  onReceipt,
}: {
  order: ShopOrder;
  busy: boolean;
  onAsk: (question: Question) => void;
  onMove: (next: OrderStatus) => void;
  onReceipt: () => void;
}) {
  const { t } = useLocale();
  const text = (key: string) => t(`dash-work:vendor.orders.${key}`);
  const next = nextOrderStatus(order.status);
  return (
    <View style={{ gap: 8 }}>
      {awaitsApproval(order) && (
        <Btn label={text('approve')} disabled={busy} onPress={() => onAsk('approve')} />
      )}
      {next && (
        <Btn
          kind={next === 'returned' ? 'secondary' : 'primary'}
          label={text(`next.${next}`)}
          disabled={busy}
          onPress={() => (next === 'returned' ? onAsk('return') : onMove(next))}
        />
      )}
      {canMarkCashReceived(order) && (
        <Btn
          kind="secondary"
          label={text('cashReceived')}
          disabled={busy}
          onPress={() => onAsk('cash')}
        />
      )}
      {next && (
        <Btn
          kind="secondary"
          label={text(order.receipt_sent_at ? 'resendReceipt' : 'sendReceipt')}
          disabled={busy}
          onPress={onReceipt}
        />
      )}
      {canCancelOrder(order.status) && (
        <Btn kind="danger" label={text('cancel')} disabled={busy} onPress={() => onAsk('cancel')} />
      )}
    </View>
  );
}
