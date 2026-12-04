import { themedStyles } from './src/theme';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddTransactionSheet } from './src/screens/AddTransactionSheet';
import { AccountsScreen } from './src/screens/AccountsScreen';
import { DebtsScreen } from './src/screens/DebtsScreen';
import { SubscriptionsScreen } from './src/screens/SubscriptionsScreen';
import { WorkScreen } from './src/screens/WorkScreen';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { BudgetsScreen } from './src/screens/BudgetsScreen';
import { GoalsScreen } from './src/screens/GoalsScreen';
import { RecurringScreen } from './src/screens/RecurringScreen';
import { CategoriesScreen } from './src/screens/CategoriesScreen';
import { CurrenciesScreen } from './src/screens/CurrenciesScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { StatsScreen } from './src/screens/StatsScreen';
import { TransactionsScreen } from './src/screens/TransactionsScreen';
import { CalculatorScreen } from './src/screens/CalculatorScreen';
import { Icon, type IconName } from './src/components/Icon';
import { FadeInView, FadeSwap } from './src/components/FadeIn';
import { I18nProvider, useT } from './src/i18n';
import { withAlpha } from './src/lib/accent';
import { EXIT_HINT_MS, buildBackLayers, resolveBack } from './src/lib/back';
import { currentMonthKey } from './src/lib/date';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import type { TabKey, Transaction, TxType } from './src/types';
import { colors, radius, spacing } from './src/theme';

const TABS: Array<{ key: TabKey; icon: IconName }> = [
  { key: 'home', icon: 'home' },
  { key: 'transactions', icon: 'list' },
  { key: 'calc', icon: 'calc' },
  { key: 'stats', icon: 'chart' },
  { key: 'settings', icon: 'settings' },
];

function Shell() {
  const { ready, notice, dismissNotice, data, updateSettings } = useApp();
  const { palette, version } = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('home');
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [sheet, setSheet] = useState<{ type: TxType; initial: Transaction | null } | null>(
    null,
  );
  const [overlay, setOverlay] = useState<
    'categories' | 'currencies' | 'budgets' | 'goals' | 'recurring' | 'accounts' | 'debts' | 'subscriptions' | 'work' | null
  >(null);

  const [accountFilter, setAccountFilterState] = useState<string>(
    data.settings.accountFilter ?? 'all',
  );
  const setAccountFilter = useCallback(
    (id: string) => {
      setAccountFilterState(id);
      updateSettings({ accountFilter: id === 'all' ? undefined : id });
    },
    [updateSettings],
  );

  useEffect(() => {
    if (!ready) return;
    setAccountFilterState(data.settings.accountFilter ?? 'all');
  }, [ready, data.settings.accountFilter]);
  const [sheetDirty, setSheetDirty] = useState(false);
  const [backHint, setBackHint] = useState<string | null>(null);
  const [exitArmed, setExitArmed] = useState(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const layers = useMemo(() => buildBackLayers(overlay, !!sheet), [overlay, sheet]);
  const dirtyLayers = useMemo(() => (sheetDirty ? ['sheet'] : []), [sheetDirty]);

  const closeLayer = useCallback(
    (layer: string) => {
      if (layer === 'sheet') {
        setSheet(null);
        setSheetDirty(false);
        return;
      }
      if (layer.startsWith('overlay:')) setOverlay(null);
    },
    [],
  );

  // Кнопка/жест «Назад» на Android: слои → вкладка → двойное нажатие для выхода.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const action = resolveBack({ layers, tab, exitArmed, dirtyLayers });
      switch (action.type) {
        case 'closeLayer':
          closeLayer(action.layer);
          return true;
        case 'confirmDiscard':
          Alert.alert(t('common.discardTitle'), t('common.discardText'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('common.discard'),
              style: 'destructive',
              onPress: () => closeLayer(action.layer),
            },
          ]);
          return true;
        case 'switchTab':
          setTab(action.tab);
          return true;
        case 'confirmExit':
          setBackHint(t('app.pressBackAgain'));
          setExitArmed(true);
          if (exitTimer.current) clearTimeout(exitTimer.current);
          exitTimer.current = setTimeout(() => {
            setExitArmed(false);
            setBackHint(null);
          }, EXIT_HINT_MS);
          return true;
        case 'exit':
          BackHandler.exitApp();
          return true;
        default:
          return false;
      }
    });
    return () => {
      sub.remove();
      if (exitTimer.current) clearTimeout(exitTimer.current);
    };
  }, [layers, tab, exitArmed, dirtyLayers, closeLayer, t]);

  useEffect(() => {
    if (
      accountFilter !== 'all' &&
      !data.accounts.some((account) => account.id === accountFilter)
    ) {
      setAccountFilter('all');
    }
  }, [accountFilter, data.accounts]);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <Text style={styles.logo}>₸</Text>
        <ActivityIndicator color={colors.primaryHi} />
      </View>
    );
  }

  const openNew = (type: TxType) => setSheet({ type, initial: null });
  const openTx = (tx: Transaction) => setSheet({ type: tx.type, initial: tx });

  return (
    <View key={`theme-${version}`} style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />

      {backHint ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{backHint}</Text>
        </View>
      ) : null}

      {notice ? (
        <Pressable onPress={dismissNotice} style={styles.notice}>
          <Text style={styles.noticeText}>{notice}</Text>
        </Pressable>
      ) : null}

      <FadeInView style={{ flex: 1 }} offset={0} duration={200}>
      <View style={{ flex: 1 }}>
        <FadeSwap trigger={tab} style={{ flex: 1 }}>
        {tab === 'home' ? (
          <HomeScreen
            monthKey={monthKey}
            onChangeMonth={setMonthKey}
            onAdd={openNew}
            onOpenTx={openTx}
            onOpenAll={() => setTab('transactions')}
            onOpenBudgets={() => setOverlay('budgets')}
            onOpenGoals={() => setOverlay('goals')}
            onOpenDebts={() => setOverlay('debts')}
            onOpenSubscriptions={() => setOverlay('subscriptions')}
            onOpenWork={() => setOverlay('work')}
            accountFilter={accountFilter}
            onChangeAccountFilter={setAccountFilter}
          />
        ) : null}
        {tab === 'transactions' ? (
          <TransactionsScreen
            monthKey={monthKey}
            onChangeMonth={setMonthKey}
            onOpenTx={openTx}
            accountFilter={accountFilter}
            onChangeAccountFilter={setAccountFilter}
          />
        ) : null}
        {tab === 'calc' ? (
          <CalculatorScreen />
        ) : null}
        {tab === 'stats' ? (
          <StatsScreen monthKey={monthKey} onChangeMonth={setMonthKey} />
        ) : null}
        {tab === 'settings' ? (
          <SettingsScreen
            onOpenCategories={() => setOverlay('categories')}
            onOpenCurrencies={() => setOverlay('currencies')}
            onOpenBudgets={() => setOverlay('budgets')}
            onOpenGoals={() => setOverlay('goals')}
            onOpenRecurring={() => setOverlay('recurring')}
            onOpenAccounts={() => setOverlay('accounts')}
            onOpenDebts={() => setOverlay('debts')}
            onOpenSubscriptions={() => setOverlay('subscriptions')}
            onOpenWork={() => setOverlay('work')}
          />
        ) : null}
        </FadeSwap>
      </View>

      <View style={[styles.tabBarWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.tabBar}>
          {TABS.map((item) => (
            <TabButton
              key={item.key}
              item={item}
              label={t(`nav.${item.key}`)}
              active={tab === item.key}
              onPress={() => setTab(item.key)}
            />
          ))}
        </View>
      </View>
      </FadeInView>

      <AddTransactionSheet
        visible={!!sheet}
        initial={sheet?.initial ?? null}
        defaultType={sheet?.type ?? 'expense'}
        onClose={() => {
          setSheet(null);
          setSheetDirty(false);
        }}
        onDirtyChange={setSheetDirty}
      />

      {/*
        Оверлеи позиционируются абсолютно и не наследуют paddingTop корня
        (в Yoga absolute-ребёнок отсчитывается от border-box без учёта padding),
        поэтому сдвигаем их ниже статус-бара сами.
      */}
      {overlay === 'categories' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <CategoriesScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'currencies' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <CurrenciesScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'budgets' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <BudgetsScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'goals' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <GoalsScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'recurring' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <RecurringScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'work' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <WorkScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'subscriptions' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <SubscriptionsScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'debts' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <DebtsScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
      {overlay === 'accounts' ? (
        <View style={[styles.overlay, { top: insets.top }]}>
          <FadeInView style={{ flex: 1 }} offset={10}>
          <AccountsScreen onClose={() => setOverlay(null)} />
        </FadeInView>
        </View>
      ) : null}
    </View>
  );
}

