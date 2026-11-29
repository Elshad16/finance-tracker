import { themedStyles } from '../theme';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Divider } from '../components/ui';
import { useT } from '../i18n';
import { currencyName } from '../i18n/labels';
import { CURRENCY_CATALOG } from '../lib/defaults';
import { formatNumber, parseAmountInput } from '../lib/money';
import { fetchRates, formatRatesUpdatedAt, mergeRates } from '../lib/rates';
import { currencyByCode } from '../lib/selectors';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing } from '../theme';
import type { CurrencyDef } from '../types';

export function CurrenciesScreen({ onClose }: { onClose: () => void }) {
  const { data, replaceData } = useApp();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState<CurrencyDef | null>(null);
  const [rateInput, setRateInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');

  const base = currencyByCode(data.settings, data.settings.baseCurrency);

  const availableCatalog = useMemo(() => {
    const used = new Set(data.settings.currencies.map((c) => c.code));
    const q = query.trim().toLowerCase();
    return CURRENCY_CATALOG.filter(
      (c) =>
        !used.has(c.code) &&
        (!q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)),
    );
  }, [data.settings.currencies, query]);

  const setBase = (code: string) => {
    if (code === data.settings.baseCurrency) return;
    const target = data.settings.currencies.find((c) => c.code === code);
    if (!target || target.rate <= 0) return;
    const factor = target.rate;
    const currencies = data.settings.currencies.map((c) => ({
      ...c,
      rate: c.rate / factor,
    }));
    replaceData({
      ...data,
      settings: { ...data.settings, baseCurrency: code, currencies },
      transactions: data.transactions.map((t) => ({ ...t, rate: t.rate / factor })),
    });
  };

  const saveRate = () => {
    if (!editing) return;
    const value = parseAmountInput(rateInput);
    if (!(value > 0)) {
      Alert.alert(t('currenciesScreen.invalidRateTitle'), t('currenciesScreen.invalidRateText'));
      return;
    }
    replaceData({
      ...data,
      settings: {
        ...data.settings,
        currencies: data.settings.currencies.map((c) =>
          c.code === editing.code ? { ...c, rate: value } : c,
        ),
      },
    });
    setEditing(null);
  };

  const removeCurrency = (code: string) => {
    if (code === data.settings.baseCurrency) {
      Alert.alert(t('currenciesScreen.cannotDeleteTitle'), t('currenciesScreen.cannotDeleteText'));
      return;
    }
    Alert.alert(t('currenciesScreen.deleteTitle'), t('currenciesScreen.deleteText', { code }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          replaceData({
            ...data,
            settings: {
              ...data.settings,
              currencies: data.settings.currencies.filter((c) => c.code !== code),
            },
          }),
      },
    ]);
  };

  const refreshOnline = async () => {
    try {
      setRefreshing(true);
      const snapshot = await fetchRates(base.code);
      const currencies = mergeRates(data.settings.currencies, snapshot);
      replaceData({
        ...data,
        settings: { ...data.settings, currencies, ratesUpdatedAt: snapshot.updatedAt },
      });
      Alert.alert(
        t('currenciesScreen.updatedTitle'),
        t('currenciesScreen.updatedText', { code: base.code }),
      );
    } catch (err) {
      Alert.alert(
        t('currenciesScreen.updateFailedTitle'),
        `${t('currenciesScreen.updateFailedText')}\n\n${String(err).slice(0, 120)}`,
      );
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.back}>‹ {t('common.back')}</Text>
        </Pressable>
        <Text style={styles.title}>{t('currenciesScreen.title')}</Text>
        <Pressable onPress={() => setAdding(true)} hitSlop={10} style={styles.headerBtn}>
          <Text style={styles.add}>{t('currenciesScreen.addAction')}</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.baseCard}>
          <Text style={styles.baseLabel}>{t('currenciesScreen.base')}</Text>
          <Text style={styles.baseValue}>
            {base.code} · {base.symbol}
          </Text>
          <Text style={styles.baseHint}>{t('currenciesScreen.hint')}</Text>
          <Text style={styles.ratesUpdated}>
            {t('currenciesScreen.updatedAt', {
              date: formatRatesUpdatedAt(data.settings.ratesUpdatedAt),
            })}
          </Text>
          <Button
            title={refreshing ? t('currenciesScreen.refreshing') : t('currenciesScreen.refresh')}
            variant="ghost"
            loading={refreshing}
            onPress={refreshOnline}
            style={{ marginTop: spacing.md, backgroundColor: colors.surfaceAlt }}
          />
        </View>

        <Text style={styles.section}>{t('currenciesScreen.ratesTo', { code: base.code })}</Text>

        <View style={styles.listCard}>
          {data.settings.currencies.map((c, i) => {
            const isBase = c.code === base.code;
            return (
              <View key={c.code}>
                <Pressable
                  onPress={() => {
                    setEditing(c);
                    setRateInput(String(c.rate).replace('.', ','));
                  }}
                  onLongPress={() => removeCurrency(c.code)}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                >
                  <View style={styles.symbolBox}>
                    <Text style={styles.symbol}>{c.symbol}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.code}>
                      {c.code}
                      {isBase ? `  ${t('currenciesScreen.baseSuffix')}` : ''}
                    </Text>
                    <Text style={styles.name} numberOfLines={1}>
                      {currencyName(c)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.rate}>1 = {formatNumber(c.rate, c.rate < 1 ? 4 : 2)}</Text>
                    <Text style={styles.rateSub}>{base.symbol}</Text>
                  </View>
                  {!isBase ? (
                    <Pressable onPress={() => setBase(c.code)} style={styles.starBtn} hitSlop={6}>
                      <Text style={styles.star}>★</Text>
                    </Pressable>
                  ) : null}
                </Pressable>
                {i < data.settings.currencies.length - 1 ? <Divider /> : null}
              </View>
            );
          })}
        </View>
        <Text style={styles.hint}>{t('currenciesScreen.listHint')}</Text>
      </ScrollView>

      <Modal
        visible={!!editing}
        transparent
        animationType="fade"
        onRequestClose={() => setEditing(null)}
        statusBarTranslucent
      >
        <Pressable style={styles.backdrop} onPress={() => setEditing(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>
              {t('currenciesScreen.rateTitle', {
                code: editing?.code ?? '',
                base: base.code,
              })}
            </Text>
            <Text style={styles.sheetHint}>
              {t('currenciesScreen.rateHint', {
                code: editing?.code ?? '',
                base: base.code,
              })}
            </Text>
            <TextInput
              value={rateInput}
              onChangeText={setRateInput}
              keyboardType="decimal-pad"
              style={styles.input}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
            />
            <Button
              title={t('currenciesScreen.save')}
              onPress={saveRate}
              style={{ marginTop: spacing.lg }}
            />
            {editing && editing.code !== base.code ? (
              <Button
                title={t('currenciesScreen.deleteCurrency')}
                variant="ghost"
                onPress={() => {
                  const code = editing.code;
                  setEditing(null);
                  removeCurrency(code);
                }}
                textStyle={{ color: colors.expense }}
                style={{ marginTop: spacing.sm, backgroundColor: 'transparent' }}
              />
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={adding}
        transparent
        animationType="slide"
        onRequestClose={() => setAdding(false)}
        statusBarTranslucent
      >
        <Pressable style={styles.backdropBottom} onPress={() => setAdding(false)}>
          <Pressable style={styles.sheetBottom} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>{t('currenciesScreen.addTitle')}</Text>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('currenciesScreen.search')}
              placeholderTextColor={colors.textMuted}
              style={styles.search}
            />
            <FlatList
              data={availableCatalog}
              keyExtractor={(item) => item.code}
              style={{ maxHeight: 380 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    replaceData({
                      ...data,
                      settings: {
                        ...data.settings,
                        currencies: [
                          ...data.settings.currencies,
                          { ...item, rate: 1 },
                        ],
                      },
                    });
                    setAdding(false);
                    setQuery('');
                  }}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                >
                  <View style={styles.symbolBox}>
                    <Text style={styles.symbol}>{item.symbol}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.code}>{item.code}</Text>
                    <Text style={styles.name}>{currencyName(item)}</Text>
                  </View>
                  <Text style={styles.plus}>+</Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <Text style={styles.empty}>{t('currenciesScreen.allAdded')}</Text>
              }
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerBtn: { minWidth: 84 },
  back: { color: colors.textDim, fontSize: 15 },
  add: { color: colors.primaryHi, fontSize: 15, fontWeight: '600', textAlign: 'right' },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  baseCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  baseLabel: { color: colors.textMuted, fontSize: 12 },
  baseValue: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 4 },
  baseHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: spacing.sm },
  ratesUpdated: {
    color: colors.textDim,
    fontSize: 11,
    marginTop: spacing.sm,
    fontWeight: '600',
  },
  section: {
    color: colors.textDim,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  listCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.lg,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12 },
  symbolBox: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: { color: colors.text, fontSize: 16, fontWeight: '700' },
  code: { color: colors.text, fontSize: 15, fontWeight: '700' },
  name: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  rate: { color: colors.text, fontSize: 14, fontWeight: '600' },
  rateSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  starBtn: { width: 28, alignItems: 'flex-end' },
  star: { color: colors.warning, fontSize: 16 },
  plus: { color: colors.primaryHi, fontSize: 22, fontWeight: '600' },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: spacing.md,
    lineHeight: 18,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  backdropBottom: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  sheetBottom: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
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
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  sheetHint: { color: colors.textMuted, fontSize: 12, marginTop: 4, marginBottom: spacing.md },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: '600',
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
    marginVertical: spacing.sm,
  },
  empty: { color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.xl },
}));
