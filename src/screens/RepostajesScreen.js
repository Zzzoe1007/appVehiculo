import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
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
  fetchRepostajesLastTwo,
  sumRepostajesCostoMesActual,
} from '../services/repostajes';
import {
  getMantenimientoAviso,
  listenVehiculoConfig,
  saveMantenimientoConfig,
} from '../services/vehiculo';
import { colors, spacing } from '../theme';

export function RepostajesScreen({ route }) {
  const { vehiculoId } = route.params ?? {};
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [km, setKm] = useState('');
  const [litros, setLitros] = useState('');
  const [costo, setCosto] = useState('');
  const [gasolinera, setGasolinera] = useState('');

  const [lastTwo, setLastTwo] = useState([]);
  const [gastoMes, setGastoMes] = useState(null);
  const [vehiculoCfg, setVehiculoCfg] = useState(null);
  const [ultAceiteKm, setUltAceiteKm] = useState('');
  const [intervaloKm, setIntervaloKm] = useState('5000');

  const kmPorLitro = useMemo(() => consumoKmPorLitroFromLastTwo(lastTwo), [lastTwo]);
  const avisoAceite = useMemo(() => getMantenimientoAviso(vehiculoCfg), [vehiculoCfg]);

  const reloadStats = async () => {
    const [two, total] = await Promise.all([
      fetchRepostajesLastTwo(vehiculoId),
      sumRepostajesCostoMesActual(vehiculoId),
    ]);
    setLastTwo(two);
    setGastoMes(total);
  };

  useEffect(() => {
    if (!vehiculoId) return;
    const unsub = listenVehiculoConfig(
      vehiculoId,
      (cfg) => {
        setVehiculoCfg(cfg);
        if (cfg?.ultimo_cambio_aceite_km != null) {
          setUltAceiteKm(String(cfg.ultimo_cambio_aceite_km));
        }
        if (cfg?.intervalo_mantenimiento != null) {
          setIntervaloKm(String(cfg.intervalo_mantenimiento));
        }
      },
      console.error
    );
    (async () => {
      try {
        await reloadStats();
      } catch (e) {
        console.error(e);
        Alert.alert('Error', 'No se pudieron cargar repostajes.');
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
      Alert.alert('Datos inválidos', 'Kilometraje, litros y costo son obligatorios.');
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
      const nuevoKmL = consumoKmPorLitroFromLastTwo(
        await fetchRepostajesLastTwo(vehiculoId)
      );
      setLitros('');
      setCosto('');
      setGasolinera('');
      Alert.alert(
        'Guardado',
        nuevoKmL != null
          ? `Rendimiento actual: ${nuevoKmL.toFixed(2)} km/L`
          : 'Registro guardado. Necesitas un segundo repostaje para calcular km/L.'
      );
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
      Alert.alert('Datos inválidos', 'Revisa último cambio e intervalo.');
      return;
    }
    try {
      await saveMantenimientoConfig(vehiculoId, {
        ultimo_cambio_aceite_km: u,
        intervalo_mantenimiento: i,
      });
      Alert.alert('OK', 'Configuración de aceite guardada.');
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo guardar.');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.h1}>Combustible y gastos</Text>
        <Text style={styles.sub}>Vehículo: {vehiculoId}</Text>

        {avisoAceite ? <AlertBanner title="Aceite" message={avisoAceite} /> : null}

        <View style={styles.row}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Gasto del mes</Text>
            <Text style={styles.cardValue}>
              {gastoMes === null ? '—' : `$${gastoMes.toFixed(2)}`}
            </Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Consumo real</Text>
            <Text style={styles.cardValue}>
              {kmPorLitro === null ? '—' : `${kmPorLitro.toFixed(2)} km/L`}
            </Text>
            <Text style={styles.cardHint}>Δ km ÷ litros (2 repostajes)</Text>
          </View>
        </View>

        <View style={styles.form}>
          <Text style={styles.formTitle}>Registrar repostaje</Text>
          <Text style={styles.label}>Kilometraje tablero</Text>
          <TextInput
            style={styles.input}
            value={km}
            onChangeText={setKm}
            keyboardType="numeric"
            placeholder="Ej. 45230"
          />
          <Text style={styles.label}>Litros</Text>
          <TextInput
            style={styles.input}
            value={litros}
            onChangeText={setLitros}
            keyboardType="numeric"
            placeholder="Ej. 40"
          />
          <Text style={styles.label}>Costo total ($)</Text>
          <TextInput
            style={styles.input}
            value={costo}
            onChangeText={setCosto}
            keyboardType="numeric"
            placeholder="Ej. 25.50"
          />
          <Text style={styles.label}>Gasolinera (opcional)</Text>
          <TextInput
            style={styles.input}
            value={gasolinera}
            onChangeText={setGasolinera}
            placeholder="Nombre"
          />
          <Button
            title={saving ? 'Guardando…' : 'Guardar repostaje'}
            onPress={handleGuardarRepostaje}
            disabled={saving}
          />
        </View>

        <View style={styles.form}>
          <Text style={styles.formTitle}>Mantenimiento preventivo</Text>
          <Text style={styles.label}>Último cambio aceite (km)</Text>
          <TextInput
            style={styles.input}
            value={ultAceiteKm}
            onChangeText={setUltAceiteKm}
            keyboardType="numeric"
          />
          <Text style={styles.label}>Intervalo (km)</Text>
          <TextInput
            style={styles.input}
            value={intervaloKm}
            onChangeText={setIntervaloKm}
            keyboardType="numeric"
          />
          <Button title="Guardar mantenimiento" onPress={handleGuardarMantenimiento} />
          <Text style={styles.note}>
            En Firestore: vehiculos/{vehiculoId} con kilometraje_total (o
            kilometraje_total_acumulado_km), ultimo_cambio_aceite_km e
            intervalo_mantenimiento.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 32 },
  h1: { fontSize: 22, fontWeight: '700' },
  sub: { color: colors.muted, marginBottom: spacing.md },
  row: { flexDirection: 'row', gap: 10, marginBottom: spacing.md },
  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardLabel: { fontSize: 11, color: colors.muted },
  cardValue: { fontSize: 20, fontWeight: '700', marginTop: 6, color: colors.primary },
  cardHint: { fontSize: 10, color: colors.muted, marginTop: 4 },
  form: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  formTitle: { fontSize: 16, fontWeight: '600', marginBottom: spacing.md },
  label: { fontSize: 12, color: colors.muted, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: spacing.md,
    backgroundColor: '#fafafa',
  },
  note: { fontSize: 11, color: colors.muted, marginTop: spacing.md },
});
