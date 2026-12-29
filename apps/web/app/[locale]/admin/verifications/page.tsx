'use client';

/**
 * apps/web/app/[locale]/admin/verifications/page.tsx
 * Task: ADM-1 — Admin verification of vets, shelters, rescuers, adoption listers
 * Owner: Afridi | Sprint: S4
 */

import React, { useEffect, useState } from 'react';
import { formatNumber, formatRelativeDate, pickLocale, useLocale, type Locale } from '@pranora/i18n';
import { Button, Card, Chip, FileText, House, Modal, Textarea, User } from '@pranora/ui';
import {
  getDocumentLink,
  isStoredDocument,
  listPendingBusinesses,
  listPendingProviders,
  listPendingRoleRequests,
  type PendingBusiness,
  type VerifiableRole,
  type PendingRoleRequest,
  type ProviderPendingDoc,
} from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { EmptyState, FilterTabs, PageHeading } from '../../../../components/dashboard';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';
import { demoState } from '../../../../lib/demoAdmin';

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

const DOC_TYPE_LABEL: Record<string, { bn: string; en: string }> = {
  bvc_certificate: { bn: 'BVC সনদপত্র', en: 'BVC Certificate' },
  trade_license: { bn: 'ট্রেড লাইসেন্স', en: 'Trade License' },
  nid: { bn: 'জাতীয় পরিচয়পত্র', en: 'National ID' },
};

// ─────────────────────────────────────────────
// Confirm Modal
// ─────────────────────────────────────────────

interface ConfirmModalProps {
  isOpen: boolean;
  type: 'role' | 'provider' | 'business';
  action: 'approve' | 'reject' | null;
  targetName: string;
  locale: Locale;
  onConfirm: (note: string) => void;
  onClose: () => void;
  loading: boolean;
}

function ConfirmModal({
  isOpen,
  type,
  action,
  targetName,
  locale,
  onConfirm,
  onClose,
  loading,
}: ConfirmModalProps) {
  const { t: translate } = useLocale();
  const [note, setNote] = useState('');
  const isApprove = action === 'approve';

  const bn = {
    approveTitle: 'যাচাই অনুমোদন করবেন?',
    rejectTitle: 'যাচাই প্রত্যাখ্যান করবেন?',
    notePlaceholder: 'প্রত্যাখ্যানের কারণ লিখুন...',
    confirm: 'নিশ্চিত করুন',
    cancel: 'বাতিল',
  };
  const en = {
    approveTitle: 'Approve Verification?',
    rejectTitle: 'Reject Verification?',
    notePlaceholder: 'Enter rejection reason...',
    confirm: 'Confirm',
    cancel: 'Cancel',
  };
  const t = locale === 'bn' ? bn : en;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isApprove ? t.approveTitle : t.rejectTitle}>
      <div className="space-y-4">
        <p id="verify-text" className="text-base text-content-secondary">
          {translate(
            `dash-admin:verify.${action ?? 'approve'}${{ role: 'Role', provider: 'Document', business: 'Business' }[type]}`,
            { name: targetName }
          )}
        </p>
        {!isApprove && type !== 'business' && (
          <Textarea
            aria-labelledby="verify-text"
            placeholder={t.notePlaceholder}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
          />
        )}
        <div className="flex gap-3 justify-end">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {t.cancel}
          </Button>
          <Button
            variant={isApprove ? 'primary' : 'danger'}
            onClick={() => onConfirm(note)}
            isLoading={loading}
          >
            {t.confirm}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ─────────────────────────────────────────────
// Role Request Card
// ─────────────────────────────────────────────

interface RoleCardProps {
  req: PendingRoleRequest;
  locale: Locale;
  onAction: (req: PendingRoleRequest, action: 'approve' | 'reject') => void;
}

