import { themedStyles } from '../theme';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from './Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '../i18n';
import { colors, spacing } from '../theme';

/**
 * Единая шапка экрана-оверлея: «‹ Назад» слева, заголовок по центру,
 * действие справа (или пустой блок той же ширины, чтобы заголовок оставался
 * по центру). Высота не меньше 44dp — удобная цель для нажатия.
 */
export function ScreenHeader({
  title,
  onBack,
  backLabel,
  rightLabel,
  onRight,
  right,
  insetTop = false,
}: {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  rightLabel?: string;
  onRight?: () => void;
  right?: React.ReactNode;
  /**
   * true — шапка внутри Modal с собственным SafeAreaProvider (другое окно):
   * добавляем системный отступ сверху. Экраны внутри корня App его уже получают
   * от корневого контейнера, поэтому по умолчанию false.
   */
  insetTop?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { t } = useT();

  return (
    <View style={[styles.root, insetTop && { paddingTop: insets.top }]}>
      <View style={styles.side}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={10}
            accessibilityRole="button"
            style={styles.backBtn}
          >
            <View style={styles.backRow}>
              <Icon name="chevronLeft" size={18} color={colors.textDim} />
              <Text style={styles.backText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {backLabel ?? t('common.back')}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>

      <Text
        style={styles.title}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.3}
      >
        {title}
      </Text>

      <View style={[styles.side, styles.sideRight]}>
        {right ??
          (rightLabel && onRight ? (
            <Pressable
              onPress={onRight}
              hitSlop={10}
              accessibilityRole="button"
              style={styles.rightBtn}
            >
              <Text
                style={styles.rightText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.3}
              >
                {rightLabel}
              </Text>
            </Pressable>
          ) : null)}
      </View>
    </View>
  );
}

const styles = themedStyles((colors) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  side: {
    minWidth: 84,
    minHeight: 44,
    justifyContent: 'center',
  },
  sideRight: { alignItems: 'flex-end' },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
  },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  backText: { color: colors.textDim, fontSize: 15 },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: spacing.xs,
  },
  rightBtn: {
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rightText: {
    color: colors.primaryHi,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
  },
}));
