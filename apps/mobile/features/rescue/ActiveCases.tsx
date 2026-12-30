import React, { useState } from 'react';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import {
  addRescueCaseUpdate,
  isOpenCase,
  listActiveRescueCases,
  type ActiveRescueCase,
} from '@pranora/api';
import { formatNumber, useLocale } from '@pranora/i18n';
import { AddCaseUpdateSchema } from '@pranora/validation';
import { EmptyCard } from '../../components/dashboard';
import { FormSheet } from '../../components/FormSheet';
import { LoadGate } from '../../components/LoadGate';
import { PhotoField } from '../../components/PhotoField';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { isPhotoError, photosToSend } from '../../lib/photos';
import { Btn, Notice, Txt } from '../payments/kit';
import { MOCK_ASSIGNMENTS } from './assignmentMockData';
import { CaseCard } from './CaseCard';

const MAX_PHOTOS = 4;

const SAMPLE_CASES: ActiveRescueCase[] = MOCK_ASSIGNMENTS.filter(
  ({ assignment, rescueCase }) => assignment.status === 'accepted' && isOpenCase(rescueCase.status)
).map(({ rescueCase, report }) => ({ rescueCase, report, lastUpdate: null }));

const camel = (status: string) =>
  status.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** The cases this rescuer is working on, most urgent first. */
export function ActiveCases({ version }: { version: number }) {
  const { t } = useLocale();
  const { user } = useSession();
  const router = useRouter();
  const text = (key: string) => t(`dash-work:rescuer.active.${key}`);
  const [cases, state] = useLiveData<ActiveRescueCase[]>(
    (client) => listActiveRescueCases(client, user!.id),
    { empty: [], sample: SAMPLE_CASES, deps: [version] }
  );
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Gives what went wrong, so the form keeps what was typed. */
  const saveUpdate = async (note: string, photos: string[]) => {
    const { error } = await state.save(
      async (client) => {
        const input = AddCaseUpdateSchema.parse({
          case_id: updatingId,
          note: note || null,
          photos: photosToSend(photos),
        });
        await addRescueCaseUpdate(client, user!.id, input);
      },
      (cause) => t(isPhotoError(cause) ? 'common:photo.notSent' : 'dash-work:rescuer.failed')
    );
    if (error) return error;
    setUpdatingId(null);
    setNotice(t('dash-work:common.saved'));
    return null;
  };

  return (
    <>
      <Notice text={notice} />
      <LoadGate state={state}>
        {cases.length === 0 && <EmptyCard title={text('empty')} />}
        {cases.map(({ rescueCase, report, lastUpdate }) => (
          <CaseCard
            key={rescueCase.id}
            report={report}
            actions={
              <>
                <Btn
                  label={text('open')}
                  onPress={() => router.push(`/rescue/cases/${rescueCase.id}` as never)}
                />
                <Btn
                  kind="secondary"
                  label={text('addUpdate')}
                  onPress={() => {
                    setNotice(null);
                    setUpdatingId(rescueCase.id);
                  }}
                />
                {!!report.contact_phone && (
                  <Btn
                    kind="secondary"
                    label={text('call')}
                    onPress={() =>
                      void Linking.openURL(`tel:${report.contact_phone}`).catch(() => undefined)
                    }
                  />
                )}
              </>
            }
          >
            <Txt size={15}>
              {`${text('status')}: ${t(`rescue:caseStatus.${camel(rescueCase.status)}`)}`}
            </Txt>
            {!!lastUpdate?.note && (
              <Txt size={15} tone="textSecondary">
                {`${text('lastNote')}: ${lastUpdate.note}`}
              </Txt>
            )}
          </CaseCard>
        ))}
      </LoadGate>
      {updatingId && <UpdateForm onSave={saveUpdate} onClose={() => setUpdatingId(null)} />}
    </>
  );
}

interface UpdateFormProps {
  onSave: (note: string, photos: string[]) => Promise<string | null>;
  onClose: () => void;
}

/** A note, photos, or both, added to a case from the field. */
function UpdateForm({ onSave, onClose }: UpdateFormProps) {
  const { t, locale } = useLocale();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-work:rescuer.${key}`, params);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isPreparing, setIsPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    setSaving(true);
    setProblem(null);
    const error = await onSave(note.trim(), photos);
    // Saved: the form is closed by now
    if (!error) return;
    setProblem(error);
    setSaving(false);
  };

  return (
    <FormSheet title={text('active.addUpdate')} onClose={() => !saving && onClose()}>
      <AppTextField
        label={text('update.note')}
        value={note}
        onChangeText={setNote}
        maxLength={1000}
        multiline
      />
      <PhotoField
        photos={photos}
        setPhotos={setPhotos}
        onBusy={setIsPreparing}
        disabled={saving}
        max={MAX_PHOTOS}
        hint={text('update.photos', { count: formatNumber(MAX_PHOTOS, locale) })}
      />
      {problem && <Txt tone="dangerText">{problem}</Txt>}
      <Btn
        label={text(saving ? 'saving' : 'save')}
        disabled={saving || isPreparing || (!note.trim() && photos.length === 0)}
        onPress={() => void submit()}
      />
      <Btn kind="secondary" label={text('back')} disabled={saving} onPress={onClose} />
    </FormSheet>
  );
}
