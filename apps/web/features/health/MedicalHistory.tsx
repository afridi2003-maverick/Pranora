'use client';

import React, { useState } from 'react';
import { useLocale, formatDate } from '@pranora/i18n';
import {
  Button,
  Card,
  Chip,
  ConfirmModal,
  FileText,
  Pill,
  Plus,
  ShieldCheck,
  Trash2,
} from '@pranora/ui';
import type { PetRow, MedicalRecordRow, PetDocumentRow, AddMedicalRecordPayload } from '@pranora/api';
import { PetPicker } from '../pets';
import { EmptyState, FilterTabs, PageHeading } from '../../components/dashboard';
import { UploadDocumentModal } from './UploadDocumentModal';
import { AddMedicalRecordModal } from './AddMedicalRecordModal';

export interface MedicalHistoryProps {
  pets: PetRow[];
  selectedPet: PetRow | null;
  onSelectPet: (pet: PetRow) => void;
  medicalRecords: MedicalRecordRow[];
  documents: PetDocumentRow[];
  onUploadDocument: (payload: {
    pet_id: string;
    title: string;
    file_path: string;
    document_date?: string;
  }) => Promise<{ error?: string }>;
  onDeleteDocument: (id: string) => Promise<{ error?: string }>;
  onAddMedicalRecord?: (payload: AddMedicalRecordPayload) => Promise<{ error?: string }>;
  isVet?: boolean;
  loading?: boolean;
}

