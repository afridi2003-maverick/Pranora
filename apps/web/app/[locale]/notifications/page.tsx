'use client';

import Link from 'next/link';
import React, { useState } from 'react';
import { formatDate, formatNumber, useLocale } from '@pranora/i18n';
import {
  Bell,
  Button,
  CalendarCheck,
  Check,
  Siren,
  Syringe,
  X,
  type LucideIcon,
} from '@pranora/ui';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationItem,
} from '@pranora/api';
import { useSession } from '../../../hooks/useSession';
import { useToast } from '../../../components/ToastProvider';
import { useLiveData } from '../../../hooks/useLiveData';
import { useUnreadNotifications } from '../../../hooks/useUnreadNotifications';
import { LoadGate } from '../../../components/LoadGate';
import { PushSettingsCard } from '../../../features/notifications';
import {
  EmptyState,
  FilterTabs,
  IconTile,
  PageHeading,
} from '../../../components/dashboard';

// Shown only in demo mode
const MOCK_NOTIFICATIONS: NotificationItem[] = [
  {
    id: '1',
    userId: 'mock-user-1',
    titleBn: 'জরুরি উদ্ধার রিপোর্ট',
    titleEn: 'Urgent Rescue Report',
    bodyBn: 'ধানমন্ডি লেক এলাকায় আহত বিড়ালের রিপোর্ট পাওয়া গেছে — দ্রুত মনোযোগ দিন।',
    bodyEn: 'Injured cat reported near Dhanmondi Lake area — needs immediate attention.',
    data: { screen: 'rescue', id: 'rsc-001' },
    channel: 'in_app',
    readAt: null,
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
  },
  {
    id: '2',
    userId: 'mock-user-1',
    titleBn: 'বুকিং নিশ্চিত হয়েছে',
    titleEn: 'Booking Confirmed',
    bodyBn: 'আপনার ভেট ক্লিনিক ভিজিট বুকিং (PRN-24K7Q9) সফলভাবে নিশ্চিত হয়েছে।',
    bodyEn: 'Your clinic visit booking (PRN-24K7Q9) has been confirmed.',
    data: { screen: 'booking', id: 'PRN-24K7Q9' },
    channel: 'in_app',
    readAt: null,
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
  {
    id: '3',
    userId: 'mock-user-1',
    titleBn: 'টিকার স্মরণিকা',
    titleEn: 'Vaccine Reminder',
    bodyBn: 'মাইলোর র্যাবিস টিকার নির্ধারিত তারিখ আগামী পরশু।',
    bodyEn: "Milo's Rabies booster vaccine is due in 2 days.",
    data: { screen: 'health', petId: 'pet-001' },
    channel: 'in_app',
    readAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    isRead: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
];

/** Which icon belongs to the screen a notification is about. */
const SCREEN_ICONS: Record<string, LucideIcon> = {
  rescue: Siren,
  booking: CalendarCheck,
  health: Syringe,
};

/** The page where a notice about an order can be acted on. */
const ORDER_PAGES: Record<string, string> = {
  order_to_approve: 'dashboard/vendor/orders?status=placed',
  order_waiting: 'shop/orders',
  order_confirmed: 'shop/orders',
};

export default function NotificationsPage() {
  const { t, isBangla, locale } = useLocale();
  const { showToast } = useToast();
  const { supabase, user, isLive } = useSession();
  const [items, setItems, loadState] = useLiveData<NotificationItem[]>(
    (client) => listNotifications(client, user!.id, { limit: 50 }),
    { empty: [], sample: MOCK_NOTIFICATIONS }
  );
  const { adjust, reload: reloadUnread } = useUnreadNotifications();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const filteredItems = items.filter((item) => (filter === 'unread' ? !item.isRead : true));

  const countUnread = (list: NotificationItem[]) => list.filter((item) => !item.isRead).length;
  const unreadCount = countUnread(items);

  /** Updates the list at once, and puts it back if the server refuses. */
  const change = async (
    update: (prev: NotificationItem[]) => NotificationItem[],
    save: () => Promise<void>
  ) => {
    const before = items;
    setItems(update);
    adjust(countUnread(update(before)) - countUnread(before));
    if (!isLive) return;
    try {
      await save();
    } catch {
      setItems(before);
      showToast({ type: 'emergency', message: t('common:load.actionFailed') });
    } finally {
      reloadUnread();
    }
  };

  const asRead = (item: NotificationItem) => ({
    ...item,
    isRead: true,
    readAt: new Date().toISOString(),
  });

  const handleMarkAsRead = (id: string) =>
    change(
      (prev) => prev.map((item) => (item.id === id ? asRead(item) : item)),
      () => markNotificationAsRead(supabase, id)
    );

  const handleMarkAllRead = () =>
    change(
      (prev) => prev.map(asRead),
      () => markAllNotificationsAsRead(supabase, user!.id)
    );

  const handleDelete = (id: string) =>
    change(
      (prev) => prev.filter((item) => item.id !== id),
      () => deleteNotification(supabase, id)
    );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading title={t('notifications:pageTitle')} text={t('notifications:subtitle')} />
        {unreadCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
            onClick={handleMarkAllRead}
          >
            {t('notifications:markAllRead')}
          </Button>
        )}
      </div>

      <PushSettingsCard />

      <LoadGate state={loadState}>
        <FilterTabs
          label={t('notifications:filter')}
          options={[
            { value: 'all', label: t('notifications:all') },
            {
              value: 'unread',
              label: t('notifications:unread', { count: formatNumber(unreadCount, locale) }),
            },
          ]}
          value={filter}
          onChange={setFilter}
        />

        {filteredItems.length === 0 ? (
          <EmptyState title={t('notifications:empty')} text={t('notifications:emptyText')} />
        ) : (
          <ul className="space-y-3">
            {filteredItems.map((item) => {
              const title = isBangla ? item.titleBn : item.titleEn;
              const body = isBangla ? item.bodyBn : item.bodyEn;
              const isUrgent = item.data?.screen === 'rescue';

              return (
                <li
                  key={item.id}
                  className={`rounded-2xl border bg-app-card p-5 ${
                    item.isRead ? 'border-stroke-subtle' : 'border-stroke-medium shadow-1'
                  }`}
                >
                  {/* Opening a notification marks it as read */}
                  <button
                    type="button"
                    aria-disabled={item.isRead}
                    onClick={() => !item.isRead && handleMarkAsRead(item.id)}
                    className={`flex w-full items-start gap-4 text-left ${
                      item.isRead ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <IconTile
                      Icon={SCREEN_ICONS[String(item.data?.screen)] ?? Bell}
                      tone={isUrgent ? 'danger' : 'default'}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="break-words text-base font-semibold text-content-primary">
                          {title}
                        </span>
                        {!item.isRead && (
                          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-green-500">
                            <span className="sr-only">{t('notifications:isUnread')}</span>
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-base text-content-primary">{body}</span>
                    </span>
                  </button>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-content-secondary">
                    <span>{formatDate(item.createdAt, locale)}</span>
                    <div className="flex items-center gap-1">
                      {ORDER_PAGES[String(item.data?.type)] && (
                        <Link
                          href={`/${locale}/${ORDER_PAGES[String(item.data?.type)]}`}
                          className="inline-flex min-h-[48px] items-center px-3 text-base font-semibold text-accent"
                        >
                          {t('dash-work:vendor.orders.fromNotice')}
                        </Link>
                      )}
                      {!item.isRead && (
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                          onClick={() => handleMarkAsRead(item.id)}
                        >
                          {t('notifications:markRead')}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-w-[48px]"
                        aria-label={`${t('common:actions.delete')}: ${title}`}
                        onClick={() => handleDelete(item.id)}
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </LoadGate>
    </>
  );
}
