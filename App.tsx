import { themedStyles } from './src/theme';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddTransactionSheet } from './src/screens/AddTransactionSheet';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { BudgetsScreen } from './src/screens/BudgetsScreen';
import { RecurringScreen } from './src/screens/RecurringScreen';
import { CategoriesScreen } from './src/screens/CategoriesScreen';
import { CurrenciesScreen } from './src/screens/CurrenciesScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { StatsScreen } from './src/screens/StatsScreen';
import { TransactionsScreen } from './src/screens/TransactionsScreen';
import { Icon, type IconName } from './src/components/Icon';
import { currentMonthKey } from './src/lib/date';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import type { TabKey, Transaction, TxType } from './src/types';
import { colors, radius, spacing } from './src/theme';

const TABS: Array<{ key: TabKey; label: string; icon: IconName }> = [
  { key: 'home', label: 'Главная', icon: 'home' },
  { key: 'transactions', label: 'Операции', icon: 'list' },
  { key: 'stats', label: 'Статистика', icon: 'chart' },
  { key: 'settings', label: 'Настройки', icon: 'settings' },
];

function Shell() {
  const { ready, notice, dismissNotice } = useApp();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('home');
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [sheet, setSheet] = useState<{ type: TxType; initial: Transaction | null } | null>(
    null,
  );
  const [overlay, setOverlay] = useState<
    'categories' | 'currencies' | 'budgets' | 'recurring' | null
  >(null);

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
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />

      {notice ? (
        <Pressable onPress={dismissNotice} style={styles.notice}>
          <Text style={styles.noticeText}>{notice}</Text>
        </Pressable>
      ) : null}

      <View style={{ flex: 1 }}>
        {tab === 'home' ? (
          <HomeScreen
            monthKey={monthKey}
            onChangeMonth={setMonthKey}
            onAdd={openNew}
            onOpenTx={openTx}
            onOpenAll={() => setTab('transactions')}
            onOpenBudgets={() => setOverlay('budgets')}
          />
        ) : null}
        {tab === 'transactions' ? (
          <TransactionsScreen
            monthKey={monthKey}
            onChangeMonth={setMonthKey}
            onOpenTx={openTx}
          />
        ) : null}
        {tab === 'stats' ? (
          <StatsScreen monthKey={monthKey} onChangeMonth={setMonthKey} />
        ) : null}
        {tab === 'settings' ? (
          <SettingsScreen
            onOpenCategories={() => setOverlay('categories')}
            onOpenCurrencies={() => setOverlay('currencies')}
            onOpenBudgets={() => setOverlay('budgets')}
            onOpenRecurring={() => setOverlay('recurring')}
          />
        ) : null}
      </View>

      <View style={[styles.tabBarWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.tabBar}>
          {TABS.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                testID={`tab-${item.key}`}
                onPress={() => setTab(item.key)}
                style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.tabIconWrap, active && styles.tabIconWrapActive]}>
                  <Icon
                    name={item.icon}
                    size={21}
                    color={active ? colors.text : colors.textMuted}
                  />
                </View>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <AddTransactionSheet
        visible={!!sheet}
        initial={sheet?.initial ?? null}
        defaultType={sheet?.type ?? 'expense'}
        onClose={() => setSheet(null)}
      />

      {overlay === 'categories' ? (
        <View style={styles.overlay}>
          <CategoriesScreen onClose={() => setOverlay(null)} />
        </View>
      ) : null}
      {overlay === 'currencies' ? (
        <View style={styles.overlay}>
          <CurrenciesScreen onClose={() => setOverlay(null)} />
        </View>
      ) : null}
      {overlay === 'budgets' ? (
        <View style={styles.overlay}>
          <BudgetsScreen onClose={() => setOverlay(null)} />
        </View>
      ) : null}
      {overlay === 'recurring' ? (
        <View style={styles.overlay}>
          <RecurringScreen onClose={() => setOverlay(null)} />
        </View>
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <AppProvider>
            <Shell />
          </AppProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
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
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 2 },
  tabIconWrap: {
    width: 62,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconWrapActive: {
    backgroundColor: colors.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(17,17,20,0.07)',
  },
  tabLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: colors.text, fontWeight: '700' },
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
