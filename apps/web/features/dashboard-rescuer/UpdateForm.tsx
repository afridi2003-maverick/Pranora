'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Modal, Textarea } from '@pranora/ui';
import { PhotoField } from '../provider/PhotoField';

const MAX_PHOTOS = 4;

interface UpdateFormProps {
  onSave: (note: string, photos: string[]) => Promise<void>;
  onClose: () => void;
}

/** A note, photos, or both, added to a case from the field. */
export function UpdateForm({ onSave, onClose }: UpdateFormProps) {
  const { t, locale } = useLocale();
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFailed(false);
    try {
      await onSave(note.trim(), photos);
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={t('dash-work:rescuer.active.addUpdate')}>
      <form className="space-y-4" onSubmit={submit}>
        <Textarea
          label={t('dash-work:rescuer.update.note')}
          rows={4}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <PhotoField
          label={t('dash-work:rescuer.update.photos', {
            count: formatNumber(MAX_PHOTOS, locale),
          })}
          photos={photos}
          max={MAX_PHOTOS}
          onChange={setPhotos}
        />
        {failed && (
          <p role="alert" className="text-base text-danger">
            {t('dash-work:rescuer.failed')}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('dash-work:rescuer.back')}
          </Button>
          <Button type="submit" disabled={saving || (!note.trim() && photos.length === 0)}>
            {t(`dash-work:rescuer.${saving ? 'saving' : 'save'}`)}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
