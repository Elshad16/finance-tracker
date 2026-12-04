import React, { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from '../hooks/useReducedMotion';

/**
 * Появление элемента: мягкое увеличение прозрачности и небольшой сдвиг вверх.
 * Уважает системную настройку «уменьшить движение».
 */
export function FadeInView({
  children,
  style,
  offset = 8,
  duration = 220,
  enabled = true,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  offset?: number;
  duration?: number;
  enabled?: boolean;
}) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!enabled || reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration,
      useNativeDriver: true,
    }).start();
  }, [enabled, reduced, duration, progress]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [offset, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Плавная смена содержимого при изменении `trigger` (вкладка, счёт, месяц,
 * фильтры). Первый рендер не анимируется — чтобы экран не «мигал» при старте.
 */
export function FadeSwap({
  children,
  trigger,
  style,
  offset = 6,
  duration = 190,
  enabled = true,
}: {
  children?: React.ReactNode;
  trigger: string | number;
  style?: StyleProp<ViewStyle>;
  offset?: number;
  duration?: number;
  enabled?: boolean;
}) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!enabled || reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration,
      useNativeDriver: true,
    }).start();
  }, [trigger, enabled, reduced, duration, progress]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0.45, 1],
          }),
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [offset, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Лёгкий scale-эффект нажатия для кнопок и чипов. */
export function usePressScale(scaleTo = 0.96) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  return {
    scale,
    onPressIn: () => {
      if (reduced) return;
      Animated.spring(scale, {
        toValue: scaleTo,
        useNativeDriver: true,
        friction: 8,
        tension: 220,
      }).start();
    },
    onPressOut: () => {
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        friction: 8,
        tension: 220,
      }).start();
    },
  };
}
