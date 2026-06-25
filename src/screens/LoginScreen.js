import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { LoadingSpinner } from '../components/LoadingSpinner';
import { findUsuarioByCedulaPassword } from '../services/firestore';
import { colors, radius, shadow, spacing, typography } from '../theme';

export function LoginScreen({ navigation }) {
  const [cedula, setCedula] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusCedula, setFocusCedula] = useState(false);
  const [focusPass, setFocusPass] = useState(false);

  const handleLogin = async () => {
    if (!cedula || !password) {
      Alert.alert('Campos requeridos', 'Ingresa tu cédula y contraseña.');
      return;
    }
    try {
      setLoading(true);
      const user = await findUsuarioByCedulaPassword({ cedula, password });
      if (!user) {
        Alert.alert('Acceso denegado', 'Cédula o contraseña incorrectos.');
        return;
      }
      // Soporta campo nuevo `vehiculos` (array) y legado `vehiculo_id` (string)
      const vehiculoIds = Array.isArray(user.vehiculos) && user.vehiculos.length > 0
        ? user.vehiculos
        : user.vehiculo_id
          ? [user.vehiculo_id]
          : [];
      if (vehiculoIds.length === 0) {
        Alert.alert('Sin vehículo', 'El usuario no tiene vehículos asignados.');
        return;
      }
      navigation.replace('Dashboard', { vehiculoIds, userId: user.id });
    } catch (e) {
      console.error(e);
      Alert.alert('Error de conexión', 'Verifica tu conexión a internet.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingSpinner message="Verificando credenciales…" />;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* ── Hero superior ── */}
        <View style={styles.hero}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoEmoji}>🚗</Text>
          </View>
          <Text style={styles.appName}>VehiControl</Text>
          <Text style={styles.tagline}>Monitoreo inteligente de tu vehículo</Text>
        </View>

        {/* ── Tarjeta de login ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Iniciar sesión</Text>
          <Text style={styles.cardSubtitle}>Ingresa tus credenciales para continuar</Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>👤  Cédula de identidad</Text>
            <TextInput
              style={[styles.input, focusCedula && styles.inputFocused]}
              value={cedula}
              onChangeText={setCedula}
              placeholder="Ej. 30390785"
              placeholderTextColor={colors.subtle}
              keyboardType="numeric"
              onFocus={() => setFocusCedula(true)}
              onBlur={() => setFocusCedula(false)}
              returnKeyType="next"
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>🔑  Contraseña</Text>
            <TextInput
              style={[styles.input, focusPass && styles.inputFocused]}
              value={password}
              onChangeText={setPassword}
              placeholder="Contraseña"
              placeholderTextColor={colors.subtle}
              secureTextEntry
              onFocus={() => setFocusPass(true)}
              onBlur={() => setFocusPass(false)}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />
          </View>

          <Pressable
            style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
            onPress={handleLogin}
          >
            <Text style={styles.btnText}>Ingresar al sistema</Text>
            <Text style={styles.btnArrow}>→</Text>
          </Pressable>

          <View style={styles.divider} />
          <Text style={styles.hint}>
            Sistema de asistencia vehicular · Trabajo de Grado
          </Text>
        </View>

        {/* ── Pie ── */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>Universidad Rafael Belloso Chacín · 2026</Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primary },
  flex: { flex: 1 },

  hero: {
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: 32,
    paddingHorizontal: spacing.xl,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.20)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  logoEmoji: { fontSize: 38 },
  appName: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 6,
    textAlign: 'center',
  },

  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: spacing.xl,
    paddingTop: 28,
    ...shadow.lg,
  },
  cardTitle: {
    ...typography.h2,
    color: colors.text,
    marginBottom: 4,
  },
  cardSubtitle: {
    ...typography.body,
    color: colors.muted,
    marginBottom: 24,
  },

  fieldGroup: { marginBottom: 16 },
  fieldLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  inputFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },

  btn: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 16,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    ...shadow.md,
  },
  btnPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '700', marginRight: 8 },
  btnArrow: { color: '#fff', fontSize: 18, fontWeight: '700' },

  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: 20,
  },
  hint: {
    ...typography.caption,
    color: colors.subtle,
    textAlign: 'center',
  },

  footer: {
    backgroundColor: colors.card,
    paddingBottom: 16,
    alignItems: 'center',
  },
  footerText: {
    ...typography.small,
    color: colors.subtle,
  },
});
