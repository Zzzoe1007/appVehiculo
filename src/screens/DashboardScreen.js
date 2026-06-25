import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import Slider from '@react-native-community/slider';

import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { VoiceCommandButton } from '../components/VoiceCommandButton';
import { notifyGeofenceAlert, setupNotifications } from '../notifications/setup';
import {
  listenTelemetriaByVehiculoId,
  setMotorEncendido,
} from '../services/firestore';
import { distanceMeters } from '../services/geofence';
import { loadEmergencyContact } from '../services/emergencyContact';
import { getKilometrajeTotal, getMantenimientoAviso, listenVehiculoConfig } from '../services/vehiculo';
import { autenticarBiometria, tipoBiometria } from '../services/biometric';
import { colors, radius, shadow, spacing, typography } from '../theme';

function parseUbicacion(ubicacionStr) {
  if (!ubicacionStr || typeof ubicacionStr !== 'string') return null;
  const parts = ubicacionStr.split(',');
  if (parts.length !== 2) return null;
  const lat = Number(parts[0].trim());
  const lon = Number(parts[1].trim());
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { latitude: lat, longitude: lon };
}

function StatCard({ icon, label, value, valueColor, small }) {
  return (
    <View style={statStyles.card}>
      <Text style={statStyles.icon}>{icon}</Text>
      <Text style={statStyles.label}>{label}</Text>
      <Text style={[statStyles.value, valueColor && { color: valueColor }, small && statStyles.small]}>
        {value}
      </Text>
    </View>
  );
}
const statStyles = StyleSheet.create({
  card:  { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: 12, alignItems: 'center', ...shadow.sm },
  icon:  { fontSize: 22, marginBottom: 4 },
  label: { fontSize: 10, color: colors.muted, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5 },
  value: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 3, textAlign: 'center' },
  small: { fontSize: 13 },
});

