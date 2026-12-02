import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from './Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  daysInMonth,
  firstWeekdayOffset,
  formatDateLong,
  monthTitle,
  parseISODate,
  todayISO,
  weekdayMinis,
} from '../lib/date';
import { colors, radius, spacing } from '../theme';
import { t } from '../i18n';

function monthKeyAdd(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function CalendarModal({
  visible,
  value,
  onClose,
  onSelect,
  inline = false,
  allowFuture = false,
}: {
  visible: boolean;
  value: string;
  onClose: () => void;
  onSelect: (iso: string) => void;
  /** true — рендерить поверх родительского модального окна, без вложенного Modal. */
  inline?: boolean;
  /** true — разрешить выбор будущих дат (например, для дедлайна цели). */
  allowFuture?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const today = todayISO();
  const initial = value || today;

  const [cursor, setCursor] = useState(() => initial.slice(0, 7));
  const [pending, setPending] = useState(initial);

  React.useEffect(() => {
    if (!visible) return;
    const next = value || todayISO();
    setCursor(next.slice(0, 7));
    setPending(next);
  }, [visible, value]);

  const offset = firstWeekdayOffset(cursor);
  const total = daysInMonth(cursor);
  const cells = useMemo(() => {
    const result: Array<string | null> = [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: total }, (_, i) => {
        const day = String(i + 1).padStart(2, '0');
        return `${cursor}-${day}`;
      }),
    ];
    while (result.length % 7 !== 0) result.push(null);
    return result;
  }, [cursor, offset, total]);

  const pick = (iso: string) => {
    if (!allowFuture && iso > today) return;
    setPending(iso);
  };

  const confirm = () => {
    onSelect(pending);
    onClose();
  };

  const content = (
    <Pressable style={styles.backdrop} onPress={onClose}>
      <Pressable
        style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
        onPress={(e) => e.stopPropagation()}
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => setCursor(monthKeyAdd(cursor, -1))}
            hitSlop={10}
            style={styles.navBtn}
          >
            <Icon name="chevronLeft" size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>{monthTitle(cursor)}</Text>
          <Pressable
            onPress={() => setCursor(monthKeyAdd(cursor, 1))}
            hitSlop={10}
            style={styles.navBtn}
          >
            <Icon name="chevronRight" size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.weekRow}>
          {weekdayMinis().map((w) => (
            <Text key={w} style={styles.weekday}>
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {cells.map((iso, i) => {
            if (!iso) return <View key={`e${i}`} style={styles.cell} />;
            const selected = iso === pending;
            const isToday = iso === today;
            const disabled = !allowFuture && iso > today;
            return (
              <Pressable
                key={iso}
                onPress={() => pick(iso)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled }}
                style={styles.cell}
              >
                <View
                  style={[
                    styles.cellInner,
                    selected && styles.cellSelected,
                    isToday && !selected && styles.cellToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.cellText,
                      selected && { color: colors.onPrimary, fontWeight: '700' },
                      isToday && !selected && { color: colors.primaryHi, fontWeight: '700' },
                      disabled && { color: colors.textMuted, opacity: 0.35 },
                    ]}
                  >
                    {parseISODate(iso).getDate()}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.footer}>
          <Pressable onPress={onClose} style={styles.cancelBtn} hitSlop={6}>
            <Text style={styles.cancelText}>{t('common.cancel')}</Text>
          </Pressable>
          <Text style={styles.selectedLabel} numberOfLines={1}>
            {formatDateLong(pending)}
          </Text>
          <Pressable onPress={confirm} style={styles.doneBtn} hitSlop={6}>
            <Text style={styles.doneText}>{t('dialogs.done')}</Text>
          </Pressable>
        </View>
      </Pressable>
    </Pressable>
  );

  if (inline) {
    if (!visible) return null;
    return <View style={styles.inlineOverlay}>{content}</View>;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {content}
    </Modal>
  );
}

const styles = themedStyles((colors) => ({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  inlineOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    elevation: 50,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  navBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
  },
  navText: { color: colors.text, fontSize: 22, lineHeight: 24 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  weekRow: { flexDirection: 'row', marginBottom: spacing.xs },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellInner: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellSelected: { backgroundColor: colors.primary },
  cellToday: { borderWidth: 1, borderColor: colors.primary },
  cellText: { color: colors.text, fontSize: 15 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  cancelBtn: {
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.textDim, fontSize: 15, fontWeight: '600' },
  selectedLabel: { color: colors.textDim, fontSize: 13, flex: 1, textAlign: 'center' },
  doneBtn: {
    height: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
}));
