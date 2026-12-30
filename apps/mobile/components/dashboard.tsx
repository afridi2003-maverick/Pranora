import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatNumber, useLocale } from '@pranora/i18n';
import { StatusTag, type StatusTone } from '../features/payments/kit';
import type { LiveState } from '../hooks/useLiveData';
import { useTheme } from '../theme/ThemeProvider';
import { LoadGate } from './LoadGate';
import { AppIcon, AppSection, type AppIconName } from './ui';

/** The dashboard parts of apps/web/components/dashboard, drawn for a phone. */

export type IconTone = 'default' | 'warning' | 'danger';

function useTone(tone: IconTone) {
  const { colors } = useTheme();
  return {
    default: { bg: colors.accentSoft, fg: colors.accent, line: colors.border },
    warning: { bg: colors.warningSoft, fg: colors.warningText, line: colors.warningLine },
    danger: { bg: colors.emergencySoft, fg: colors.dangerText, line: colors.dangerLine },
  }[tone];
}

/** An icon on a tinted square. Decoration only: the text beside it carries the meaning. */
export function IconTile({ name, tone = 'default' }: { name: AppIconName; tone?: IconTone }) {
  const { radius } = useTheme();
  const look = useTone(tone);
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.md,
        backgroundColor: look.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon name={name} size={20} color={look.fg} />
    </View>
  );
}

export interface Stat {
  key: string;
  label: string;
  /** Null when it could not be counted, which must not look like zero. */
  value: number | string | null;
  icon?: AppIconName;
  route?: string;
  tone?: IconTone;
  /** Takes the whole row, for an amount of money. */
  wide?: boolean;
}

