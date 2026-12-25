'use client';

import React, { useState } from 'react';
import { formatNumber, formatPetAge, useLocale } from '@pranora/i18n';
import { Avatar, Button, Card, Chip, Pencil, Plus, RotateCcw, Trash2 } from '@pranora/ui';
import type { PetRow, PetOwnershipHistoryRow, OwnershipReason } from '@pranora/api';
import { OwnershipTransferModal } from './OwnershipTransferModal';
import { EmptyState, PageHeading } from '../../components/dashboard';

interface PetListProps {
  pets: PetRow[];
  onAddPet: () => void;
  onEditPet: (pet: PetRow) => void;
  onDeletePet: (pet: PetRow) => void;
  onTransferPet?: (payload: {
    pet_id: string;
    to_user_id: string;
    reason: OwnershipReason;
    note?: string;
  }) => Promise<{ error?: string }>;
  onFetchHistory?: (petId: string) => Promise<PetOwnershipHistoryRow[]>;
  loading?: boolean;
}

export function PetList({
  pets,
  onAddPet,
  onEditPet,
  onDeletePet,
  onTransferPet,
  onFetchHistory,
  loading = false,
}: PetListProps) {
  const { t, locale } = useLocale();
  const [transferringPet, setTransferringPet] = useState<PetRow | null>(null);
  const [history, setHistory] = useState<PetOwnershipHistoryRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const handleOpenTransfer = async (pet: PetRow) => {
    setTransferringPet(pet);
    if (onFetchHistory) {
      setLoadingHistory(true);
      const res = await onFetchHistory(pet.id);
      setHistory(res);
      setLoadingHistory(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-48 rounded-xl bg-app-elevated animate-pulse" />
        ))}
      </div>
    );
  }

  if (pets.length === 0) {
    return (
      <>
        <PageHeading title={t('pets:myPets')} />
        <EmptyState
          title={t('pets:noPets')}
          text={t('pets:noPetsDesc')}
          action={<Button onClick={onAddPet}>{t('pets:add')}</Button>}
        />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading title={`${t('pets:myPets')} (${formatNumber(pets.length, locale)})`} />
        <Button
          variant="primary"
          onClick={onAddPet}
          leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
        >
          {t('pets:add')}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {pets.map((pet) => {
          const breedName = pet.breed
            ? (locale === 'bn' && pet.breed.name_bn ? pet.breed.name_bn : pet.breed.name_en)
            : pet.breed_other ?? t('pets:fields.breedUnknown');

          const ageStr = pet.date_of_birth
            ? `${pet.birth_approx ? (locale === 'bn' ? 'প্রায় ' : 'approx. ') : ''}${formatPetAge(pet.date_of_birth, locale)}`
            : null;

          return (
            <Card key={pet.id} className="p-5 flex flex-col justify-between hover:shadow-md transition">
              <div>
                <div className="flex items-center gap-4 mb-4">
                  <Avatar
                    src={pet.photo_url || undefined}
                    name={pet.name}
                    size="lg"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-bold text-lg text-content-primary leading-tight">
                        {pet.name}
                      </h2>
                      {pet.rescue_case_id ? (
                        <Chip
                          variant="status"
                          statusType="completed"
                          label={t('pets:ownership.rescuedBadge')}
                        />
                      ) : null}
                    </div>
                    <p className="text-sm text-content-secondary">
                      {t(`pets:species.${pet.species}`)}
                      {breedName ? ` • ${breedName}` : ''}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-sm text-content-secondary border-t border-stroke-subtle pt-3">
                  {ageStr && (
                    <div className="flex justify-between">
                      <span>{t('pets:age.label')}:</span>
                      <span className="font-medium text-content-primary">{ageStr}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>{t('pets:fields.gender')}:</span>
                    <span className="font-medium text-content-primary">
                      {t(`pets:gender.${pet.gender}`)}
                    </span>
                  </div>
                  {pet.weight_kg != null && (
                    <div className="flex justify-between">
                      <span>{t('pets:fields.weight')}:</span>
                      <span className="font-medium text-content-primary">{t('pets:weightKg', { weight: formatNumber(pet.weight_kg, locale) })}</span>
                    </div>
                  )}
                  {pet.color && (
                    <div className="flex justify-between">
                      <span>{t('pets:fields.color')}:</span>
                      <span className="font-medium text-content-primary">{pet.color}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-stroke-subtle mt-4">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1 whitespace-nowrap"
                  leftIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => onEditPet(pet)}
                >
                  {t('common:actions.edit')}
                </Button>
                {onTransferPet && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1 whitespace-nowrap"
                    leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => handleOpenTransfer(pet)}
                  >
                    {t('pets:ownership.transferShort')}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="whitespace-nowrap !text-danger hover:!bg-danger-soft"
                  leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => onDeletePet(pet)}
                >
                  {t('common:actions.delete')}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {onTransferPet && (
        <OwnershipTransferModal
          isOpen={!!transferringPet}
          pet={transferringPet}
          history={history}
          onClose={() => {
            setTransferringPet(null);
            setHistory([]);
          }}
          onTransfer={onTransferPet}
          loadingHistory={loadingHistory}
        />
      )}
    </div>
  );
}
