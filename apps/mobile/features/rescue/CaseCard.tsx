import React from 'react';
import { Image, View } from 'react-native';
import type { AnimalReportRow } from '@pranora/api';
import { formatDateTime, useLocale } from '@pranora/i18n';
import type { UrgencyLevel } from '@pranora/types';
import { IconTile, RecordCard, type IconTone } from '../../components/dashboard';
import { AppIcon, type AppIconName } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { StatusTag, Txt, type StatusTone } from '../payments/kit';

const URGENCY: Record<UrgencyLevel, { chip: StatusTone; tile: IconTone }> = {
  critical: { chip: 'danger', tile: 'danger' },
  high: { chip: 'pending', tile: 'warning' },
  medium: { chip: 'neutral', tile: 'default' },
  low: { chip: 'neutral', tile: 'default' },
};

export function UrgencyTag({ urgency }: { urgency: UrgencyLevel }) {
  const { t } = useLocale();
  return (
    <StatusTag
      status=""
      tone={URGENCY[urgency].chip}
      label={t(`dash-work:rescuer.urgency.${urgency}`)}
    />
  );
}

interface CaseCardProps {
  report: AnimalReportRow;
  /** Shown in place of how urgent it is. */
  chip?: React.ReactNode;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}

/** What the animal is, how urgent it is and roughly where, as shown on every case. */
export function CaseCard({ report, chip, children, actions }: CaseCardProps) {
  const { t, locale } = useLocale();
  return (
    <RecordCard
      lead={
        report.photos?.[0] ? (
          <Image
            source={{ uri: report.photos[0] }}
            style={{ width: 80, height: 80, borderRadius: 12 }}
          />
        ) : (
          <IconTile name="paw" tone={URGENCY[report.urgency].tile} />
        )
      }
      title={`${t(`pets:species.${report.species}`)} · ${t(`rescue:report.types.${report.kind}`)}`}
      chip={chip ?? <UrgencyTag urgency={report.urgency} />}
      actions={actions}
    >
      {!!report.area_text && <IconLine icon="map-pin" text={report.area_text} />}
      <IconLine
        muted
        icon="clock"
        text={t('dash-work:rescuer.reportedAt', {
          time: formatDateTime(report.created_at, locale),
        })}
      />
      {children}
    </RecordCard>
  );
}

/** A short line with a small icon before it. */
export function IconLine({
  icon,
  text,
  muted,
}: {
  icon: AppIconName;
  text: string;
  muted?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ marginTop: 3 }}>
        <AppIcon name={icon} size={16} color={muted ? colors.textMuted : colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt size={muted ? 14 : 15} tone={muted ? 'textSecondary' : 'text'}>
          {text}
        </Txt>
      </View>
    </View>
  );
}
