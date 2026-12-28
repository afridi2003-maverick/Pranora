import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import { PhotoField } from '../../components/PhotoField';

interface AddCaseUpdateFormProps {
  onSubmit: (note: string, photos: string[]) => Promise<{ error?: string }>;
}

/** A note from the field. Closing the case is a separate step. */
export function AddCaseUpdateForm({ onSubmit }: AddCaseUpdateFormProps) {
  const { t, isBangla } = useLocale();

  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isPhotoBusy, setIsPhotoBusy] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    const { error } = await onSubmit(note.trim(), photos);
    setIsSubmitting(false);
    if (error) return setErrorMsg(error);
    setNote('');
    setPhotos([]);
    setSuccessMsg(isBangla ? 'আপডেট যোগ হয়েছে' : 'Update added');
  };

  return (
    <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 shadow-sm">
      <Text className="text-sm font-bold text-gray-900 mb-1">
        ✍️ {isBangla ? 'কেস আপডেট লিখুন' : 'Post Case Progress Update'}
      </Text>
      <Text className="text-xs text-gray-500 mb-3">
        {isBangla
          ? 'উদ্ধার ও চিকিৎসার অগ্রগতি টাইমলাইনে যোগ করুন।'
          : 'Record on-site treatments, transport, or status.'}
      </Text>

      {errorMsg && (
        <View className="p-2.5 rounded-lg bg-red-50 border border-red-200 mb-3">
          <Text className="text-xs text-red-700">{errorMsg}</Text>
        </View>
      )}

      {successMsg && (
        <View className="p-2.5 rounded-lg bg-green-50 border border-green-200 mb-3">
          <Text className="text-xs text-green-800">✓ {successMsg}</Text>
        </View>
      )}

      {/* Note Input */}
      <TextInput
        multiline
        numberOfLines={3}
        placeholder={
          isBangla
            ? 'যেমন: প্রাথমিক ড্রেসিং করা হয়েছে, ভেট ক্লিনিকে নেওয়া হচ্ছে...'
            : 'Describe current progress, treatment, or handover...'
        }
        value={note}
        onChangeText={setNote}
        maxLength={1000}
        accessibilityLabel={t('dash-work:rescuer.update.note')}
        textAlignVertical="top"
        className="border border-gray-300 rounded-xl p-3 text-xs text-gray-900 bg-gray-50 h-20 mb-3"
      />

      <View className="mb-3">
        <PhotoField photos={photos} setPhotos={setPhotos} onBusy={setIsPhotoBusy} disabled={isSubmitting} />
      </View>

      {/* Submit Button */}
      <TouchableOpacity
        onPress={handleSubmit}
        disabled={isSubmitting || isPhotoBusy || !note.trim()}
        className="w-full py-3.5 rounded-xl bg-primary items-center justify-center"
      >
        {isSubmitting ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Text className="text-white font-bold text-xs">
            {isBangla ? 'আপডেট পোস্ট করুন' : 'Post Update'}
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}