// ── Selector de vehículo (aparece solo con 2+ vehículos) ─────────────────────
function VehicleSelector({ vehiculoIds, vehiculosData, selectedId, onSelect }) {
  if (vehiculoIds.length <= 1) return null;
  return (
    <View style={selStyles.wrap}>
      <Text style={selStyles.title}>Selecciona el vehículo</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={selStyles.scroll}>
        {vehiculoIds.map((id) => {
          const data   = vehiculosData[id];
          const label  = data ? `${data.marca ?? ''} ${data.modelo ?? ''}`.trim() : id;
          const placa  = data?.placa ?? id;
          const active = id === selectedId;
          return (
            <Pressable
              key={id}
              style={({ pressed }) => [selStyles.chip, active && selStyles.chipActive, pressed && { opacity: 0.75 }]}
              onPress={() => onSelect(id)}
            >
              <Text style={[selStyles.chipEmoji]}>🚗</Text>
              <Text style={[selStyles.chipLabel, active && selStyles.chipLabelActive]} numberOfLines={1}>
                {label || placa}
              </Text>
              <Text style={[selStyles.chipSub, active && selStyles.chipSubActive]}>{placa}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
const selStyles = StyleSheet.create({
  wrap:           { marginBottom: 12 },
  title:          { fontSize: 11, color: colors.muted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  scroll:         { flexDirection: 'row' },
  chip:           { alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 10, marginRight: 10, minWidth: 100, borderWidth: 1.5, borderColor: colors.border, ...shadow.sm },
  chipActive:     { backgroundColor: colors.primary, borderColor: colors.primary },
  chipEmoji:      { fontSize: 20, marginBottom: 4 },
  chipLabel:      { fontSize: 13, fontWeight: '700', color: colors.text },
  chipLabelActive:{ color: '#fff' },
  chipSub:        { fontSize: 10, color: colors.muted, marginTop: 2 },
  chipSubActive:  { color: 'rgba(255,255,255,0.75)' },
});

// ─────────────────────────────────────────────────────────────────────────────

export function DashboardScreen({ route, navigation }) {
  // Soporta tanto vehiculoIds (nuevo, array) como vehiculoId (legado, string)
  const { vehiculoIds: vehiculoIdsParam, vehiculoId: legadoId, userId } = route.params ?? {};
  const vehiculoIds = vehiculoIdsParam ?? (legadoId ? [legadoId] : []);

  const mapRef          = useRef(null);
  const lastOutsideRef  = useRef(false);
  const lastNotifyAtRef = useRef(0);

  const [selectedId,    setSelectedId]    = useState(vehiculoIds[0] ?? null);
  const [vehiculosData, setVehiculosData] = useState({}); // { [id]: configDoc }
  const [loading,       setLoading]       = useState(true);
  const [telemetria,    setTelemetria]    = useState(null);
  const [cutting,       setCutting]       = useState(false);

  const [center,        setCenter]        = useState(null);
  const [radiusM,       setRadiusM]       = useState(200);
  const [setCenterMode, setSetCenterMode] = useState(false);
  const [geofenceOpen,  setGeofenceOpen]  = useState(false);
  const [isOutside,     setIsOutside]     = useState(false);
  const [distanceM,     setDistanceM]     = useState(null);

  const [emergencyContact, setEmergencyContact] = useState(null);

  const vehiculo  = vehiculosData[selectedId] ?? null;
  const coords    = useMemo(() => parseUbicacion(telemetria?.ubicacion), [telemetria?.ubicacion]);
  const motorOn   = telemetria?.motorEncendido !== false;
  const avisoAceite = useMemo(() => getMantenimientoAviso(vehiculo), [vehiculo]);
  const kmTotal     = useMemo(() => getKilometrajeTotal(vehiculo), [vehiculo]);
  const velocidad   = Number.isFinite(Number(telemetria?.velocidad)) ? Number(telemetria.velocidad) : null;

  useEffect(() => { setupNotifications(); }, []);

  useEffect(() => {
    const load = () => loadEmergencyContact().then(setEmergencyContact);
    load();
    return navigation.addListener('focus', load);
  }, [navigation]);

  // Suscribir config de TODOS los vehículos del usuario (para el selector)
  useEffect(() => {
    if (vehiculoIds.length === 0) return;
    const unsubs = vehiculoIds.map((id) =>
      listenVehiculoConfig(id, (cfg) =>
        setVehiculosData((prev) => ({ ...prev, [id]: cfg }))
      , console.error)
    );
    return () => unsubs.forEach((u) => u?.());
  }, [vehiculoIds.join(',')]);

  // Suscribir telemetría del vehículo seleccionado
  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    setTelemetria(null);
    const unsub = listenTelemetriaByVehiculoId(
      selectedId,
      (d) => { setTelemetria(d); setLoading(false); },
      (e) => { console.error(e); setLoading(false); }
    );
    return unsub;
  }, [selectedId]);

  // Centrar mapa al cambiar vehículo o llegar coordenadas
  useEffect(() => {
    if (!coords || !mapRef.current) return;
    mapRef.current.animateToRegion({ ...coords, latitudeDelta: 0.008, longitudeDelta: 0.008 }, 400);
  }, [coords?.latitude, coords?.longitude]);

  useEffect(() => { if (!center && coords) setCenter(coords); }, [center, coords]);

  // Geocerca
  useEffect(() => {
    if (!coords || !center) return;
    const d = distanceMeters(coords, center);
    if (d === null) return;
    const outside = d > radiusM;
    setDistanceM(d);
    setIsOutside(outside);
    const now = Date.now();
    if (outside && (!lastOutsideRef.current || now - lastNotifyAtRef.current > 120000)) {
      lastNotifyAtRef.current = now;
      notifyGeofenceAlert({ title: 'Vehículo fuera de geocerca', body: `A ${Math.round(d)} m del centro.` });
    }
    lastOutsideRef.current = outside;
  }, [coords, center, radiusM]);

  const handleMapPress = (e) => {
    if (!setCenterMode) return;
    const { coordinate } = e.nativeEvent;
    if (coordinate) { setCenter(coordinate); setSetCenterMode(false); }
  };

  // ── Flujo cortar corriente con biometría ────────────────────────────────────
  const ejecutarCorte = async () => {
    if (!telemetria?.id) { Alert.alert('Sin telemetría', 'No hay documento en la colección telemetria.'); return; }
    if (!motorOn) return;
    try {
      setCutting(true);
      await setMotorEncendido(telemetria.id, false);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo actualizar telemetria.');
    } finally {
      setCutting(false);
    }
  };

  const handleCortarCorriente = () => {
    if (!telemetria?.id) { Alert.alert('Sin telemetría', 'No hay documento en la colección telemetria.'); return; }
    if (!motorOn) return;
    Alert.alert(
      '⚡ Cortar corriente',
      '¿Confirmas apagar el motor remotamente?\nSe pedirá verificación de identidad.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, verificar identidad', style: 'destructive',
          onPress: async () => {
            const ok = await autenticarBiometria('Confirma tu identidad para apagar el motor');
            if (!ok) {
              Alert.alert('Autenticación fallida', 'No se pudo verificar tu identidad. Acción cancelada.');
              return;
            }
            await ejecutarCorte();
          },
        },
      ]
    );
  };

  // ── Comando de voz: flujo seguro (voz → biometría → corte) ─────────────────
  const handleComandoVoz = async () => {
    if (!motorOn) { Alert.alert('Motor ya apagado', 'El motor ya está cortado.'); return; }
    Alert.alert(
      '🎤 Comando de voz detectado',
      '"Apagar vehículo" reconocido.\nSe requiere verificación de identidad para ejecutar.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Verificar identidad',
          onPress: async () => {
            const ok = await autenticarBiometria('Confirma tu identidad para apagar el motor por comando de voz');
            if (!ok) {
              Alert.alert('Autenticación fallida', 'Acción cancelada. No se cortó la corriente.');
              return;
            }
            await ejecutarCorte();
          },
        },
      ]
    );
  };

  const handleRestaurar = async () => {
    if (!telemetria?.id) return;
    const ok = await autenticarBiometria('Confirma tu identidad para reactivar el motor');
    if (!ok) { Alert.alert('Autenticación fallida', 'Acción cancelada.'); return; }
    try { setCutting(true); await setMotorEncendido(telemetria.id, true); }
    catch (e) { Alert.alert('Error', 'No se pudo restaurar motorEncendido.'); }
    finally { setCutting(false); }
  };

  const handleSOS = () => {
    if (!emergencyContact?.phone) {
      Alert.alert('⚠️ Sin contacto configurado', '¿Deseas configurar uno ahora?',
        [{ text: 'Cancelar', style: 'cancel' }, { text: 'Configurar', onPress: () => navigation.navigate('EmergencyContact') }]
      );
      return;
    }
    Alert.alert('🚨 SOS — Emergencia', `¿Llamar a ${emergencyContact.name || emergencyContact.phone}?\n${emergencyContact.phone}`,
      [{ text: 'Cancelar', style: 'cancel' }, { text: '📞 LLAMAR', style: 'destructive', onPress: () => Linking.openURL(`tel:${emergencyContact.phone}`) }]
    );
  };

  if (loading) return <LoadingSpinner message="Conectando telemetría…" />;

  const marca        = vehiculo?.marca  ?? '';
  const modelo       = vehiculo?.modelo ?? '';
  const placa        = vehiculo?.placa  ?? selectedId ?? '';
  const vehiculoLabel = marca && modelo ? `${marca} ${modelo}` : placa;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Selector de vehículo (solo aparece si hay 2+) ── */}
        <VehicleSelector
          vehiculoIds={vehiculoIds}
          vehiculosData={vehiculosData}
          selectedId={selectedId}
          onSelect={(id) => { setSelectedId(id); setCenter(null); }}
        />

        {/* ── Header del vehículo ── */}
        <View style={styles.vehicleHeader}>
          <View>
            <Text style={styles.vehicleName}>{vehiculoLabel}</Text>
            <Text style={styles.vehiclePlaca}>🪪 {placa}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: motorOn ? colors.successLight : colors.dangerLight }]}>
            <View style={[styles.dot, { backgroundColor: motorOn ? colors.success : colors.danger }]} />
            <Text style={[styles.badgeText, { color: motorOn ? colors.success : colors.danger }]}>
              {motorOn ? 'Motor ON' : 'Motor OFF'}
            </Text>
          </View>
        </View>

        {/* ── Alertas ── */}
        {avisoAceite ? <AlertBanner title="Mantenimiento preventivo" message={avisoAceite} variant="warn" /> : null}
        {isOutside ? (
          <AlertBanner variant="danger" title="Vehículo fuera de geocerca"
            message={`Distancia al centro: ${Math.round(distanceM ?? 0)} m · Límite: ${Math.round(radiusM)} m`}
          />
        ) : null}

        {/* ── Mapa ── */}
        <View style={styles.mapContainer}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            onPress={handleMapPress}
            initialRegion={{
              latitude:  coords?.latitude  ?? 10.6666,
              longitude: coords?.longitude ?? -71.6124,
              latitudeDelta:  0.012,
              longitudeDelta: 0.012,
            }}
            showsCompass showsScale
          >
            {coords ? (
              <Marker coordinate={coords} title="Tu vehículo">
                <View style={styles.carMarker}><Text style={styles.carMarkerTxt}>🚗</Text></View>
              </Marker>
            ) : null}
            {center ? (
              <>
                <Marker coordinate={center} title="Centro geocerca">
                  <View style={styles.centerMarker}><View style={styles.centerMarkerInner} /></View>
                </Marker>
                <Circle center={center} radius={radiusM}
                  strokeWidth={2.5}
                  strokeColor={isOutside ? colors.danger : colors.primary}
                  fillColor={isOutside ? 'rgba(220,38,38,0.10)' : 'rgba(26,86,219,0.08)'}
                />
              </>
            ) : null}
          </MapView>
          {setCenterMode ? (
            <View style={styles.mapHint}><Text style={styles.mapHintTxt}>📍 Toca el mapa para fijar el centro</Text></View>
          ) : null}
          {coords ? (
            <View style={styles.coordsBubble}>
              <Text style={styles.coordsTxt}>{coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}</Text>
            </View>
          ) : null}
        </View>

        {/* ── Tarjetas de estado ── */}
        <View style={styles.statsRow}>
          <StatCard icon="⚡" label="Velocidad"
            value={velocidad === null ? '—' : `${velocidad} km/h`}
            valueColor={velocidad && velocidad > 80 ? colors.warn : colors.primary} />
          <StatCard icon="🔧" label="Motor"
            value={motorOn ? 'Encendido' : 'Cortado'}
            valueColor={motorOn ? colors.success : colors.danger} small />
          <StatCard icon="📍" label="Geocerca"
            value={isOutside ? 'Fuera' : 'Dentro'}
            valueColor={isOutside ? colors.danger : colors.success} />
          {kmTotal !== null ? (
            <StatCard icon="🛣️" label="Odómetro" value={`${kmTotal.toLocaleString()} km`} small />
          ) : null}
        </View>

        {/* ── Geocerca colapsable ── */}
        <Pressable style={styles.sectionHead} onPress={() => setGeofenceOpen((v) => !v)}>
          <View style={styles.sectionHeadLeft}>
            <Text style={styles.sectionIcon}>🛡️</Text>
            <Text style={styles.sectionTitle}>Configurar geocerca</Text>
          </View>
          <Text style={styles.sectionToggle}>{geofenceOpen ? '▲' : '▼'}</Text>
        </Pressable>

        {geofenceOpen ? (
          <View style={styles.panel}>
            <View style={styles.panelRow}>
              <Text style={styles.panelLabel}>Radio de seguridad</Text>
              <View style={styles.radiusBadge}><Text style={styles.radiusBadgeTxt}>{Math.round(radiusM)} m</Text></View>
            </View>
            <Slider value={radiusM} minimumValue={50} maximumValue={3000} step={50}
              onValueChange={setRadiusM}
              minimumTrackTintColor={colors.primary} maximumTrackTintColor={colors.border}
              thumbTintColor={colors.primary} style={{ marginVertical: 8 }} />
            <View style={styles.sliderLabels}>
              <Text style={styles.sliderLabel}>50 m</Text>
              <Text style={styles.sliderLabel}>3000 m</Text>
            </View>
            <Pressable style={({ pressed }) => [styles.outlineBtn, pressed && { opacity: 0.7 }]}
              onPress={() => setSetCenterMode((v) => !v)}>
              <Text style={styles.outlineBtnTxt}>{setCenterMode ? '✕  Cancelar' : '📌  Definir centro en el mapa'}</Text>
            </Pressable>
            {distanceM !== null ? (
              <View style={styles.distanceRow}>
                <Text style={styles.distanceLabel}>Distancia al centro:</Text>
                <Text style={[styles.distanceValue, { color: isOutside ? colors.danger : colors.success }]}>
                  {Math.round(distanceM)} m
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* ── Acciones de control ── */}
        <View style={styles.actionsSection}>
          <Text style={styles.actionsTitle}>Control del vehículo</Text>
          <View style={styles.actionGrid}>
            {motorOn ? (
              <Pressable style={({ pressed }) => [styles.actionBtn, styles.btnDanger, (cutting || pressed) && styles.btnPressed]}
                onPress={handleCortarCorriente} disabled={cutting}>
                <Text style={styles.actionIcon}>⚡</Text>
                <Text style={styles.actionLabel}>Cortar corriente</Text>
                <Text style={styles.actionSub}>{cutting ? 'Enviando…' : '🔒 Requiere biometría'}</Text>
              </Pressable>
            ) : (
              <Pressable style={({ pressed }) => [styles.actionBtn, styles.btnSuccess, (cutting || pressed) && styles.btnPressed]}
                onPress={handleRestaurar} disabled={cutting}>
                <Text style={styles.actionIcon}>✅</Text>
                <Text style={styles.actionLabel}>Restaurar motor</Text>
                <Text style={styles.actionSub}>{cutting ? 'Enviando…' : '🔒 Requiere biometría'}</Text>
              </Pressable>
            )}

            <Pressable style={({ pressed }) => [styles.actionBtn, styles.btnPrimary, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('RouteHistory', { vehiculoId: selectedId })}>
              <Text style={styles.actionIcon}>🗺️</Text>
              <Text style={styles.actionLabel}>Historial</Text>
              <Text style={styles.actionSub}>Ver recorridos</Text>
            </Pressable>

            <Pressable style={({ pressed }) => [styles.actionBtn, styles.btnCyan, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('Repostajes', { vehiculoId: selectedId })}>
              <Text style={styles.actionIcon}>⛽</Text>
              <Text style={styles.actionLabel}>Combustible</Text>
              <Text style={styles.actionSub}>Gastos y consumo</Text>
            </Pressable>

            <Pressable style={({ pressed }) => [styles.actionBtn, styles.btnPurple, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('Chatbot')}>
              <Text style={styles.actionIcon}>🤖</Text>
              <Text style={styles.actionLabel}>VehiBot</Text>
              <Text style={styles.actionSub}>Asistente IA</Text>
            </Pressable>

            <Pressable style={({ pressed }) => [styles.actionBtn, styles.btnGray, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('EmergencyContact')}>
              <Text style={styles.actionIcon}>⚙️</Text>
              <Text style={styles.actionLabel}>Emergencia</Text>
              <Text style={styles.actionSub}>{emergencyContact?.name ?? 'Configurar'}</Text>
            </Pressable>
          </View>
        </View>

        {/* ── Comando de voz ── */}
        <View style={styles.voiceSection}>
          <Text style={styles.actionsTitle}>Control por voz</Text>
          <VoiceCommandButton onComandoCorte={handleComandoVoz} disabled={cutting} />
          <Text style={styles.voiceHint}>
            🔒 Flujo seguro: voz → verificación biométrica → acción
          </Text>
        </View>

        <View style={{ height: 80 }} />
      </ScrollView>

      {/* ── FAB SOS ── */}
      <Pressable
        style={({ pressed }) => [styles.sosFab, pressed && styles.sosFabPressed]}
        onPress={handleSOS}
      >
        <Text style={styles.sosFabIcon}>📞</Text>
        <Text style={styles.sosFabLabel}>SOS</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 32 },

  vehicleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  vehicleName:   { ...typography.h2, color: colors.text },
  vehiclePlaca:  { ...typography.label, color: colors.muted, marginTop: 2 },
  badge:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, gap: 6 },
  dot:           { width: 8, height: 8, borderRadius: 4 },
  badgeText:     { fontSize: 13, fontWeight: '600' },

  mapContainer:      { height: 280, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#CBD5E1', marginBottom: spacing.md, ...shadow.md },
  carMarker:         { backgroundColor: colors.card, borderRadius: 20, padding: 4, borderWidth: 2, borderColor: colors.primary, ...shadow.sm },
  carMarkerTxt:      { fontSize: 20 },
  centerMarker:      { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff', ...shadow.sm },
  centerMarkerInner: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  mapHint:           { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(18,57,163,0.92)', paddingVertical: 10, paddingHorizontal: 16 },
  mapHintTxt:        { color: '#fff', textAlign: 'center', fontSize: 13, fontWeight: '500' },
  coordsBubble:      { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  coordsTxt:         { color: '#fff', fontSize: 10, fontWeight: '500' },

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },

  sectionHead:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.lg, marginBottom: spacing.sm, ...shadow.sm },
  sectionHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionIcon:     { fontSize: 18 },
  sectionTitle:    { ...typography.h3, color: colors.text },
  sectionToggle:   { color: colors.muted, fontSize: 12 },

  panel:          { backgroundColor: colors.card, padding: spacing.lg, borderRadius: radius.lg, marginBottom: spacing.md, ...shadow.sm },
  panelRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  panelLabel:     { ...typography.label, color: colors.muted },
  radiusBadge:    { backgroundColor: colors.primaryLight, paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill },
  radiusBadgeTxt: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  sliderLabels:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  sliderLabel:    { ...typography.small, color: colors.subtle },
  outlineBtn:     { borderWidth: 1.5, borderColor: colors.primary, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center', marginBottom: 10 },
  outlineBtnTxt:  { color: colors.primary, fontWeight: '600', fontSize: 14 },
  distanceRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.bg, padding: 10, borderRadius: radius.sm },
  distanceLabel:  { ...typography.caption, color: colors.muted },
  distanceValue:  { fontWeight: '700', fontSize: 16 },

  actionsSection: { marginTop: spacing.sm },
  actionsTitle:   { ...typography.label, color: colors.muted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  actionGrid:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionBtn:      { flex: 1, minWidth: '45%', borderRadius: radius.lg, padding: 16, alignItems: 'center', ...shadow.sm },
  btnPressed:     { opacity: 0.80, transform: [{ scale: 0.97 }] },
  btnDanger:      { backgroundColor: colors.danger },
  btnSuccess:     { backgroundColor: colors.success },
  btnPrimary:     { backgroundColor: colors.primary },
  btnCyan:        { backgroundColor: '#0891B2' },
  btnPurple:      { backgroundColor: '#7C3AED' },
  btnGray:        { backgroundColor: '#475569' },
  actionIcon:     { fontSize: 28, marginBottom: 6 },
  actionLabel:    { color: '#fff', fontWeight: '700', fontSize: 14 },
  actionSub:      { color: 'rgba(255,255,255,0.70)', fontSize: 11, marginTop: 2 },

  voiceSection: { marginTop: spacing.md },
  voiceHint:    { fontSize: 11, color: colors.muted, textAlign: 'center', marginTop: 8 },

  sosFab: {
    position: 'absolute', bottom: 24, right: 20,
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: colors.danger,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.danger, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.55, shadowRadius: 10, elevation: 10,
    borderWidth: 3, borderColor: '#FCA5A5',
  },
  sosFabPressed: { transform: [{ scale: 0.90 }], shadowOpacity: 0.75 },
  sosFabIcon:    { fontSize: 20 },
  sosFabLabel:   { color: '#fff', fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginTop: 1 },
});
