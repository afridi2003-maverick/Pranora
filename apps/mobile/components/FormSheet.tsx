import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from '../features/payments/kit';
import { useTheme } from '../theme/ThemeProvider';

interface FormSheetProps {
  title: string;
  /** The phone's back button. */
  onClose: () => void;
  children: React.ReactNode;
}

/** A long form over the whole screen. */
export function FormSheet({ title, onClose, children }: FormSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          paddingTop: Platform.OS === 'ios' ? insets.top : 0,
        }}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }}
          keyboardShouldPersistTaps="handled"
        >
          <View accessibilityRole="header">
            <Txt size={20} bold>
              {title}
            </Txt>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
