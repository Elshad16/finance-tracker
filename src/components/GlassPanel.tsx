import { themedStyles } from '../theme';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { radius, spacing } from '../theme';

/**
 * Стеклянная панель поверх градиента: полупрозрачный белый градиент
 * (22% → 6%) и тонкая светлая рамка 1px (25%).
 *
 * BlurView намеренно не используется: на Android он нестабилен и дорог,
 * а нужный эффект даёт полупрозрачный слой поверх цветного градиента.
 * Панель лёгкая — можно ставить несколько, но на экране держим один
 * «тяжёлый» акцент (градиент + свечение).
 */
export function GlassPanel({
  children,
  style,
  borderRadius = radius.lg,
  padding = spacing.lg,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
  padding?: number;
}) {
  return (
    <View style={[styles.panel, { borderRadius, padding }, style]}>
      <LinearGradient
        colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.06)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius }]}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  panel: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
}));
