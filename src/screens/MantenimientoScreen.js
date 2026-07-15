import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  ITEMS_MANTENIMIENTO,
  calcularEstadoItem,
  getKilometrajeTotal,
  listenVehiculoConfig,
  registrarServicioMantenimiento,
} from '../services/vehiculo';
import { colors, radius, shadow, spacing, typography } from '../theme';

// ── helpers de formato ────────────────────────────────────────────────────────
function fmtFecha(ts) {
  if (!ts) return null;
  const d = ts?.toDate?.() ?? new Date(ts);
  return d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtKm(n) {
  if (n == null) return null;
  return Number(n).toLocaleString('es-VE') + ' km';
}

const ESTADO_CFG = {
  ok:        { color: '#059669', bg: '#ECFDF5', label: '✅ Al día',   borde: '#6EE7B7' },
  proximo:   { color: '#D97706', bg: '#FFFBEB', label: '⚠️ Próximo',  borde: '#FDE68A' },
  vencido:   { color: '#DC2626', bg: '#FEF2F2', label: '🚨 Vencido',  borde: '#FECACA' },
  sin_datos: { color: '#6B7280', bg: '#F9FAFB', label: '❔ Sin datos', borde: '#E5E7EB' },
};

// ── Barra de progreso ─────────────────────────────────────────────────────────
function BarraProgreso({ porcentaje, color }) {
  const ancho = Math.min(porcentaje, 100);
  return (
    <View style={bar.track}>
      <View style={[bar.fill, { width: `${ancho}%`, backgroundColor: color }]} />
    </View>
  );
}
const bar = StyleSheet.create({
  track: { height: 6, backgroundColor: '#E5E7EB', borderRadius: 3, overflow: 'hidden', marginTop: 8 },
  fill:  { height: '100%', borderRadius: 3 },
});

// ── Tarjeta de ítem ───────────────────────────────────────────────────────────
function ItemCard({ item, registro, kmActual, onRegistrar, saving }) {
  const calc = useMemo(
    () => calcularEstadoItem(item, registro, kmActual),
    [item, registro, kmActual]
  );
  const cfg = ESTADO_CFG[calc.estado];

  const descripcionFaltan = () => {
    if (calc.estado === 'sin_datos') return 'Sin registro previo — toca "Registrar" para comenzar';
    if (calc.estado === 'vencido') {
      const partes = [];
      if (calc.faltan_km  != null && calc.faltan_km  < 0) partes.push(`${Math.abs(Math.round(calc.faltan_km)).toLocaleString('es-VE')} km`);
      if (calc.faltan_dias != null && calc.faltan_dias < 0) partes.push(`${Math.abs(Math.round(calc.faltan_dias))} días`);
      return `Vencido hace ${partes.join(' / ')}`;
    }
    const partes = [];
    if (calc.faltan_km  != null && calc.faltan_km  > 0) partes.push(`${Math.round(calc.faltan_km).toLocaleString('es-VE')} km`);
    if (calc.faltan_dias != null && calc.faltan_dias > 0) partes.push(`${Math.round(calc.faltan_dias)} días`);
    return partes.length > 0 ? `Próximo en ${partes.join(' / ')}` : 'Revisa pronto';
  };

  return (
    <View style={[card.wrap, { borderColor: cfg.borde, backgroundColor: cfg.bg }]}>
      {/* Encabezado */}
      <View style={card.header}>
        <Text style={card.emoji}>{item.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={card.label}>{item.label}</Text>
          <Text style={[card.estado, { color: cfg.color }]}>{cfg.label}</Text>
        </View>
      </View>

      {/* Barra de progreso */}
      {calc.estado !== 'sin_datos' && (
        <BarraProgreso porcentaje={calc.porcentaje} color={cfg.color} />
      )}

      {/* Info del último servicio */}
      <View style={card.infoRow}>
        <View style={{ flex: 1 }}>
          {registro?.ultima_fecha ? (
            <Text style={card.infoTxt}>Último: {fmtFecha(registro.ultima_fecha)}{registro?.ultimo_km ? ` · ${fmtKm(registro.ultimo_km)}` : ''}</Text>
          ) : (
            <Text style={[card.infoTxt, { color: colors.muted }]}>Sin registro previo</Text>
          )}
          <Text style={[card.faltanTxt, { color: cfg.color }]}>{descripcionFaltan()}</Text>
        </View>
      </View>

      {/* Intervalo referencial */}
      <Text style={card.intervaloTxt}>
        Intervalo: {[
          item.intervalo_km  ? `c/${item.intervalo_km.toLocaleString('es-VE')} km` : null,
          item.intervalo_dias ? `c/${item.intervalo_dias} días` : null,
        ].filter(Boolean).join(' · ')}
      </Text>

      {/* Botón registrar */}
      <Pressable
        style={({ pressed }) => [card.btn, { backgroundColor: cfg.color }, (saving || pressed) && { opacity: 0.75 }]}
        onPress={onRegistrar}
        disabled={saving}
      >
        <Text style={card.btnTxt}>{saving ? 'Guardando…' : '✓ Registrar servicio hoy'}</Text>
      </Pressable>
    </View>
  );
}

const card = StyleSheet.create({
  wrap:      { borderRadius: radius.xl, borderWidth: 1.5, padding: 16, marginBottom: 12, ...shadow.sm },
  header:    { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  emoji:     { fontSize: 28 },
  label:     { fontSize: 15, fontWeight: '700', color: colors.text },
  estado:    { fontSize: 12, fontWeight: '700', marginTop: 2 },
  infoRow:   { flexDirection: 'row', alignItems: 'flex-start', marginTop: 10, gap: 8 },
  infoTxt:   { fontSize: 12, color: colors.text, marginBottom: 3 },
  faltanTxt: { fontSize: 13, fontWeight: '700' },
  intervaloTxt: { fontSize: 11, color: colors.muted, marginTop: 8, marginBottom: 12 },
  btn:       { borderRadius: radius.lg, paddingVertical: 11, alignItems: 'center' },
  btnTxt:    { color: '#fff', fontWeight: '800', fontSize: 14 },
});

// ── Resumen superior ──────────────────────────────────────────────────────────
function ResumenBadge({ label, count, color, bg }) {
  if (count === 0) return null;
  return (
    <View style={[rsm.pill, { backgroundColor: bg, borderColor: color }]}>
      <Text style={[rsm.count, { color }]}>{count}</Text>
      <Text style={[rsm.label, { color }]}>{label}</Text>
    </View>
  );
}
const rsm = StyleSheet.create({
  pill:  { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8 },
  count: { fontSize: 20, fontWeight: '900' },
  label: { fontSize: 12, fontWeight: '600' },
});

// ─────────────────────────────────────────────────────────────────────────────
export function MantenimientoScreen({ route }) {
  const vehiculoId = route?.params?.vehiculoId ?? 'vehiculo_yalal_01';

  const [vehiculo, setVehiculo] = useState(null);
  const [saving,   setSaving]   = useState(null); // key del ítem que se está guardando

  useEffect(() => {
    const unsub = listenVehiculoConfig(vehiculoId, setVehiculo, console.error);
    return () => unsub?.();
  }, [vehiculoId]);

  const kmActual = useMemo(() => getKilometrajeTotal(vehiculo), [vehiculo]);
  const registros = vehiculo?.mantenimientos ?? {};

  // Calcular resumen global
  const resumen = useMemo(() => {
    let ok = 0, proximo = 0, vencido = 0, sinDatos = 0;
    ITEMS_MANTENIMIENTO.forEach(item => {
      const calc = calcularEstadoItem(item, registros[item.key], kmActual);
      if (calc.estado === 'ok')        ok++;
      else if (calc.estado === 'proximo')  proximo++;
      else if (calc.estado === 'vencido')  vencido++;
      else                                 sinDatos++;
    });
    return { ok, proximo, vencido, sinDatos };
  }, [registros, kmActual]);

  const handleRegistrar = (item) => {
    Alert.alert(
      `Registrar: ${item.label}`,
      `¿Confirmas que realizaste este servicio hoy?\n\nSe guardará:\n• Fecha: ${new Date().toLocaleDateString('es-VE')}\n• Kilometraje actual: ${kmActual != null ? fmtKm(kmActual) : 'no disponible'}`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            setSaving(item.key);
            try {
              await registrarServicioMantenimiento(vehiculoId, item.key, kmActual);
            } catch (e) {
              console.error(e);
              Alert.alert('Error', 'No se pudo guardar el registro. Intenta de nuevo.');
            } finally {
              setSaving(null);
            }
          },
        },
      ]
    );
  };

  // Ordenar: vencidos primero, luego próximos, luego ok, luego sin datos
  const orden = { vencido: 0, proximo: 1, ok: 2, sin_datos: 3 };
  const itemsOrdenados = useMemo(() => [...ITEMS_MANTENIMIENTO].sort((a, b) => {
    const ca = calcularEstadoItem(a, registros[a.key], kmActual).estado;
    const cb = calcularEstadoItem(b, registros[b.key], kmActual).estado;
    return (orden[ca] ?? 3) - (orden[cb] ?? 3);
  }), [registros, kmActual]);

  const nombre = vehiculo
    ? `${vehiculo.marca ?? ''} ${vehiculo.modelo ?? ''} ${vehiculo.año ?? ''}`.trim()
    : '—';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>🔧 Mantenimiento preventivo</Text>
          <Text style={styles.headerSub}>{nombre}{kmActual ? ` · ${fmtKm(kmActual)}` : ''}</Text>
        </View>

        {/* Resumen global */}
        <View style={styles.resumenRow}>
          <ResumenBadge label="Vencidos"  count={resumen.vencido}  color="#DC2626" bg="#FEF2F2" />
          <ResumenBadge label="Próximos"  count={resumen.proximo}  color="#D97706" bg="#FFFBEB" />
          <ResumenBadge label="Al día"    count={resumen.ok}       color="#059669" bg="#ECFDF5" />
          <ResumenBadge label="Sin datos" count={resumen.sinDatos} color="#6B7280" bg="#F9FAFB" />
        </View>

        {/* Nota si no hay km */}
        {kmActual == null && (
          <View style={styles.notaBanner}>
            <Text style={styles.notaBannerTxt}>
              ℹ️ El kilometraje del vehículo no está disponible. Conecta el dispositivo para calcular el estado por km.
            </Text>
          </View>
        )}

        {/* Ítems */}
        {itemsOrdenados.map(item => (
          <ItemCard
            key={item.key}
            item={item}
            registro={registros[item.key]}
            kmActual={kmActual}
            onRegistrar={() => handleRegistrar(item)}
            saving={saving === item.key}
          />
        ))}

        {/* Nota al pie */}
        <View style={styles.notaPie}>
          <Text style={styles.notaPieTxt}>
            Los intervalos mostrados son referenciales según estándares de mantenimiento vehicular.
            Consulta el manual de tu vehículo para valores exactos.
            Al registrar un servicio, el sistema guarda la fecha y el kilometraje actuales en tiempo real.
          </Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg },

  header:      { marginBottom: spacing.md },
  headerTitle: { ...typography.h2, color: colors.text },
  headerSub:   { ...typography.body, color: colors.muted, marginTop: 2 },

  resumenRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md },

  notaBanner: {
    backgroundColor: colors.primaryLight, borderRadius: radius.lg,
    padding: 12, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.primary + '30',
  },
  notaBannerTxt: { fontSize: 12, color: colors.primary, lineHeight: 18 },

  notaPie: {
    backgroundColor: colors.card, borderRadius: radius.lg,
    padding: 14, marginTop: 4,
    borderWidth: 1, borderColor: colors.border,
  },
  notaPieTxt: { fontSize: 11, color: colors.muted, lineHeight: 17, textAlign: 'center' },
});
