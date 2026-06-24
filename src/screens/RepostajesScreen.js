import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import {
  addRepostaje,
  consumoKmPorLitroFromLastTwo,
  fetchRepostajesByVehiculo,
  fetchRepostajesLastTwo,
  sumRepostajesCostoMesActual,
} from '../services/repostajes';
import {
  getKilometrajeTotal,
  getMantenimientoAviso,
  listenVehiculoConfig,
  saveMantenimientoConfig,
} from '../services/vehiculo';
import { colors, radius, shadow, spacing, typography } from '../theme';

function fechaStr(doc) {
  const f = doc.fecha;
  if (f?.toDate) return f.toDate().toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
  if (f?.seconds) return new Date(f.seconds * 1000).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
  return '—';
}

function SectionHeader({ icon, title }) {
  return (
    <View style={sH.row}>
      <Text style={sH.icon}>{icon}</Text>
      <Text style={sH.title}>{title}</Text>
    </View>
  );
}
const sH = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  icon: { fontSize: 20 },
  title: { ...typography.h3, color: colors.text },
});

function InputField({ label, value, onChangeText, placeholder, keyboardType = 'numeric' }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={inp.group}>
      <Text style={inp.label}>{label}</Text>
      <TextInput
        style={[inp.input, focused && inp.inputFocused]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.subtle}
        keyboardType={keyboardType}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
}
const inp = StyleSheet.create({
  group: { marginBottom: 12 },
  label: { ...typography.label, color: colors.muted, marginBottom: 6 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
});

export function RepostajesScreen({ route }) {
  const { vehiculoId } = route.params ?? {};
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [km, setKm] = useState('');
  const [litros, setLitros] = useState('');
  const [costo, setCosto] = useState('');
  const [gasolinera, setGasolinera] = useState('');

  const [historial, setHistorial] = useState([]);
  const [lastTwo, setLastTwo] = useState([]);
  const [mesStats, setMesStats] = useState({ total: 0, count: 0 });
  const [vehiculoCfg, setVehiculoCfg] = useState(null);
  const [ultAceiteKm, setUltAceiteKm] = useState('');
  const [intervaloKm, setIntervaloKm] = useState('5000');
  const [formOpen, setFormOpen] = useState(false);
  const [mantOpen, setMantOpen] = useState(false);

  const consumoDetalle = useMemo(() => consumoKmPorLitroFromLastTwo(lastTwo), [lastTwo]);
  const avisoAceite = useMemo(() => getMantenimientoAviso(vehiculoCfg), [vehiculoCfg]);
  const kmTotal = useMemo(() => getKilometrajeTotal(vehiculoCfg), [vehiculoCfg]);

  const reloadStats = async () => {
    const [two, mes, hist] = await Promise.all([
      fetchRepostajesLastTwo(vehiculoId),
      sumRepostajesCostoMesActual(vehiculoId),
      fetchRepostajesByVehiculo(vehiculoId),
    ]);
    setLastTwo(two);
    setMesStats(mes);
    setHistorial(hist.slice(0, 6)); // Mostrar últimos 6
  };

  useEffect(() => {
    if (!vehiculoId) return;
    const unsub = listenVehiculoConfig(
      vehiculoId,
      (cfg) => {
        setVehiculoCfg(cfg);
        if (cfg?.ultimo_cambio_aceite_km != null) setUltAceiteKm(String(cfg.ultimo_cambio_aceite_km));
        if (cfg?.intervalo_mantenimiento != null) setIntervaloKm(String(cfg.intervalo_mantenimiento));
      },
      console.error
    );
    (async () => {
      try {
        await reloadStats();
      } catch (e) {
        console.error(e);
        Alert.alert('Error', 'No se pudieron cargar los datos de combustible.');
      } finally {
        setLoading(false);
      }
    })();
    return unsub;
  }, [vehiculoId]);

  const handleGuardarRepostaje = async () => {
    const kmN = Number(km);
    const litrosN = Number(litros);
    const costoN = Number(costo);
    if (![kmN, litrosN, costoN].every(Number.isFinite) || litrosN <= 0) {
      Alert.alert('Datos inválidos', 'Kilometraje, litros y costo son obligatorios y deben ser números válidos.');
      return;
    }
    try {
      setSaving(true);
      await addRepostaje({
        vehiculoId,
        fecha: new Date(),
        kilometraje_actual: kmN,
        litros_introducidos: litrosN,
        costo_total: costoN,
        gasolinera,
      });
      await reloadStats();
      const updatedTwo = await fetchRepostajesLastTwo(vehiculoId);
      const det = consumoKmPorLitroFromLastTwo(updatedTwo);
      setKm('');
      setLitros('');
      setCosto('');
      setGasolinera('');
      setFormOpen(false);
      if (det) {
        Alert.alert(
          '✅ Repostaje registrado',
          `Rendimiento calculado: ${det.resultado.toFixed(2)} km/L\n(${det.deltaKm} km ÷ ${det.litros} L)`
        );
      } else {
        Alert.alert('✅ Guardado', 'Repostaje registrado correctamente.');
      }
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo guardar en repostajes.');
    } finally {
      setSaving(false);
    }
  };

  const handleGuardarMantenimiento = async () => {
    const u = Number(ultAceiteKm);
    const i = Number(intervaloKm);
    if (!Number.isFinite(u) || !Number.isFinite(i) || i <= 0) {
      Alert.alert('Datos inválidos', 'Revisa el último cambio y el intervalo de mantenimiento.');
      return;
    }
    try {
      await saveMantenimientoConfig(vehiculoId, {
        ultimo_cambio_aceite_km: u,
        intervalo_mantenimiento: i,
      });
      Alert.alert('✅ Guardado', 'Configuración de mantenimiento actualizada.');
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo guardar la configuración.');
    }
  };

  if (loading) return <LoadingSpinner message="Cargando datos de combustible…" />;

  const proximo = vehiculoCfg
    ? Number(vehiculoCfg.ultimo_cambio_aceite_km) + Number(vehiculoCfg.intervalo_mantenimiento)
    : null;
  const faltan = proximo !== null && kmTotal !== null ? proximo - kmTotal : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Alertas ── */}
        {avisoAceite ? (
          <AlertBanner title="Mantenimiento preventivo" message={avisoAceite} variant="warn" />
        ) : null}

        {/* ── Resumen financiero del mes ── */}
        <View style={styles.heroCard}>
          <Text style={styles.heroCardLabel}>💰 Gasto en combustible — mes actual</Text>
          <Text style={styles.heroCardValue}>
            ${mesStats.total.toFixed(2)}
          </Text>
          <Text style={styles.heroCardSub}>
            {mesStats.count} {mesStats.count === 1 ? 'repostaje' : 'repostajes'} este mes
          </Text>
          {mesStats.count > 1 && (
            <Text style={styles.heroCardSub}>
              Promedio: ${(mesStats.total / mesStats.count).toFixed(2)} por repostaje
            </Text>
          )}
        </View>

        {/* ── Tarjetas de stats ── */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statIcon}>⚡</Text>
            <Text style={styles.statLabel}>Consumo real</Text>
            <Text style={styles.statValue}>
              {consumoDetalle ? `${consumoDetalle.resultado.toFixed(2)} km/L` : '—'}
            </Text>
            <Text style={styles.statHint}>Δkm ÷ litros</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statIcon}>🛣️</Text>
            <Text style={styles.statLabel}>Odómetro</Text>
            <Text style={styles.statValue}>
              {kmTotal !== null ? `${kmTotal.toLocaleString()} km` : '—'}
            </Text>
            <Text style={styles.statHint}>km acumulados</Text>
          </View>
          {faltan !== null && (
            <View style={[styles.statCard, faltan <= 500 && { borderColor: colors.warn, borderWidth: 1.5 }]}>
              <Text style={styles.statIcon}>🔧</Text>
              <Text style={styles.statLabel}>Próx. aceite</Text>
              <Text style={[styles.statValue, { color: faltan <= 500 ? colors.warn : colors.success }]}>
                {faltan > 0 ? `${faltan} km` : 'Vencido'}
              </Text>
              <Text style={styles.statHint}>
                {proximo?.toLocaleString()} km total
              </Text>
            </View>
          )}
        </View>

        {/* ── Desglose matemático del consumo ── */}
        {consumoDetalle && (
          <View style={styles.mathCard}>
            <Text style={styles.mathTitle}>🧮 Cálculo del rendimiento</Text>

            <View style={styles.mathRow}>
              <View style={[styles.mathBlock, { backgroundColor: '#EFF6FF' }]}>
                <Text style={styles.mathBlockLabel}>Repostaje anterior</Text>
                <Text style={styles.mathBlockKm}>{consumoDetalle.km1.toLocaleString()} km</Text>
                {consumoDetalle.gasolineraAnterior ? (
                  <Text style={styles.mathBlockStation}>{consumoDetalle.gasolineraAnterior}</Text>
                ) : null}
              </View>
              <Text style={styles.mathArrow}>→</Text>
              <View style={[styles.mathBlock, { backgroundColor: '#F0FDF4' }]}>
                <Text style={styles.mathBlockLabel}>Repostaje actual</Text>
                <Text style={styles.mathBlockKm}>{consumoDetalle.km2.toLocaleString()} km</Text>
                {consumoDetalle.gasolineraActual ? (
                  <Text style={styles.mathBlockStation}>{consumoDetalle.gasolineraActual}</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.mathFormula}>
              <View style={styles.mathStep}>
                <Text style={styles.mathStepLabel}>Δ km (diferencia recorrida)</Text>
                <Text style={styles.mathStepCalc}>
                  {consumoDetalle.km2.toLocaleString()} − {consumoDetalle.km1.toLocaleString()} = {' '}
                  <Text style={styles.mathStepResult}>{consumoDetalle.deltaKm} km</Text>
                </Text>
              </View>
              <View style={styles.mathDivider} />
              <View style={styles.mathStep}>
                <Text style={styles.mathStepLabel}>Rendimiento = Δkm ÷ litros cargados</Text>
                <Text style={styles.mathStepCalc}>
                  {consumoDetalle.deltaKm} ÷ {consumoDetalle.litros} L = {' '}
                  <Text style={styles.mathStepResult}>{consumoDetalle.resultado.toFixed(2)} km/L</Text>
                </Text>
              </View>
            </View>

            <View style={styles.mathFinalBox}>
              <Text style={styles.mathFinalLabel}>Rendimiento real del vehículo</Text>
              <Text style={styles.mathFinalValue}>{consumoDetalle.resultado.toFixed(2)} km/L</Text>
            </View>
          </View>
        )}

        {/* ── Historial de repostajes ── */}
        {historial.length > 0 && (
          <View style={styles.section}>
            <SectionHeader icon="📋" title="Historial de repostajes" />
            {historial.map((r, i) => (
              <View key={r.id ?? i} style={styles.histItem}>
                <View style={styles.histLeft}>
                  <Text style={styles.histDate}>{fechaStr(r)}</Text>
                  {r.gasolinera ? (
                    <Text style={styles.histStation}>⛽ {r.gasolinera}</Text>
                  ) : null}
                </View>
                <View style={styles.histRight}>
                  <Text style={styles.histKm}>{Number(r.kilometraje_actual).toLocaleString()} km</Text>
                  <Text style={styles.histLitros}>{r.litros_introducidos} L</Text>
                  <Text style={styles.histCosto}>${Number(r.costo_total).toFixed(2)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* ── Formulario nuevo repostaje (colapsable) ── */}
        <Pressable
          style={styles.collapseHead}
          onPress={() => setFormOpen((v) => !v)}
        >
          <View style={styles.collapseHeadLeft}>
            <Text style={styles.collapseIcon}>⛽</Text>
            <Text style={styles.collapseTitle}>Registrar nuevo repostaje</Text>
          </View>
          <Text style={styles.collapseToggle}>{formOpen ? '▲' : '▼'}</Text>
        </Pressable>

        {formOpen && (
          <View style={styles.formCard}>
            <InputField
              label="Kilometraje del tablero"
              value={km}
              onChangeText={setKm}
              placeholder="Ej. 48750"
            />
            <InputField
              label="Litros cargados"
              value={litros}
              onChangeText={setLitros}
              placeholder="Ej. 40"
            />
            <InputField
              label="Costo total ($)"
              value={costo}
              onChangeText={setCosto}
              placeholder="Ej. 4.00"
            />
            <InputField
              label="Gasolinera (opcional)"
              value={gasolinera}
              onChangeText={setGasolinera}
              placeholder="Nombre de la estación"
              keyboardType="default"
            />

            <Pressable
              style={({ pressed }) => [styles.primaryBtn, (saving || pressed) && { opacity: 0.8 }]}
              onPress={handleGuardarRepostaje}
              disabled={saving}
            >
              <Text style={styles.primaryBtnText}>
                {saving ? '⏳ Guardando…' : '💾 Guardar repostaje'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* ── Mantenimiento preventivo (colapsable) ── */}
        <Pressable
          style={styles.collapseHead}
          onPress={() => setMantOpen((v) => !v)}
        >
          <View style={styles.collapseHeadLeft}>
            <Text style={styles.collapseIcon}>🔧</Text>
            <Text style={styles.collapseTitle}>Mantenimiento preventivo</Text>
          </View>
          <Text style={styles.collapseToggle}>{mantOpen ? '▲' : '▼'}</Text>
        </Pressable>

        {mantOpen && (
          <View style={styles.formCard}>
            {faltan !== null && (
              <View style={[styles.maintStatus, { backgroundColor: faltan <= 0 ? colors.dangerLight : faltan <= 500 ? colors.warnLight : colors.successLight }]}>
                <Text style={styles.maintStatusText}>
                  {faltan <= 0
                    ? `⚠️ Mantenimiento vencido hace ${Math.abs(faltan)} km`
                    : faltan <= 500
                    ? `⚠️ Próximo cambio en ${faltan} km`
                    : `✅ Próximo cambio en ${faltan} km`}
                </Text>
                <Text style={styles.maintStatusSub}>Próximo a los {proximo?.toLocaleString()} km del odómetro</Text>
              </View>
            )}
            <InputField
              label="Último cambio de aceite (km)"
              value={ultAceiteKm}
              onChangeText={setUltAceiteKm}
              placeholder="Ej. 45000"
            />
            <InputField
              label="Intervalo de mantenimiento (km)"
              value={intervaloKm}
              onChangeText={setIntervaloKm}
              placeholder="Ej. 5000"
            />
            <Pressable
              style={({ pressed }) => [styles.outlineBtn, pressed && { opacity: 0.8 }]}
              onPress={handleGuardarMantenimiento}
            >
              <Text style={styles.outlineBtnText}>💾 Guardar configuración</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 48 },

  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.md,
    ...shadow.md,
  },
  heroCardLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '500', marginBottom: 6 },
  heroCardValue: { color: '#fff', fontSize: 44, fontWeight: '800', letterSpacing: -1 },
  heroCardSub: { color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 4 },

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 12,
    alignItems: 'center',
    ...shadow.sm,
  },
  statIcon: { fontSize: 22, marginBottom: 4 },
  statLabel: { fontSize: 10, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4, textAlign: 'center' },
  statValue: { fontSize: 15, fontWeight: '700', color: colors.primary, marginTop: 4, textAlign: 'center' },
  statHint: { fontSize: 10, color: colors.subtle, marginTop: 2, textAlign: 'center' },

  mathCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    ...shadow.sm,
  },
  mathTitle: { ...typography.h3, color: colors.primaryDark, marginBottom: 14 },
  mathRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 14 },
  mathBlock: { flex: 1, borderRadius: radius.md, padding: 12, alignItems: 'center' },
  mathBlockLabel: { fontSize: 10, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
  mathBlockKm: { fontSize: 16, fontWeight: '700', color: colors.text },
  mathBlockStation: { fontSize: 10, color: colors.muted, marginTop: 2, textAlign: 'center' },
  mathArrow: { fontSize: 20, color: colors.muted },
  mathFormula: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 12,
    gap: 10,
  },
  mathStep: { gap: 4 },
  mathStepLabel: { fontSize: 11, color: colors.muted, fontWeight: '500' },
  mathStepCalc: { fontSize: 15, color: colors.text, fontWeight: '400' },
  mathStepResult: { fontWeight: '800', color: colors.primary },
  mathDivider: { height: 1, backgroundColor: colors.border },
  mathFinalBox: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mathFinalLabel: { color: 'rgba(255,255,255,0.80)', fontSize: 13 },
  mathFinalValue: { color: '#fff', fontSize: 24, fontWeight: '800' },

  section: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow.sm,
  },
  histItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  histLeft: { flex: 1 },
  histDate: { ...typography.label, color: colors.text },
  histStation: { ...typography.caption, color: colors.muted, marginTop: 2 },
  histRight: { alignItems: 'flex-end' },
  histKm: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  histLitros: { fontSize: 12, color: colors.muted },
  histCosto: { fontSize: 14, fontWeight: '700', color: colors.primary },

  collapseHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.card,
    padding: spacing.md,
    borderRadius: radius.lg,
    marginBottom: spacing.sm,
    ...shadow.sm,
  },
  collapseHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  collapseIcon: { fontSize: 18 },
  collapseTitle: { ...typography.h3, color: colors.text },
  collapseToggle: { color: colors.muted, fontSize: 12 },

  formCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow.sm,
  },

  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
    ...shadow.md,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  outlineBtn: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  outlineBtnText: { color: colors.primary, fontWeight: '700', fontSize: 15 },

  maintStatus: {
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 14,
  },
  maintStatusText: { fontSize: 14, fontWeight: '600', color: colors.text },
  maintStatusSub: { fontSize: 12, color: colors.muted, marginTop: 3 },
});