export function MedicalHistory({
  pets,
  selectedPet,
  onSelectPet,
  medicalRecords,
  documents,
  onUploadDocument,
  onDeleteDocument,
  onAddMedicalRecord,
  isVet = false,
  loading = false,
}: MedicalHistoryProps) {
  const { t, isBangla, locale } = useLocale();
  const [activeTab, setActiveTab] = useState<'clinical' | 'documents'>('clinical');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showAddRecordModal, setShowAddRecordModal] = useState(false);
  const [deleteDocId, setDeleteDocId] = useState<string | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);

  const handleDeleteDoc = (docId: string) => {
    setDeleteDocId(docId);
  };

  const confirmDeleteDoc = async () => {
    if (!deleteDocId) return;
    setIsDeletingDoc(true);
    try {
      await onDeleteDocument(deleteDocId);
      setDeleteDocId(null);
    } finally {
      setIsDeletingDoc(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      <PageHeading title={t('health:medicalHistory.label')} />
      <PetPicker
        pets={pets}
        selectedPetId={selectedPet?.id ?? null}
        onSelectPet={onSelectPet}
        placeholder={t('health:vaccines.selectPet')}
      />
      <FilterTabs
        label={t('health:medicalHistory.tabs')}
        options={[
          { value: 'clinical', label: t('health:medicalHistory.label') },
          { value: 'documents', label: t('health:medicalHistory.ownerUploads') },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-app-elevated animate-pulse" />
          ))}
        </div>
      ) : !selectedPet ? (
        <EmptyState title={t('health:vaccines.selectPet')} />
      ) : activeTab === 'clinical' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning-line bg-warning-soft p-4">
            <ShieldCheck className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <span className="text-sm font-bold text-warning block">
                {t('health:medicalHistory.vetWritten')}
              </span>
              <span className="text-sm text-warning">
                {t('health:medicalHistory.ownerReadOnly')}
              </span>
            </div>
            {isVet && onAddMedicalRecord && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowAddRecordModal(true)}
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              >
                {t('health:medicalHistory.addRecord')}
              </Button>
            )}
          </div>

          {medicalRecords.length === 0 ? (
            <EmptyState
              title={t('health:medicalHistory.noRecords')}
              text={t('health:medicalHistory.ownerReadOnly')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {medicalRecords.map((item) => (
                <Card key={item.id} className="p-5 flex flex-col justify-between hover:shadow-md transition">
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h2 className="font-bold text-base text-content-primary">
                          {item.diagnosis || t('health:medicalHistory.visit')}
                        </h2>
                        <span className="text-sm text-content-secondary">
                          {formatDate(item.visit_date, locale)}
                        </span>
                      </div>
                      <Chip
                        variant="status"
                        statusType="completed"
                        label={t('health:medicalHistory.vetBadge')}
                      />
                    </div>

                    {item.findings && (
                      <div className="text-sm my-2">
                        <span className="font-semibold text-content-primary">
                          {t('health:medicalHistory.findings')}:{' '}
                        </span>
                        <span className="text-content-secondary">{item.findings}</span>
                      </div>
                    )}

                    {item.treatment && (
                      <div className="text-sm mb-2">
                        <span className="font-semibold text-content-primary">
                          {t('health:medicalHistory.treatment')}:{' '}
                        </span>
                        <span className="text-content-secondary">{item.treatment}</span>
                      </div>
                    )}

                    {item.prescriptions && item.prescriptions.length > 0 && (
                      <div className="mt-3 bg-app-elevated p-3 rounded-xl border border-stroke-subtle">
                        <span className="mb-1 flex items-center gap-1.5 text-sm font-bold text-content-primary">
                          <Pill className="h-4 w-4" aria-hidden="true" />
                          {t('health:medicalHistory.prescription')}
                        </span>
                        {item.prescriptions.map((p) => (
                          <div key={p.id} className="text-sm text-content-secondary">
                            • <span className="font-semibold text-content-primary">{p.medicine}</span>
                            {p.dosage ? ` (${p.dosage})` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-stroke-subtle bg-app-elevated p-4">
            <FileText className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <span className="text-sm font-bold text-content-primary block">
                {t('health:medicalHistory.ownerUploads')}
              </span>
              <span className="text-sm text-content-secondary">
                {t('health:medicalHistory.ownerUploadsDesc')}
              </span>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowUploadModal(true)}
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            >
              {t('health:medicalHistory.uploadDoc')}
            </Button>
          </div>

          {documents.length === 0 ? (
            <EmptyState title={t('health:medicalHistory.noDocuments')} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documents.map((item) => (
                <Card
                  key={item.id}
                  className="flex justify-between items-center hover:shadow-sm transition"
                >
                  <div className="mr-3 min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-sm text-content-primary">
                        {item.title}
                      </h2>
                      <Chip
                        variant="status"
                        statusType="neutral"
                        label={t('health:medicalHistory.ownerBadge')}
                      />
                    </div>
                    {item.document_date && (
                      <span className="text-sm text-content-secondary block">
                        {formatDate(item.document_date, locale)}
                      </span>
                    )}
                    <span className="text-sm text-content-secondary block truncate">
                      {item.file_path}
                    </span>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0 !text-danger hover:!bg-danger-soft"
                    aria-label={`${t('common:actions.delete')}: ${item.title}`}
                    onClick={() => handleDeleteDoc(item.id)}
                  >
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {selectedPet && (
        <>
          <UploadDocumentModal
            isOpen={showUploadModal}
            petId={selectedPet.id}
            onClose={() => setShowUploadModal(false)}
            onUpload={onUploadDocument}
          />
          {onAddMedicalRecord && (
            <AddMedicalRecordModal
              isOpen={showAddRecordModal}
              petId={selectedPet.id}
              onClose={() => setShowAddRecordModal(false)}
              onSubmit={onAddMedicalRecord}
            />
          )}
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteDocId)}
        onClose={() => setDeleteDocId(null)}
        onConfirm={confirmDeleteDoc}
        title={isBangla ? 'নথি মুছে ফেলবেন?' : 'Delete Document?'}
        message={t('health:medicalHistory.deleteDocConfirm')}
        confirmLabel={isBangla ? 'মুছে ফেলুন' : 'Delete'}
        cancelLabel={isBangla ? 'বাতিল' : 'Cancel'}
        variant="danger"
        loading={isDeletingDoc}
      />
    </div>
  );
}