/** Numbers two in a row. One with a page behind it opens that page. */
export function StatGrid({ stats }: { stats: Stat[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {stats.map(({ key, ...stat }) => (
        <StatCard key={key} {...stat} />
      ))}
    </View>
  );
}

function StatCard({ label, value, icon, route, tone = 'default', wide }: Omit<Stat, 'key'>) {
  const { locale } = useLocale();
  const { colors, radius, typography } = useTheme();
  const router = useRouter();
  const look = useTone(tone);
  const shown =
    value === null ? '—' : typeof value === 'number' ? formatNumber(value, locale) : value;
  return (
    <Pressable
      disabled={!route}
      onPress={() => route && router.navigate(route as never)}
      accessible
      accessibilityRole={route ? 'link' : 'text'}
      accessibilityLabel={`${label}: ${shown}`}
      style={({ pressed }) => ({
        flexGrow: 1,
        // Just under half, so the space between the two still fits
        flexBasis: wide ? '100%' : '45%',
        gap: 8,
        padding: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: look.line,
        backgroundColor: colors.card,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {icon && <IconTile name={icon} tone={tone} />}
        <Text style={[typography.h1, { flex: 1, color: colors.text }]}>{shown}</Text>
        {route && <AppIcon name="chevron-right" size={16} color={colors.textMuted} />}
      </View>
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

interface RecordCardProps {
  /** A time, picture or icon at the start. */
  lead?: React.ReactNode;
  title: string;
  chip?: React.ReactNode;
  /** Lines of text under the title. */
  children?: React.ReactNode;
  /** Buttons under the text. */
  actions?: React.ReactNode;
  /** Marks the one being worked on now. */
  isCurrent?: boolean;
}

/** One visit, order, product or case in a list: what it is, then what to do with it. */
export function RecordCard({ lead, title, chip, children, actions, isCurrent }: RecordCardProps) {
  const { colors, radius } = useTheme();
  return (
    <View
      style={{
        gap: 16,
        padding: 16,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: isCurrent ? colors.accent : colors.border,
        backgroundColor: colors.card,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 16 }}>
        {lead}
        <View style={{ flex: 1, gap: 4 }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: 12,
              rowGap: 4,
            }}
          >
            <Text
              style={{
                flexShrink: 1,
                fontSize: 16,
                lineHeight: 24,
                fontWeight: '600',
                color: colors.text,
              }}
            >
              {title}
            </Text>
            {chip}
          </View>
          {children}
        </View>
      </View>
      {actions && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {actions}
        </View>
      )}
    </View>
  );
}

interface EmptyCardProps {
  title: string;
  action?: { label: string; onPress: () => void };
}

/** Shown in place of a list with nothing in it. */
export function EmptyCard({ title, action }: EmptyCardProps) {
  const { colors, radius } = useTheme();
  return (
    <View
      style={{
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 20,
        paddingVertical: 24,
        borderRadius: radius.card,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.borderStrong,
        backgroundColor: colors.card,
      }}
    >
      <IconTile name="paw" />
      <Text
        style={{
          fontSize: 16,
          lineHeight: 24,
          fontWeight: '600',
          textAlign: 'center',
          color: colors.text,
        }}
      >
        {title}
      </Text>
      {action && <TextLink {...action} />}
    </View>
  );
}

/** A link in words, for the smaller steps. */
export function TextLink({
  label,
  onPress,
  about,
}: {
  label: string;
  onPress: () => void;
  /** Read out after the label, to tell links in a list apart. */
  about?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={about ? `${label}: ${about}` : label}
      style={({ pressed }) => ({
        minHeight: 48,
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ fontSize: 15, lineHeight: 23, fontWeight: '600', color: colors.accent }}>
        {label}
      </Text>
    </Pressable>
  );
}

interface ListSectionProps<T> {
  title: string;
  /** The page with everything. */
  seeAll: string;
  state: LiveState;
  items: T[];
  rows?: number;
  empty: { title: string; action?: { route: string; label: string } };
  /** For people who have not started yet: leave the section out until it has something in it. */
  hideWhenEmpty?: boolean;
  /** Return one `<ListRow>` per item. */
  children: (item: T) => React.ReactNode;
}

/** A few rows with a "See all" link. It loads and fails alone, so the other sections stay. */
export function ListSection<T extends { id: string }>({
  title,
  seeAll,
  state,
  items,
  rows = 5,
  empty,
  hideWhenEmpty = false,
  children,
}: ListSectionProps<T>) {
  const { t } = useLocale();
  const { colors, radius } = useTheme();
  const router = useRouter();
  if (hideWhenEmpty && state.status !== 'error' && items.length === 0) return null;
  const go = (route: string) => () => router.navigate(route as never);

  return (
    <AppSection title={title} actionTitle={t('dash-consumer:seeAll')} onAction={go(seeAll)}>
      <LoadGate state={state}>
        {items.length === 0 ? (
          <EmptyCard
            title={empty.title}
            action={empty.action && { label: empty.action.label, onPress: go(empty.action.route) }}
          />
        ) : (
          <View
            style={{
              borderRadius: radius.card,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              overflow: 'hidden',
            }}
          >
            {items.slice(0, rows).map((item, index) => (
              <View
                key={item.id}
                style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }}
              >
                {children(item)}
              </View>
            ))}
          </View>
        )}
      </LoadGate>
    </AppSection>
  );
}

interface ListRowProps {
  icon: AppIconName;
  iconTone?: IconTone;
  title: string;
  detail: string;
  badge?: { label: string; tone: StatusTone };
  onPress?: () => void;
  /** Buttons and links under the text. */
  actions?: React.ReactNode;
}

export function ListRow({ icon, iconTone, title, detail, badge, onPress, actions }: ListRowProps) {
  const { colors, typography } = useTheme();
  return (
    <View>
      <Pressable
        disabled={!onPress}
        onPress={onPress}
        accessibilityRole={onPress ? 'link' : undefined}
        style={({ pressed }) => ({
          minHeight: 64,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: pressed ? colors.elevated : undefined,
        })}
      >
        <IconTile name={icon} tone={iconTone} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: colors.text }}>
            {title}
          </Text>
          <Text style={[typography.caption, { color: colors.textMuted }]}>{detail}</Text>
        </View>
        {badge && (
          <View style={{ maxWidth: '38%' }}>
            <StatusTag status="" tone={badge.tone} label={badge.label} />
          </View>
        )}
      </Pressable>
      {actions && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: 20,
            rowGap: 8,
            paddingHorizontal: 16,
            paddingBottom: 12,
          }}
        >
          {actions}
        </View>
      )}
    </View>
  );
}
