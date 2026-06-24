import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  clearEmergencyContact,
  loadEmergencyContact,
  saveEmergencyContact,
} from '../services/emergencyContact';
import { colors, radius, shadow, spacing, typography } from '../theme';

export function EmergencyContactScreen() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saved, setSaved] = useState(false);
  const [focusName, setFocusName] = useState(false);
  const [focusPhone, setFocusPhone] = useState(false);

  useEffect(() => {
    loadEmergencyContact().then((c) => {
      if (c) {
        setName(c.name ?? '');
        setPhone(c.phone ?? '');
        setSaved(true);
      }
    });
  }, []);

  const handleSave = async () => {
    const trimName = name.trim();
    const trimPhone = phone.trim().replace(/\s/g, '');
    if (!trimName) {
      Alert.alert('Campo requerido', 'Ingresa el nombre del contacto de emergencia.');
      return;
    }
    if (!trimPhone || trimPhone.length < 7) {
      Alert.alert('Número inválido', 'Ingresa un número de teléfono válido.');
      return;
    }
    await saveEmergencyContact({ name: trimName, phone: trimPhone });
    setSaved(true);
    Alert.alert('✅ Guardado', `Contacto "${trimName}" guardado correctamente.\nEn caso de emergencia se marcará a ${trimPhone}.`);
  };

  const handleTestCall = () => {
    const trimPhone = phone.trim().replace(/\s/g, '');
    if (!trimPhone) {
      Alert.alert('Sin número', 'Primero guarda un número de teléfono.');
      return;
    }
    Alert.alert(
      '📞 Probar llamada',
      `¿Llamar ahora a ${name || trimPhone}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Llamar',
          onPress: () => Linking.openURL(`tel:${trimPhone}`),
        },
      ]
    );
  };

  const handleClear = () => {
    Alert.alert(
      'Eliminar contacto',
      '¿Seguro que deseas eliminar el contacto de emergencia?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await clearEmergencyContact();
            setName('');
            setPhone('');
            setSaved(false);
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Banner informativo ── */}
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerIcon}>🚨</Text>
            <View style={styles.infoBannerText}>
              <Text style={styles.infoBannerTitle}>Contacto de emergencia</Text>
              <Text style={styles.infoBannerBody}>
                Al pulsar el botón SOS en el Dashboard, se iniciará una llamada inmediata a este número.
              </Text>
            </View>
          </View>

          {/* ── Formulario ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Datos del contacto</Text>

            <Text style={styles.fieldLabel}>👤  Nombre</Text>
            <TextInput
              style={[styles.input, focusName && styles.inputFocused]}
              value={name}
              onChangeText={(v) => { setName(v); setSaved(false); }}
              placeholder="Ej. Mamá, Papá, Familiar..."
              placeholderTextColor={colors.subtle}
              onFocus={() => setFocusName(true)}
              onBlur={() => setFocusName(false)}
              returnKeyType="next"
              autoCapitalize="words"
            />

            <Text style={styles.fieldLabel}>📞  Número de teléfono</Text>
            <TextInput
              style={[styles.input, focusPhone && styles.inputFocused]}
              value={phone}
              onChangeText={(v) => { setPhone(v); setSaved(false); }}
              placeholder="Ej. +584140001234"
              placeholderTextColor={colors.subtle}
              keyboardType="phone-pad"
              onFocus={() => setFocusPhone(true)}
              onBlur={() => setFocusPhone(false)}
              returnKeyType="done"
            />

            <Text style={styles.hint}>
              Incluye el código de país para llamadas internacionales (Ej. +58 para Venezuela).
            </Text>
          </View>

          {/* ── Vista previa ── */}
          {name || phone ? (
            <View style={styles.previewCard}>
              <Text style={styles.previewLabel}>Vista previa del SOS</Text>
              <View style={styles.previewContent}>
                <View style={styles.sosPreviewDot}>
                  <Text style={styles.sosPreviewDotText}>SOS</Text>
                </View>
                <View style={styles.previewInfo}>
                  <Text style={styles.previewName}>{name || '(sin nombre)'}</Text>
                  <Text style={styles.previewPhone}>{phone || '(sin número)'}</Text>
                </View>
              </View>
            </View>
          ) : null}

          {/* ── Botones de acción ── */}
          <Pressable
            style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.85 }]}
            onPress={handleSave}
          >
            <Text style={styles.saveBtnText}>💾  Guardar contacto</Text>
          </Pressable>

          {saved && phone ? (
            <Pressable
              style={({ pressed }) => [styles.testBtn, pressed && { opacity: 0.85 }]}
              onPress={handleTestCall}
            >
              <Text style={styles.testBtnText}>📞  Probar llamada</Text>
            </Pressable>
          ) : null}

          {saved ? (
            <Pressable
              style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.85 }]}
              onPress={handleClear}
            >
              <Text style={styles.clearBtnText}>🗑️  Eliminar contacto</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scroll: { padding: spacing.lg, paddingBottom: 48 },

  infoBanner: {
    flexDirection: 'row',
    backgroundColor: '#FEF2F2',
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 12,
    ...shadow.sm,
  },
  infoBannerIcon: { fontSize: 28, alignSelf: 'flex-start', marginTop: 2 },
  infoBannerText: { flex: 1 },
  infoBannerTitle: { fontSize: 15, fontWeight: '700', color: colors.danger, marginBottom: 4 },
  infoBannerBody: { fontSize: 13, color: '#7F1D1D', lineHeight: 18 },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow.sm,
  },
  cardTitle: { ...typography.h3, color: colors.text, marginBottom: 16 },
  fieldLabel: { ...typography.label, color: colors.textSecondary, marginBottom: 8 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
    marginBottom: 14,
  },
  inputFocused: {
    borderColor: colors.danger,
    backgroundColor: '#FFF5F5',
  },
  hint: { ...typography.caption, color: colors.subtle, lineHeight: 16 },

  previewCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    ...shadow.sm,
  },
  previewLabel: { ...typography.caption, color: colors.muted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  previewContent: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sosPreviewDot: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.sm,
  },
  sosPreviewDotText: { color: '#fff', fontWeight: '900', fontSize: 13, letterSpacing: 0.5 },
  previewInfo: { flex: 1 },
  previewName: { fontSize: 16, fontWeight: '700', color: colors.text },
  previewPhone: { fontSize: 14, color: colors.muted, marginTop: 2 },

  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 10,
    ...shadow.md,
  },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },

  testBtn: {
    backgroundColor: colors.success,
    borderRadius: radius.lg,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
    ...shadow.sm,
  },
  testBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  clearBtn: {
    borderWidth: 1.5,
    borderColor: colors.danger,
    borderRadius: radius.lg,
    paddingVertical: 13,
    alignItems: 'center',
  },
  clearBtnText: { color: colors.danger, fontWeight: '600', fontSize: 15 },
});