function AppShell() {
  const { data } = useApp();
  return (
    <I18nProvider setting={data.settings.language}>
      <Shell />
    </I18nProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <AppProvider>
            <AppShell />
          </AppProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * Вкладка со «стеклянной» плашкой: размытие (BlurView), полупрозрачный акцент,
 * тонкая светлая рамка. Плашка охватывает иконку и подпись и плавно появляется.
 */
function TabButton({
  item,
  label,
  active,
  onPress,
}: {
  item: (typeof TABS)[number];
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [active, progress]);

  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  return (
    <Pressable
      testID={`tab-${item.key}`}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={styles.tab}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.tabPill, { opacity: progress, transform: [{ scale }] }]}
      >
        <BlurView
          intensity={28}
          tint={colors.isDark ? 'dark' : 'light'}
          experimentalBlurMethod={
            Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : 'none'
          }
          style={styles.tabPillBlur}
        />
        <View style={styles.tabPillTint} />
      </Animated.View>

      <Icon name={item.icon} size={20} color={active ? colors.primaryHi : colors.textMuted} />
      <Text
        style={[styles.tabLabel, active && styles.tabLabelActive]}
        numberOfLines={1}
        ellipsizeMode="tail"
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.15}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themedStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  loading: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  logo: { color: colors.primaryHi, fontSize: 44, fontWeight: '800' },
  tabBarWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    shadowColor: colors.shadow,
    shadowOpacity: 1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 5,
  },
  tabPill: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    left: 2,
    right: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(17,17,20,0.10)',
  },
  tabPillBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  tabPillTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: withAlpha(colors.primary, colors.isDark ? 0.2 : 0.12),
  },
  tabLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: colors.primaryHi, fontWeight: '700' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
  },
  notice: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: 96,
    zIndex: 100,
    elevation: 12,
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  noticeText: { color: colors.white, fontSize: 13, fontWeight: '600' },
}));