function RoleRequestCard({ req, locale, onAction }: RoleCardProps) {
  const { t } = useLocale();
  const isBn = locale === 'bn';
  const name = req.full_name;
  const roleLabelBn: Record<VerifiableRole, string> = {
    rescuer: 'উদ্ধারকারী',
    shelter: 'আশ্রয়কেন্দ্র পরিচালক',
    vet: 'পশু চিকিৎসক',
    provider: 'সেবাদাতা',
    adoption_lister: 'দত্তক তালিকাকারী',
  };
  const roleLabelEn: Record<VerifiableRole, string> = {
    rescuer: 'Rescuer',
    shelter: 'Shelter Manager',
    vet: 'Veterinarian',
    provider: 'Service Provider',
    adoption_lister: 'Adoption Lister',
  };
  const roleLabel = isBn ? roleLabelBn[req.role] : roleLabelEn[req.role];

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-12 h-12 rounded-full bg-app-tinted flex items-center justify-center text-2xl flex-shrink-0">
          {req.avatar_url ? (
            <img
              src={req.avatar_url}
              alt={name ?? ''}
              className="w-12 h-12 rounded-full object-cover"
            />
          ) : (
            <User className="h-6 w-6 text-accent" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 basis-40">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-semibold text-content-primary truncate">{name ?? '—'}</span>
            <Chip label={roleLabel} variant="status" statusType="pending" />
          </div>
          {req.phone && <p className="text-sm text-content-secondary mb-1">{req.phone}</p>}
          <p className="mb-1 break-words text-base text-content-primary">
            {req.licence_number
              ? t('dash-admin:verify.number', { number: req.licence_number })
              : t('dash-admin:verify.noNumber')}
          </p>
          <p className="text-sm text-content-secondary">
            {isBn ? 'আবেদন:' : 'Requested:'} {formatRelativeDate(req.created_at, locale)}
          </p>
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button variant="primary" onClick={() => onAction(req, 'approve')}>
            {isBn ? 'অনুমোদন' : 'Approve'}
          </Button>
          <Button variant="danger" onClick={() => onAction(req, 'reject')}>
            {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────
// Provider Document Card
// ─────────────────────────────────────────────

interface ProviderDocCardProps {
  doc: ProviderPendingDoc;
  locale: Locale;
  onAction: (doc: ProviderPendingDoc, action: 'approve' | 'reject') => void;
}

function ProviderDocCard({ doc, locale, onAction }: ProviderDocCardProps) {
  const { t } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [opening, setOpening] = useState(false);
  const hasFile = isLive && isStoredDocument(doc.file_path);

  async function openFile() {
    // Opened before the wait, or the browser would block it as a pop-up.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    setOpening(true);
    try {
      const link = await getDocumentLink(supabase, doc.file_path);
      if (tab) tab.location.replace(link);
      else window.location.assign(link);
    } catch (err) {
      console.error('Document was not opened', err);
      tab?.close();
      showToast({ type: 'warning', message: t('dash-admin:documents.openFailed') });
    } finally {
      setOpening(false);
    }
  }

  const isBn = locale === 'bn';
  const provName = isBn
    ? (doc.provider_name_bn ?? doc.provider_name_en)
    : (doc.provider_name_en ?? doc.provider_name_bn);
  const docLabel = DOC_TYPE_LABEL[doc.doc_type] ?? { bn: doc.doc_type, en: doc.doc_type };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-12 h-12 rounded-full bg-app-elevated flex items-center justify-center text-2xl flex-shrink-0">
          <FileText className="h-6 w-6 text-content-secondary" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1 basis-40">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-semibold text-content-primary truncate">{provName ?? '—'}</span>
            <Chip label={isBn ? docLabel.bn : docLabel.en} variant="status" statusType="neutral" />
            <Chip
              label={
                isBn
                  ? doc.status === 'pending'
                    ? 'অপেক্ষামান'
                    : 'খসড়া'
                  : doc.status === 'pending'
                    ? 'Pending'
                    : 'Draft'
              }
              variant="status"
              statusType={doc.status === 'pending' ? 'pending' : 'neutral'}
            />
          </div>
          <p className="text-sm text-content-secondary mb-2">
            {isBn ? 'জমা দেওয়া হয়েছে:' : 'Submitted:'}{' '}
            {formatRelativeDate(doc.created_at, locale)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasFile || opening}
            onClick={() => void openFile()}
            aria-describedby={hasFile ? undefined : `doc-${doc.id}-unavailable`}
          >
            {t('dash-admin:documents.view')}
          </Button>
          {!hasFile && (
            <p id={`doc-${doc.id}-unavailable`} className="mt-1 text-sm text-warning">
              {t('dash-admin:documents.unavailable')}
            </p>
          )}
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button variant="primary" onClick={() => onAction(doc, 'approve')}>
            {isBn ? 'অনুমোদন' : 'Approve'}
          </Button>
          <Button variant="danger" onClick={() => onAction(doc, 'reject')}>
            {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────
// Business Card
// ─────────────────────────────────────────────

interface BusinessCardProps {
  business: PendingBusiness;
  locale: Locale;
  onAction: (business: PendingBusiness, action: 'approve' | 'reject') => void;
}

const businessName = (business: PendingBusiness, locale: Locale) =>
  pickLocale(business, 'name', locale) || '—';

function BusinessCard({ business, locale, onAction }: BusinessCardProps) {
  const { t } = useLocale();
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-app-elevated">
          <House className="h-6 w-6 text-content-secondary" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 basis-40 space-y-1 text-sm text-content-secondary">
          <h2 className="text-base font-semibold text-content-primary">{businessName(business, locale)}</h2>
          <p>{t(`provider:onboarding.types.${business.type}`)}</p>
          {business.phone && <p>{business.phone}</p>}
          <p>
            {business.trade_license_no
              ? t('dash-admin:verify.license', { number: business.trade_license_no })
              : t('dash-admin:verify.noLicense')}
          </p>
          <p>{formatRelativeDate(business.created_at, locale)}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button variant="primary" onClick={() => onAction(business, 'approve')}>
            {locale === 'bn' ? 'অনুমোদন' : 'Approve'}
          </Button>
          <Button variant="danger" onClick={() => onAction(business, 'reject')}>
            {locale === 'bn' ? 'প্রত্যাখ্যান' : 'Reject'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────

const ROLE_FILTERS: Array<{ key: VerifiableRole | 'all'; labelBn: string; labelEn: string }> = [
  { key: 'all', labelBn: 'সব', labelEn: 'All' },
  { key: 'rescuer', labelBn: 'উদ্ধারকারী', labelEn: 'Rescuer' },
  { key: 'shelter', labelBn: 'আশ্রয়কেন্দ্র', labelEn: 'Shelter' },
  { key: 'vet', labelBn: 'পশু চিকিৎসক', labelEn: 'Veterinarian' },
  { key: 'provider', labelBn: 'সেবাদাতা', labelEn: 'Provider' },
  { key: 'adoption_lister', labelBn: 'দত্তক তালিকাকারী', labelEn: 'Adoption Lister' },
];

export default function AdminVerificationsPage() {
  const { t, locale } = useLocale();
  const isBn = locale === 'bn';
  const { authFetch, user, isLive } = useSession();

  const [activeTab, setActiveTab] = useState<'roles' | 'businesses' | 'providers'>('roles');
  // A notice about a new business opens its tab
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'businesses') setActiveTab('businesses');
  }, []);
  const [roleFilter, setRoleFilter] = useState<VerifiableRole | 'all'>('all');
  const [actionLoading, setActionLoading] = useState(false);

  const [{ roleRequests, providerDocs, businesses }, setQueues, loadState] = useLiveData(
    async (client) => {
      const [roles, docs, waiting] = await Promise.all([
        listPendingRoleRequests(client),
        listPendingProviders(client),
        listPendingBusinesses(client),
      ]);
      return { roleRequests: roles, providerDocs: docs, businesses: waiting };
    },
    {
      empty: {
        roleRequests: [] as PendingRoleRequest[],
        providerDocs: [] as ProviderPendingDoc[],
        businesses: [] as PendingBusiness[],
      },
      sample: () => ({ ...demoState().verifications }),
    }
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: 'role' | 'provider' | 'business';
    action: 'approve' | 'reject';
    target: PendingRoleRequest | ProviderPendingDoc | PendingBusiness;
  } | null>(null);

  const { showToast: addToast } = useToast();
  const showToast = (message: string, kind: 'success' | 'error') =>
    addToast({ type: kind === 'error' ? 'warning' : kind, message });

  const filteredRoles =
    roleFilter === 'all' ? roleRequests : roleRequests.filter((r) => r.role === roleFilter);

  function handleRoleAction(req: PendingRoleRequest, action: 'approve' | 'reject') {
    setPendingAction({ type: 'role', action, target: req });
    setModalOpen(true);
  }

  function handleProviderAction(doc: ProviderPendingDoc, action: 'approve' | 'reject') {
    setPendingAction({ type: 'provider', action, target: doc });
    setModalOpen(true);
  }

  function handleBusinessAction(business: PendingBusiness, action: 'approve' | 'reject') {
    setPendingAction({ type: 'business', action, target: business });
    setModalOpen(true);
  }

  /** Goes through our server, which may also send the notice with the reason. */
  async function decide(target: Record<string, string>) {
    if (!isLive) return;
    const res = await authFetch('/api/admin/verifications', {
      method: 'POST',
      body: JSON.stringify({ ...target, action: pendingAction?.action }),
    });
    if (!res.ok) throw new Error(res.status === 409 ? 'vet_number_taken' : 'failed');
  }

  async function handleConfirm(note: string) {
    if (!pendingAction || !user) return;
    setActionLoading(true);
    try {
      if (pendingAction.type === 'role') {
        const req = pendingAction.target as PendingRoleRequest;
        await decide({ userId: req.user_id, role: req.role, note });
        const others = roleRequests.filter(
          (r) => !(r.user_id === req.user_id && r.role === req.role)
        );
        if (!isLive) demoState().verifications.roleRequests = others;
        setQueues((prev) => ({ ...prev, roleRequests: others }));
      } else if (pendingAction.type === 'business') {
        const business = pendingAction.target as PendingBusiness;
        await decide({ businessId: business.id });
        if (isLive) {
          // Also takes away the owner's role request and the documents decided with it
          loadState.reload();
        } else {
          const others = businesses.filter((b) => b.id !== business.id);
          demoState().verifications.businesses = others;
          setQueues((prev) => ({ ...prev, businesses: others }));
        }
      } else {
        const doc = pendingAction.target as ProviderPendingDoc;
        await decide({ documentId: doc.id, note });
        const others = providerDocs.filter((d) => d.id !== doc.id);
        if (!isLive) demoState().verifications.providerDocs = others;
        setQueues((prev) => ({ ...prev, providerDocs: others }));
      }

      showToast(
        pendingAction.action === 'approve'
          ? isBn
            ? 'সফলভাবে অনুমোদিত হয়েছে'
            : 'Successfully approved'
          : isBn
            ? 'প্রত্যাখ্যাত হয়েছে'
            : 'Request rejected',
        'success'
      );
      setModalOpen(false);
      setPendingAction(null);
    } catch (err) {
      showToast(
        err instanceof Error && err.message === 'vet_number_taken'
          ? t('dash-admin:verify.numberTaken')
          : isBn ? 'কার্যক্রম সম্পন্ন হয়নি। পুনরায় চেষ্টা করুন।' : 'Action failed. Please try again.',
        'error'
      );
    } finally {
      setActionLoading(false);
    }
  }

  function getTargetName(): string {
    if (!pendingAction) return '';
    if (pendingAction.type === 'role') {
      const req = pendingAction.target as PendingRoleRequest;
      return req.full_name ?? '—';
    }
    if (pendingAction.type === 'business') return businessName(pendingAction.target as PendingBusiness, locale);
    const doc = pendingAction.target as ProviderPendingDoc;
    return isBn
      ? (doc.provider_name_bn ?? doc.provider_name_en ?? '—')
      : (doc.provider_name_en ?? doc.provider_name_bn ?? '—');
  }

  return (
    <>
      <PageHeading
        title={isBn ? 'যাচাই' : 'Verifications'}
        text={
          isBn ? 'অপেক্ষমাণ আবেদন, প্রতিষ্ঠান ও কাগজপত্র দেখুন।' : 'Review waiting role requests, businesses and documents.'
        }
      />
      <FilterTabs
        label={isBn ? 'কী যাচাই করবেন' : 'What to review'}
        value={activeTab}
        onChange={setActiveTab}
        options={[
          {
            value: 'roles',
            label: `${isBn ? 'রোলের আবেদন' : 'Role requests'} (${formatNumber(roleRequests.length, locale)})`,
          },
          {
            value: 'businesses',
            label: `${t('dash-admin:verify.businesses')} (${formatNumber(businesses.length, locale)})`,
          },
          {
            value: 'providers',
            label: `${isBn ? 'সেবাদাতার কাগজপত্র' : 'Provider documents'} (${formatNumber(providerDocs.length, locale)})`,
          },
        ]}
      />

      <div className="space-y-4">
        <LoadGate state={loadState}>
          {activeTab === 'roles' ? (
            <>
              <label className="flex max-w-xs flex-col gap-1 text-sm font-medium text-content-secondary">
                {isBn ? 'কোন রোল' : 'Role'}
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as VerifiableRole | 'all')}
                  className="min-h-[48px] rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
                >
                  {ROLE_FILTERS.map((f) => (
                    <option key={f.key} value={f.key}>
                      {isBn ? f.labelBn : f.labelEn}
                    </option>
                  ))}
                </select>
              </label>

              {filteredRoles.length === 0 ? (
                <EmptyState
                  title={isBn ? 'কোনো অপেক্ষামান আবেদন নেই' : 'No pending verifications'}
                />
              ) : (
                filteredRoles.map((req) => (
                  <RoleRequestCard
                    key={`${req.user_id}-${req.role}`}
                    req={req}
                    locale={locale}
                    onAction={handleRoleAction}
                  />
                ))
              )}
            </>
          ) : activeTab === 'businesses' ? (
            businesses.length === 0 ? (
              <EmptyState title={t('dash-admin:verify.noBusinesses')} />
            ) : (
              businesses.map((business) => (
                <BusinessCard
                  key={business.id}
                  business={business}
                  locale={locale}
                  onAction={handleBusinessAction}
                />
              ))
            )
          ) : (
            <>
              {providerDocs.length === 0 ? (
                <EmptyState
                  title={isBn ? 'কোনো অপেক্ষামান ডকুমেন্ট নেই' : 'No pending documents'}
                />
              ) : (
                providerDocs.map((doc) => (
                  <ProviderDocCard
                    key={doc.id}
                    doc={doc}
                    locale={locale}
                    onAction={handleProviderAction}
                  />
                ))
              )}
            </>
          )}
        </LoadGate>
      </div>

      {/* Confirm Modal */}
      {pendingAction && (
        <ConfirmModal
          isOpen={modalOpen}
          type={pendingAction.type}
          action={pendingAction.action}
          targetName={getTargetName()}
          locale={locale}
          onConfirm={handleConfirm}
          onClose={() => {
            setModalOpen(false);
            setPendingAction(null);
          }}
          loading={actionLoading}
        />
      )}
    </>
  );
}
