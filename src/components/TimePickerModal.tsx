import { themedStyles } from '../theme';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '../theme';
import { t } from '../i18n';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

export function TimePickerModal({
  visible,
  hour,
  minute,
  onClose,
  onChange,
}: {
  visible: boolean;
  hour: number;
  minute: number;
  onClose: () => void;
  onChange: (hour: number, minute: number) => void;
}) {
  const [h, setH] = useState(hour);
  const [m, setM] = useState(minute);
  const insets = useSafeAreaInsets();

  React.useEffect(() => {
    if (visible) {
      setH(hour);
      setM(minute);
    }
  }, [visible, hour, minute]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text style={styles.title}>{t('dialogs.timeTitle')}</Text>

          <View style={styles.columns}>
            <View style={styles.col}>
              <Text style={styles.colLabel}>{t('dialogs.hours')}</Text>
              <ScrollView style={{ height: 190 }} showsVerticalScrollIndicator={false}>
                {HOURS.map((v) => (
                  <Pressable
                    key={v}
                    onPress={() => setH(v)}
                    style={[styles.value, v === h && styles.valueActive]}
                  >
                    <Text style={[styles.valueText, v === h && styles.valueTextActive]}>
                      {String(v).padStart(2, '0')}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <View style={styles.col}>
              <Text style={styles.colLabel}>{t('dialogs.minutes')}</Text>
              <ScrollView style={{ height: 190 }} showsVerticalScrollIndicator={false}>
                {MINUTES.map((v) => (
                  <Pressable
                    key={v}
                    onPress={() => setM(v)}
                    style={[styles.value, v === m && styles.valueActive]}
                  >
                    <Text style={[styles.valueText, v === m && styles.valueTextActive]}>
                      {String(v).padStart(2, '0')}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onChange(h, m);
                onClose();
              }}
              style={styles.okBtn}
            >
              <Text style={styles.okText}>{t('dialogs.done')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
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
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: spacing.lg,
  },
  columns: { flexDirection: 'row', gap: spacing.md },
  col: { flex: 1 },
  colLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  value: {
    paddingVertical: 9,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  valueActive: { backgroundColor: colors.primary },
  valueText: { color: colors.textDim, fontSize: 16 },
  valueTextActive: { color: colors.onPrimary, fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  cancelBtn: { paddingHorizontal: spacing.lg, paddingVertical: 10 },
  cancelText: { color: colors.textDim, fontSize: 15 },
  okBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  okText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
}));
