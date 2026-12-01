import { themedStyles } from '../theme';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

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
  const [cursor, setCursor] = useState(() => value.slice(0, 7));
  const today = todayISO();

  React.useEffect(() => {
    if (visible && value) {
      setCursor(value.slice(0, 7));
    }
  }, [visible, value]);

  const offset = firstWeekdayOffset(cursor);
  const total = daysInMonth(cursor);
  const cells: Array<string | null> = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: total }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      return `${cursor}-${day}`;
    }),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const select = (iso: string) => {
    if (!allowFuture && iso > today) return;
    onSelect(iso);
    onClose();
  };

  const content = (
    <Pressable style={styles.backdrop} onPress={onClose}>
      <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
        <View style={styles.header}>
          <Pressable
            onPress={() => setCursor(monthKeyAdd(cursor, -1))}
            hitSlop={10}
            style={styles.navBtn}
          >
            <Text style={styles.navText}>‹</Text>
          </Pressable>
          <Text style={styles.title}>{monthTitle(cursor)}</Text>
          <Pressable
            onPress={() => setCursor(monthKeyAdd(cursor, 1))}
            hitSlop={10}
            style={styles.navBtn}
          >
            <Text style={styles.navText}>›</Text>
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
            const selected = iso === value;
            const isToday = iso === today;
            const disabled = !allowFuture && iso > today;
            return (
              <Pressable
                key={iso}
                onPress={() => select(iso)}
                disabled={disabled}
                style={[
                  styles.cell,
                  selected && styles.cellSelected,
                  isToday && !selected && styles.cellToday,
                ]}
              >
                <Text
                  style={[
                    styles.cellText,
                    selected && { color: colors.onPrimary, fontWeight: '700' },
                    isToday && !selected && { color: colors.primaryHi },
                    disabled && { color: colors.textMuted, opacity: 0.35 },
                  ]}
                >
                  {parseISODate(iso).getDate()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.footer}>
          <Text style={styles.selectedLabel}>{formatDateLong(value)}</Text>
          <Pressable onPress={() => select(today)} style={styles.todayBtn}>
            <Text style={styles.todayText}>{t('dialogs.today')}</Text>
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
    padding: spacing.xl,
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  navBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
  },
  navText: { color: colors.text, fontSize: 22, lineHeight: 24 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  weekRow: { flexDirection: 'row', marginBottom: spacing.xs },
  weekday: {
    flex: 1,
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  cellSelected: { backgroundColor: colors.primary },
  cellToday: { borderWidth: 1, borderColor: colors.primary },
  cellText: { color: colors.text, fontSize: 15 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  selectedLabel: { color: colors.textDim, fontSize: 13 },
  todayBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  todayText: { color: colors.primaryHi, fontSize: 13, fontWeight: '600' },
}));
