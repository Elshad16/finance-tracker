import { themedStyles } from '../theme';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, font, radius, spacing } from '../theme';
import { Icon } from './Icon';
import { t } from '../i18n';

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Ловит ошибки рендера, чтобы вместо красного экрана пользователь увидел
 * понятное сообщение и мог продолжить работу. Данные в AsyncStorage не трогаются.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.warn('Ошибка приложения:', error, info.componentStack);
  }

  reset = (): void => this.setState({ error: null });

  render(): React.ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <View style={styles.root}>
        <Icon name="alert" size={40} color={colors.danger} />
        <Text style={styles.title}>{t('errors.title')}</Text>
        <Text style={styles.text}>{t('errors.text')}</Text>
        <ScrollView style={styles.errorBox} contentContainerStyle={{ padding: spacing.md }}>
          <Text style={styles.errorText} selectable>
            {error.message || String(error)}
          </Text>
        </ScrollView>
        <Pressable onPress={this.reset} style={styles.button}>
          <Text style={styles.buttonText}>{t('errors.retry')}</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = themedStyles((colors) => ({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  icon: { fontSize: 44, marginBottom: spacing.md },
  title: {
    color: colors.text,
    fontSize: font.h3,
    fontWeight: '800',
    marginBottom: spacing.sm,
  },
  text: {
    color: colors.textDim,
    fontSize: font.small,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  errorBox: {
    maxHeight: 160,
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  errorText: {
    color: colors.expense,
    fontSize: 12,
    fontFamily: 'monospace',
  },
  button: {
    marginTop: spacing.xl,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xxl,
    paddingVertical: 14,
    borderRadius: radius.md,
  },
  buttonText: { color: colors.onPrimary, fontSize: font.body, fontWeight: '700' },
}));
