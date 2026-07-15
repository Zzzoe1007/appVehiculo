import React from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radius, shadow, spacing } from '../theme';

const { width: SCREEN_W } = Dimensions.get('window');
const DRAWER_W = Math.min(SCREEN_W * 0.82, 320);

export function ProfileDrawer({ visible, onClose, userId, vehiculoIds, vehiculosData, selectedId, onSelectVehiculo }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.drawer}>
          {/* ── Cabecera del perfil ── */}
          <View style={styles.profileHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarEmoji}>👤</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>Usuario</Text>
              <Text style={styles.userId}>C.I. {userId ?? '—'}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeTxt}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.divider} />

          {/* ── Lista de vehículos ── */}
          <Text style={styles.sectionLabel}>Mis vehículos</Text>
          <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
            {vehiculoIds.map((id) => {
              const v       = vehiculosData[id];
              const isDemo  = id === 'vehiculo_papa_02';
              const active  = id === selectedId;
              const nombre  = v ? `${v.marca ?? ''} ${v.modelo ?? ''} ${v.año ?? ''}`.trim() : id;
              const placa   = v?.placa ?? '—';
              const km      = v?.kilometraje_total;
              const motor   = isDemo ? false : (v != null); // demo siempre apagado

              return (
                <Pressable
                  key={id}
                  style={({ pressed }) => [
                    styles.vehicleCard,
                    active && styles.vehicleCardActive,
                    pressed && { opacity: 0.75 },
                  ]}
                  onPress={() => { onSelectVehiculo(id); onClose(); }}
                >
                  <Text style={styles.vehicleEmoji}>🚗</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.vehicleName, active && styles.vehicleNameActive]}>
                      {nombre}
                    </Text>
                    <Text style={[styles.vehiclePlaca, active && styles.vehiclePlacaActive]}>
                      🪪 {placa}
                      {km != null ? `  ·  ${km.toLocaleString('es-VE')} km` : ''}
                    </Text>
                    {isDemo && (
                      <Text style={styles.demoTag}>Demo — sin conexión</Text>
                    )}
                  </View>
                  <View style={[styles.motorDot, { backgroundColor: motor ? colors.success : colors.danger }]} />
                </Pressable>
              );
            })}

            {/* ── Info sección ── */}
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                🔒 El cambio de vehículo aplica en tiempo real.{'\n'}
                Los vehículos se gestionan desde el panel de administración.
              </Text>
            </View>
          </ScrollView>

          {/* ── Pie ── */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>VehiControl · URBE · 2026</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  backdrop: { flex: 1 },
  drawer: {
    width: DRAWER_W,
    backgroundColor: colors.card,
    paddingTop: 52,
    paddingBottom: 24,
    ...shadow.lg,
  },

  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: 12,
  },
  avatar: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.primary,
  },
  avatarEmoji: { fontSize: 26 },
  userName:    { fontSize: 17, fontWeight: '700', color: colors.text },
  userId:      { fontSize: 13, color: colors.muted, marginTop: 2 },
  closeBtn:    { padding: 8 },
  closeTxt:    { fontSize: 18, color: colors.muted, fontWeight: '600' },

  divider: { height: 1, backgroundColor: colors.divider, marginHorizontal: spacing.lg, marginBottom: spacing.md },

  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: colors.muted,
    textTransform: 'uppercase', letterSpacing: 0.6,
    paddingHorizontal: spacing.lg, marginBottom: 10,
  },

  vehicleCard: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: spacing.md, marginBottom: 10,
    backgroundColor: colors.bg, borderRadius: radius.lg,
    padding: 14, gap: 12,
    borderWidth: 1.5, borderColor: colors.border,
  },
  vehicleCardActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  vehicleEmoji:      { fontSize: 24 },
  vehicleName:       { fontSize: 14, fontWeight: '700', color: colors.text },
  vehicleNameActive: { color: colors.primary },
  vehiclePlaca:      { fontSize: 12, color: colors.muted, marginTop: 2 },
  vehiclePlacaActive:{ color: colors.primary },
  motorDot:          { width: 10, height: 10, borderRadius: 5 },
  demoTag: {
    fontSize: 10, color: '#D97706', fontWeight: '600',
    marginTop: 3, textTransform: 'uppercase', letterSpacing: 0.4,
  },

  infoBox: {
    margin: spacing.md, backgroundColor: colors.bg,
    borderRadius: radius.md, padding: 12,
    borderLeftWidth: 3, borderLeftColor: colors.primary,
  },
  infoText: { fontSize: 12, color: colors.muted, lineHeight: 18 },

  footer: { alignItems: 'center', paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.divider },
  footerText: { fontSize: 11, color: colors.subtle },
});
