import { themedStyles } from '../theme';
import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';

import { readableTextColor } from '../lib/accent';
import { usePressScale } from './FadeIn';
import { normalizeIcon } from '../lib/icons';
import { Icon } from './Icon';
import { colors, font, radius, spacing } from '../theme';

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.75 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
  textStyle,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'income' | 'expense';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: object;
}) {
  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.danger
        : variant === 'income'
          ? colors.income
          : variant === 'expense'
            ? colors.expense
            : colors.surfaceAlt;
  const fg =
    variant === 'primary'
      ? colors.onPrimary
      : variant === 'danger' || variant === 'income' || variant === 'expense'
        ? readableTextColor(bg)
        : colors.text;
  const pressScale = usePressScale();
  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled || loading}
      onPressIn={pressScale.onPressIn}
      onPressOut={pressScale.onPressOut}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      style={[
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1 },
        style,
        { transform: [{ scale: pressScale.scale }] },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <Text
          style={[styles.buttonText, { color: fg }, textStyle]}
          numberOfLines={1}
          ellipsizeMode="tail"
          maxFontSizeMultiplier={1.2}
        >
          {title}
        </Text>
      )}
    </AnimatedPressable>
  );
}

export function Chip({
  label,
  active,
  onPress,
  color = colors.primary,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  const pressScale = usePressScale(0.94);
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={pressScale.onPressIn}
      onPressOut={pressScale.onPressOut}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(active) }}
      style={[
        styles.chip,
        active && { backgroundColor: color, borderColor: color },
        { transform: [{ scale: pressScale.scale }] },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          active && { color: readableTextColor(color), fontWeight: '700' },
        ]}
        numberOfLines={1}
        ellipsizeMode="tail"
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

export function SectionTitle({
  children,
  action,
  onAction,
}: {
  children: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {children}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  text,
}: {
  icon: string;
  title: string;
  text?: string;
}) {
  return (
    <View style={styles.empty}>
      <Icon name={normalizeIcon(undefined, icon, 'tag')} size={40} color={colors.textMuted} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={styles.emptyText}>{text}</Text> : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

export function Segmented({
  value,
  options,
  onChange,
  activeColor,
}: {
  value: string;
  options: Array<{ key: string; label: string; color?: string }>;
  onChange: (key: string) => void;
  activeColor?: string;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const active = opt.key === value;
        const bg = opt.color ?? activeColor ?? colors.primary;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            style={[styles.segment, active && { backgroundColor: bg }]}
          >
            <Text
              style={[
                styles.segmentText,
                active && { color: readableTextColor(bg), fontWeight: '700' },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({
  value,
  onChangeText,
  placeholder,
  keyboardType,
  maxLength,
  autoFocus,
  multiline,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'number-pad';
  maxLength?: number;
  autoFocus?: boolean;
  multiline?: boolean;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      keyboardType={keyboardType}
      maxLength={maxLength}
      autoFocus={autoFocus}
      multiline={multiline}
      style={[styles.field, multiline && { height: 84, textAlignVertical: 'top' }]}
    />
  );
}

const styles = themedStyles((colors) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.lg,
  },
  button: {
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonText: {
    fontSize: font.body,
    fontWeight: '700',
  },
  chip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    color: colors.textDim,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.md,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: font.small + 1,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  sectionAction: {
    color: colors.primaryHi,
    fontSize: 13,
    fontWeight: '600',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  emptyIcon: { fontSize: 40, marginBottom: spacing.sm },
  emptyTitle: { color: colors.text, fontSize: font.body, fontWeight: '600' },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 19,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  segment: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    color: colors.textDim,
    fontSize: 14,
    fontWeight: '600',
  },
  field: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: font.body,
  },
}));

export const uiStyles = styles;
