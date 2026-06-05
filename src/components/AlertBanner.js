import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export function AlertBanner({ title, message, variant = 'warn' }) {
  const bg = variant === 'danger' ? '#ffebee' : '#fff8e1';
  const border = variant === 'danger' ? colors.danger : colors.warn;
  return (
    <View style={[styles.box, { backgroundColor: bg, borderLeftColor: border }]}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderLeftWidth: 4,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  title: { fontWeight: '700', fontSize: 14, marginBottom: 4, color: colors.text },
  message: { fontSize: 13, color: colors.text },
});
