import { themedStyles } from '../theme';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { deriveGradient, type GradientStops } from '../lib/color';
import { colors, radius } from '../theme';

/**
 * Градиентная карточка: акцент + второй стоп, сдвинутый по оттенку на +40°.
 * Белый текст на ней читаем (контраст ≥ 4.5), см. deriveGradient.
 */
export function GradientCard({
  children,
  style,
  innerStyle,
  colors: stops,
  borderRadius = radius.xl,
  shadow = true,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  innerStyle?: StyleProp<ViewStyle>;
  /** Переопределить стопы (иначе выводятся из акцента темы). */
  colors?: [string, string];
  borderRadius?: number;
  shadow?: boolean;
}) {
  const gradient: GradientStops = stops
    ? { from: stops[0], to: stops[1] }
    : deriveGradient(colors.primary);

  return (
    <View style={[styles.outer, shadow && styles.shadow, { borderRadius }, style]}>
      <LinearGradient
        colors={[gradient.from, gradient.to]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius }]}
        pointerEvents="none"
      />
      <View style={[styles.inner, { borderRadius }, innerStyle]}>{children}</View>
    </View>
  );
}

const styles = themedStyles((palette) => ({
  outer: { overflow: 'hidden' },
  shadow: {
    shadowColor: palette.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 4,
  },
  inner: { width: '100%' },
}));
