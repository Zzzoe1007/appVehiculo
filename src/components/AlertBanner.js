import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow } from '../theme';

const VARIANTS = {
  warn: {
    bg: colors.warnLight,
    border: colors.warn,
    icon: '⚠️',
    titleColor: '#92400E',
    textColor: '#78350F',
  },
  danger: {
    bg: colors.dangerLight,
    border: colors.danger,
    icon: '🚨',
    titleColor: '#991B1B',
    textColor: '#7F1D1D',
  },
  success: {
    bg: colors.successLight,
    border: colors.success,
    icon: '✅',
    titleColor: '#065F46',
    textColor: '#064E3B',
  },
  info: {
    bg: colors.primaryLight,
    border: colors.primary,
    icon: 'ℹ️',
    titleColor: '#1E3A8A',
    textColor: '#1E40AF',
  },
};

export function AlertBanner({ title, message, variant = 'warn' }) {
  const v = VARIANTS[variant] ?? VARIANTS.warn;
  return (
    <View style={[styles.box, { backgroundColor: v.bg, borderLeftColor: v.border }, shadow.sm]}>
      <View style={styles.row}>
        <Text style={styles.icon}>{v.icon}</Text>
        <View style={styles.content}>
          {title ? (
            <Text style={[styles.title, { color: v.titleColor }]}>{title}</Text>
          ) : null}
          <Text style={[styles.message, { color: v.textColor }]}>{message}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderLeftWidth: 4,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  icon: { fontSize: 18, marginTop: 1 },
  content: { flex: 1 },
  title: { fontWeight: '700', fontSize: 14, marginBottom: 3 },
  message: { fontSize: 13, lineHeight: 18 },
});
