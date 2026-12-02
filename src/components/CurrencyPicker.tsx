import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber } from '../lib/money';
import { useT } from '../i18n';
import { currencyName } from '../i18n/labels';
import type { CurrencyDef } from '../types';
import { colors, radius, spacing } from '../theme';

export function CurrencyPickerModal({
  visible,
  currencies,
  baseCode,
  selected,
  onClose,
  onSelect,
  inline = false,
}: {
  visible: boolean;
  currencies: CurrencyDef[];
  baseCode: string;
  selected: string;
  onClose: () => void;
  onSelect: (code: string) => void;
  /** true — рендерить поверх родительского модального окна, без вложенного Modal. */
  inline?: boolean;
}) {
  const [query, setQuery] = useState('');
  const { t } = useT();
  const insets = useSafeAreaInsets();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return currencies;
    return currencies.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.includes(q),
    );
  }, [currencies, query]);

  const content = (
    <Pressable style={styles.backdrop} onPress={onClose}>
      <Pressable
        style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
        onPress={(e) => e.stopPropagation()}
      >
        <View style={styles.handle} />
        <Text style={styles.title}>{t('picker.title')}</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('picker.search')}
          placeholderTextColor={colors.textMuted}
          style={styles.search}
          autoCorrect={false}
        />
        <FlatList
          data={list}
          keyExtractor={(item) => item.code}
          style={{ maxHeight: 420 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const active = item.code === selected;
            const isBase = item.code === baseCode;
            return (
              <Pressable
                onPress={() => {
                  onSelect(item.code);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.row,
                  active && styles.rowActive,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <View style={styles.symbolBox}>
                  <Text style={styles.symbol}>{item.symbol}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.code}>
                    {item.code}
                    {isBase ? `  ${t('picker.isBase')}` : ''}
                  </Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {currencyName(item)}
                  </Text>
                </View>
                <Text style={styles.rate}>
                  1 = {formatNumber(item.rate, item.rate < 1 ? 4 : 2)}
                </Text>
              </Pressable>
            );
          }}
          ListEmptyComponent={<Text style={styles.empty}>{t('picker.empty')}</Text>}
        />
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
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {content}
    </Modal>
  );
}

export function CurrencyPill({
  code,
  symbol,
  onPress,
}: {
  code: string;
  symbol: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.pillText}>
        {code} {symbol}
      </Text>
      <Text style={styles.pillChevron}>⌄</Text>
    </Pressable>
  );
}

const styles = themedStyles((colors) => ({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  inlineOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    elevation: 40,
  },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  search: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  rowActive: { backgroundColor: colors.primarySoft },
  symbolBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: { color: colors.text, fontSize: 17, fontWeight: '700' },
  code: { color: colors.text, fontSize: 15, fontWeight: '700' },
  name: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  rate: { color: colors.textDim, fontSize: 12 },
  empty: {
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  pillChevron: { color: colors.textDim, fontSize: 13 },
}));
