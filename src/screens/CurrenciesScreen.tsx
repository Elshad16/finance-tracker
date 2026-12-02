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
import { formatDateShort } from '../lib/date';
import { formatNumber, parseAmountInput } from '../lib/money';
import { applyAutoRates, fetchNbkRates, formatRatesUpdatedAt } from '../lib/rates';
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
  /** Последние авто-курсы из источника — чтобы «Сбросить на авто» вернуло их без сети. */
  const [lastAutoRates, setLastAutoRates] = useState<Record<string, number> | null>(null);

  const base = currencyByCode(data.settings, data.settings.baseCurrency);

  const autoRateFor = (code: string): number | undefined => {
    const value = lastAutoRates?.[code];
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
  };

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
    // Курсы пересчитываются к новой базе; у неё самой ручного курса быть не может.
    const currencies = data.settings.currencies.map((c) =>
      c.code === code
        ? { ...c, rate: c.rate / factor, manualRate: undefined }
        : { ...c, rate: c.rate / factor },
    );
    setLastAutoRates(null);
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
    const baseCurrency = data.settings.baseCurrency;
    replaceData({
      ...data,
      settings: {
        ...data.settings,
        currencies: data.settings.currencies.map((c) =>
          c.code === editing.code
            ? {
                ...c,
                rate: value,
                // Сохранённый вручную курс автообновление больше не перезапишет.
                ...(c.code === baseCurrency ? {} : { manualRate: true }),
              }
            : c,
        ),
      },
    });
    setEditing(null);
  };

  /** Снимает ручной флаг: подставляем последний известный авто-курс, если он есть. */
  const resetManualRate = (code: string) => {
    const autoRate = autoRateFor(code);
    replaceData({
      ...data,
      settings: {
        ...data.settings,
        currencies: data.settings.currencies.map((c) =>
          c.code === code
            ? { ...c, rate: autoRate ?? c.rate, manualRate: undefined }
            : c,
        ),
      },
    });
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
      // Основной источник — официальные курсы НБ РК, при сбое — резервный er-api.
      const auto = await fetchNbkRates(base.code);
      setLastAutoRates(auto.rates);
      const applied = applyAutoRates(data.settings.currencies, auto.rates, base.code, {
        source: auto.source,
        date: auto.date,
      });
      replaceData({
        ...data,
        settings: {
          ...data.settings,
          currencies: applied.currencies,
          ratesUpdatedAt: new Date().toISOString(),
          ratesSource: applied.meta.source,
          ratesDate: applied.meta.date,
        },
      });
      const keptNote =
        applied.manualKept > 0
          ? `\n\n${t('rates.manualKept', { count: applied.manualKept })}`
          : '';
      Alert.alert(
        t('currenciesScreen.updatedTitle'),
        `${t('currenciesScreen.updatedText', { code: base.code })}${keptNote}`,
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

  // Под кнопкой обновления показываем, откуда курсы и на какую дату.
  const ratesSourceLabel = (() => {
    const { ratesSource, ratesDate, ratesUpdatedAt } = data.settings;
    if (ratesSource === 'nbk') {
      return t('rates.sourceNbk', {
        date: ratesDate ? formatDateShort(ratesDate) : formatRatesUpdatedAt(ratesUpdatedAt),
      });
    }
    if (ratesSource === 'er-api') {
      return t('rates.sourceFallback', {
        date: formatRatesUpdatedAt(ratesUpdatedAt),
      });
    }
    return t('currenciesScreen.updatedAt', {
      date: formatRatesUpdatedAt(ratesUpdatedAt),
    });
  })();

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
          <Button
            title={refreshing ? t('currenciesScreen.refreshing') : t('currenciesScreen.refresh')}
            variant="ghost"
            loading={refreshing}
            onPress={refreshOnline}
            style={{ marginTop: spacing.md, backgroundColor: colors.surfaceAlt }}
          />
          <Text style={styles.ratesSource}>{ratesSourceLabel}</Text>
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
                    {!isBase && c.manualRate ? (
                      <Text style={styles.manualBadge}>{t('rates.manual')}</Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.rate}>1 = {formatNumber(c.rate, c.rate < 1 ? 4 : 2)}</Text>
                    <Text style={styles.rateSub}>{base.symbol}</Text>
                    {!isBase && c.manualRate ? (
                      <Pressable
                        onPress={() => resetManualRate(c.code)}
                        hitSlop={8}
                        style={styles.resetBtn}
                      >
                        <Text style={styles.resetText}>{t('rates.resetAuto')}</Text>
                      </Pressable>
                    ) : null}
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
        <Text style={styles.nbkNote}>{t('rates.nbkNote')}</Text>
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
                          // Если авто-курс этой валюты уже известен — сразу подставляем.
                          { ...item, rate: autoRateFor(item.code) ?? 1 },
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
  ratesSource: {
    color: colors.textDim,
    fontSize: 11,
    marginTop: spacing.sm,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 16,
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
  manualBadge: {
    color: colors.warning,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  resetBtn: { marginTop: 4 },
  resetText: { color: colors.primaryHi, fontSize: 10, fontWeight: '700' },
  nbkNote: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: spacing.lg,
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
