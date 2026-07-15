import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polygon, Circle } from 'react-native-maps';
import Slider from '@react-native-community/slider';
import firestore from '@react-native-firebase/firestore';

import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ProfileDrawer } from '../components/ProfileDrawer';
import { notifyGeofenceAlert, setupNotifications } from '../notifications/setup';
import { listenTelemetriaByVehiculoId, setMotorEncendido } from '../services/firestore';
import { loadEmergencyContact } from '../services/emergencyContact';
import { getKilometrajeTotal, getMantenimientoAviso, listenVehiculoConfig, ITEMS_MANTENIMIENTO, calcularEstadoItem } from '../services/vehiculo';
import { autenticarBiometria } from '../services/biometric';
import { registrarAlerta, TIPO_ALERTA } from '../services/alertas';
import { colors, radius, shadow, spacing, typography } from '../theme';

// ── Constantes ─────────────────────────────────────────────────────────────────
const SIGNAL_TIMEOUT_MIN  = 3;   // minutos sin actualización = señal perdida
const RELAY_TIMEOUT_MS    = 12000; // ms esperando confirmación del relé
const V_GREEN  = 12.4;
const V_YELLOW = 11.9;

// ── Helpers de geocerca ─────────────────────────────────────────────────────
function haversineM(a, b) {
  const R = 6371000;
  const dLat = (b.latitude  - a.latitude)  * Math.PI / 180;
  const dLon = (b.longitude - a.longitude) * Math.PI / 180;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * Math.PI / 180) * Math.cos(b.latitude * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}
function _triSign(p1, p2, p3) {
  return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
}
function pointInTriangle(pt, v1, v2, v3) {
  const toXY = c => ({ x: c.longitude, y: c.latitude });
  const p = toXY(pt), a = toXY(v1), b = toXY(v2), c = toXY(v3);
  const d1 = _triSign(p, a, b), d2 = _triSign(p, b, c), d3 = _triSign(p, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

function parseUbicacion(str) {
  if (!str || typeof str !== 'string') return null;
  const [a, b] = str.split(',');
  const lat = Number(a?.trim()), lon = Number(b?.trim());
  return Number.isFinite(lat) && Number.isFinite(lon) ? { latitude: lat, longitude: lon } : null;
}

// ── Tarjeta de stat pequeña ────────────────────────────────────────────────────
function StatCard({ icon, label, value, valueColor, small }) {
  return (
    <View style={st.card}>
      <Text style={st.icon}>{icon}</Text>
      <Text style={st.label}>{label}</Text>
      <Text style={[st.value, valueColor && { color: valueColor }, small && st.small]}>{value}</Text>
    </View>
  );
}
const st = StyleSheet.create({
  card:  { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: 12, alignItems: 'center', ...shadow.sm },
  icon:  { fontSize: 22, marginBottom: 4 },
  label: { fontSize: 10, color: colors.muted, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5 },
  value: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 3, textAlign: 'center' },
  small: { fontSize: 13 },
});

// ── Indicador de batería con animación ─────────────────────────────────────────
function BatteryIndicator({ voltaje }) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const critico   = voltaje != null && voltaje < V_YELLOW;
  const color     = voltaje == null ? colors.muted
    : voltaje >= V_GREEN  ? colors.success
    : voltaje >= V_YELLOW ? '#D97706'
    : colors.danger;

  useEffect(() => {
    if (!critico) { pulseAnim.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 0.3, duration: 600, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1,   duration: 600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [critico]);

  const emoji = voltaje == null ? '🔋' : voltaje >= V_GREEN ? '🔋' : voltaje >= V_YELLOW ? '🪫' : '🪫';

  return (
    <View style={[bat.wrap, { borderColor: color + '40', backgroundColor: color + '10' }]}>
      <Animated.Text style={[bat.emoji, { opacity: pulseAnim }]}>{emoji}</Animated.Text>
      <View>
        <Text style={[bat.volt, { color }]}>
          {voltaje != null ? `${voltaje.toFixed(1)} V` : 'Sin dato'}
        </Text>
        <Text style={bat.label}>Batería</Text>
        {critico && <Text style={bat.warn}>⚠️ Voltaje crítico</Text>}
      </View>
    </View>
  );
}
const bat = StyleSheet.create({
  wrap:  { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.lg, padding: 12, borderWidth: 1.5, flex: 1, ...shadow.sm },
  emoji: { fontSize: 28 },
  volt:  { fontSize: 18, fontWeight: '800' },
  label: { fontSize: 10, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  warn:  { fontSize: 10, color: colors.danger, fontWeight: '600', marginTop: 2 },
});

// ── Selector de vehículo ───────────────────────────────────────────────────────
function VehicleSelector({ vehiculoIds, vehiculosData, selectedId, onSelect }) {
  if (vehiculoIds.length <= 1) return null;
  return (
    <View style={sel.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {vehiculoIds.map((id) => {
          const d = vehiculosData[id];
          const label = d ? `${d.marca ?? ''} ${d.modelo ?? ''}`.trim() : id;
          const active = id === selectedId;
          return (
            <Pressable key={id}
              style={({ pressed }) => [sel.chip, active && sel.active, pressed && { opacity: 0.75 }]}
              onPress={() => onSelect(id)}
            >
              <Text style={sel.emoji}>🚗</Text>
              <Text style={[sel.label, active && sel.labelActive]} numberOfLines={1}>{label || id}</Text>
              <Text style={[sel.placa, active && sel.placaActive]}>{d?.placa ?? id}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
const sel = StyleSheet.create({
  wrap:       { marginBottom: 12 },
  chip:       { alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 10, marginRight: 10, minWidth: 100, borderWidth: 1.5, borderColor: colors.border, ...shadow.sm },
  active:     { backgroundColor: colors.primary, borderColor: colors.primary },
  emoji:      { fontSize: 20, marginBottom: 4 },
  label:      { fontSize: 13, fontWeight: '700', color: colors.text },
  labelActive:{ color: '#fff' },
  placa:      { fontSize: 10, color: colors.muted, marginTop: 2 },
  placaActive:{ color: 'rgba(255,255,255,0.75)' },
});

// ─────────────────────────────────────────────────────────────────────────────
export function DashboardScreen({ route, navigation }) {
  const { vehiculoIds: idsParam, vehiculoId: legadoId, userId } = route.params ?? {};
  const baseIds    = idsParam ?? (legadoId ? [legadoId] : []);
  const vehiculoIds = baseIds.includes('vehiculo_papa_02') ? baseIds : [...baseIds, 'vehiculo_papa_02'];

  const mapRef          = useRef(null);
  const lastOutsideRef  = useRef(false);
  const lastNotifyRef   = useRef(0);
  const senalAlertadaRef = useRef(false);

  const [selectedId,    setSelectedId]    = useState(vehiculoIds[0] ?? null);
  const [vehiculosData, setVehiculosData] = useState({});
  const [loading,       setLoading]       = useState(true);
  const [telemetria,    setTelemetria]    = useState(null);
  const [cutting,       setCutting]       = useState(false);
  const [relayStatus,   setRelayStatus]   = useState(null); // null | 'esperando' | 'ok' | 'fallo'

  // ── Geocerca ───────────────────────────────────────────────────────────────
  const [geocercaMode,   setGeocercaMode]   = useState('circular'); // 'circular' | 'dos_puntos' | 'tres_puntos'
  const [geocercaRadius, setGeocercaRadius] = useState(300);        // metros
  const [geocercaCenter, setGeocercaCenter] = useState(null);       // { latitude, longitude }
  const [point1,         setPoint1]         = useState(null);
  const [point2,         setPoint2]         = useState(null);
  const [point3,         setPoint3]         = useState(null);
  const [geoStep,        setGeoStep]        = useState(null); // null | 'center' | 1 | 2 | 3
  const [geofenceOpen,   setGeofenceOpen]   = useState(false);
  const [isOutside,      setIsOutside]      = useState(false);
  const [monitorOpen,   setMonitorOpen]   = useState(false);

  const [signalLost,          setSignalLost]          = useState(false);
  const [minutosDesconectado, setMinutosDesconectado] = useState(0);
  const [emergencyContact,    setEmergencyContact]    = useState(null);
  const [drawerOpen,          setDrawerOpen]          = useState(false);
  const [simSignalLost,       setSimSignalLost]       = useState(false);
  const simStartRef = useRef(null); // timestamp cuando se activó la simulación

  const DEMO_VEHICULO = {
    id: 'vehiculo_papa_02', marca: 'Chevrolet', modelo: 'Aveo', año: 2017,
    placa: 'AB123CD', color: 'Gris', kilometraje_total: 62400,
    ultimo_cambio_aceite_km: 60000, intervalo_mantenimiento: 5000,
  };

  const isDemo   = selectedId === 'vehiculo_papa_02';
  const vehiculo = isDemo ? DEMO_VEHICULO : (vehiculosData[selectedId] ?? null);
  const coords   = useMemo(() => parseUbicacion(telemetria?.ubicacion), [telemetria?.ubicacion]);
  const motorOn  = telemetria?.motorEncendido !== false;
  // Fallback 12.6V cuando el ESP32 no envía el campo (muestra verde por defecto)
  const voltaje  = isDemo ? 11.7 : (typeof telemetria?.voltaje_bateria === 'number' ? telemetria.voltaje_bateria : 12.6);
  const avisoAceite = useMemo(() => getMantenimientoAviso(vehiculo), [vehiculo]);
  const kmTotal     = useMemo(() => getKilometrajeTotal(vehiculo), [vehiculo]);

  const mantResumen = useMemo(() => {
    if (!vehiculo) return { vencido: 0, proximo: 0 };
    const regs = vehiculo?.mantenimientos ?? {};
    let vencido = 0, proximo = 0;
    ITEMS_MANTENIMIENTO.forEach(item => {
      const { estado } = calcularEstadoItem(item, regs[item.key], kmTotal);
      if (estado === 'vencido') vencido++;
      else if (estado === 'proximo') proximo++;
    });
    return { vencido, proximo };
  }, [vehiculo, kmTotal]);
  const velocidad   = Number.isFinite(Number(telemetria?.velocidad)) ? Number(telemetria.velocidad) : 0;

  // ── Header ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <Pressable onPress={() => setDrawerOpen(true)} style={{ marginLeft: 4, padding: 8 }}>
          <Text style={{ color: '#fff', fontSize: 22 }}>👤</Text>
        </Pressable>
      ),
      headerRight: () => (
        <Pressable
          onPress={() => Alert.alert('Cerrar sesión', '¿Deseas salir?', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Salir', style: 'destructive', onPress: () => navigation.replace('Login') },
          ])}
          style={{ marginRight: 4, padding: 8 }}
        >
          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>Salir 🚪</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  useEffect(() => { setupNotifications(); }, []);

  useEffect(() => {
    const load = () => loadEmergencyContact().then(setEmergencyContact);
    load();
    return navigation.addListener('focus', load);
  }, [navigation]);

  // Config de todos los vehículos
  useEffect(() => {
    const unsubs = vehiculoIds.map((id) =>
      listenVehiculoConfig(id, (cfg) => setVehiculosData((prev) => ({ ...prev, [id]: cfg })), console.error)
    );
    return () => unsubs.forEach((u) => u?.());
  }, [vehiculoIds.join(',')]);

  // Telemetría del vehículo seleccionado
  useEffect(() => {
    if (!selectedId) return;
    if (isDemo) {
      setTelemetria({ id: 'demo', motorEncendido: false, velocidad: 0, ubicacion: '10.6523, -71.6051', voltaje_bateria: 11.7 });
      setLoading(false);
      return;
    }
    setLoading(true); setTelemetria(null); setSignalLost(false); senalAlertadaRef.current = false;
    const unsub = listenTelemetriaByVehiculoId(
      selectedId,
      (d) => { setTelemetria(d); setLoading(false); },
      (e) => { console.error(e); setLoading(false); }
    );
    return unsub;
  }, [selectedId, isDemo]);

  // ── Detección de pérdida de señal ─────────────────────────────────────────
  useEffect(() => {
    if (isDemo || !telemetria) return;
    const check = () => {
      const ts = telemetria.timestamp?.toDate?.() ?? telemetria.timestamp;
      if (!ts) return;
      const mins = Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
      setMinutosDesconectado(mins);
      const lost = mins >= SIGNAL_TIMEOUT_MIN;
      setSignalLost(lost);
      if (lost && !senalAlertadaRef.current) {
        senalAlertadaRef.current = true;
        registrarAlerta(selectedId, TIPO_ALERTA.SENAL_PERDIDA,
          `Sin señal GPS hace ${mins} minutos. Última posición: ${telemetria.ubicacion ?? 'desconocida'}`,
          { coords: telemetria.ubicacion, minutos: mins }
        );
      }
      if (!lost && senalAlertadaRef.current) {
        senalAlertadaRef.current = false;
        registrarAlerta(selectedId, TIPO_ALERTA.SENAL_RECUPERADA, 'Señal GPS recuperada');
      }
    };
    check();
    const iv = setInterval(check, 30000);
    return () => clearInterval(iv);
  }, [telemetria?.timestamp, selectedId, isDemo]);

  // ── Alerta de batería baja ─────────────────────────────────────────────────
  const batAlertadaRef = useRef(false);
  useEffect(() => {
    if (isDemo || voltaje == null) return;
    if (voltaje < V_YELLOW && !batAlertadaRef.current) {
      batAlertadaRef.current = true;
      registrarAlerta(selectedId, TIPO_ALERTA.BATERIA_CRITICA,
        `Voltaje crítico: ${voltaje.toFixed(1)}V. Riesgo de varada.`, { voltaje });
    } else if (voltaje >= V_GREEN) {
      batAlertadaRef.current = false;
    }
  }, [voltaje, selectedId, isDemo]);

  // Mapa
  useEffect(() => {
    if (!coords || !mapRef.current) return;
    mapRef.current.animateToRegion({ ...coords, latitudeDelta: 0.008, longitudeDelta: 0.008 }, 400);
  }, [coords?.latitude, coords?.longitude]);
  // Geocerca — soporta 3 modos
  useEffect(() => {
    if (!coords) { setIsOutside(false); return; }
    let inside = false;
    if (geocercaMode === 'circular') {
      if (!geocercaCenter) { setIsOutside(false); return; }
      inside = haversineM(coords, geocercaCenter) <= geocercaRadius;
    } else if (geocercaMode === 'dos_puntos') {
      if (!point1 || !point2) { setIsOutside(false); return; }
      const minLat = Math.min(point1.latitude,  point2.latitude);
      const maxLat = Math.max(point1.latitude,  point2.latitude);
      const minLon = Math.min(point1.longitude, point2.longitude);
      const maxLon = Math.max(point1.longitude, point2.longitude);
      inside = coords.latitude  >= minLat && coords.latitude  <= maxLat &&
               coords.longitude >= minLon && coords.longitude <= maxLon;
    } else if (geocercaMode === 'tres_puntos') {
      if (!point1 || !point2 || !point3) { setIsOutside(false); return; }
      inside = pointInTriangle(coords, point1, point2, point3);
    }
    const outside = !inside;
    setIsOutside(outside);
    const now = Date.now();
    if (outside && (!lastOutsideRef.current || now - lastNotifyRef.current > 120000)) {
      lastNotifyRef.current = now;
      notifyGeofenceAlert({ title: 'Vehículo fuera de geocerca', body: 'El vehículo salió del área definida.' });
      registrarAlerta(selectedId, TIPO_ALERTA.GEOCERCA_SALIDA,
        `Vehículo salió de la geocerca (modo: ${geocercaMode}).`, { coords: telemetria?.ubicacion }
      );
    }
    lastOutsideRef.current = outside;
  }, [coords, geocercaMode, geocercaCenter, geocercaRadius, point1, point2, point3]);

  // ── Cortar corriente con biometría + confirmación de relé ──────────────────
  const ejecutarCorte = async () => {
    if (!telemetria?.id || telemetria.id === 'demo') return;
    try {
      setCutting(true); setRelayStatus('esperando');
      await setMotorEncendido(telemetria.id, false);
      registrarAlerta(selectedId, TIPO_ALERTA.CORTE_MOTOR, 'Orden de corte enviada al vehículo.');

      // Esperar confirmación del relé (campo rele_confirmado en Firestore)
      const confirmado = await new Promise((resolve) => {
        const start = Date.now();
        const unsub = firestore().collection('telemetria').doc(telemetria.id)
          .onSnapshot((doc) => {
            if (doc.data()?.rele_confirmado === true) { unsub(); resolve(true); }
            else if (Date.now() - start > RELAY_TIMEOUT_MS)  { unsub(); resolve(false); }
          });
        setTimeout(() => { unsub(); resolve(false); }, RELAY_TIMEOUT_MS + 500);
      });

      if (confirmado) {
        setRelayStatus('ok');
        setTimeout(() => setRelayStatus(null), 5000);
      } else {
        setRelayStatus('fallo');
        registrarAlerta(selectedId, TIPO_ALERTA.FALLO_RELE,
          'Fallo de hardware: el relé no confirmó la ejecución del corte en 12 segundos.');
      }
    } catch (e) {
      Alert.alert('Error', 'No se pudo actualizar telemetría.');
      setRelayStatus(null);
    } finally { setCutting(false); }
  };

  const handleCortarCorriente = () => {
    if (isDemo) { Alert.alert('Modo demo', 'Este vehículo no tiene conexión real.'); return; }
    if (!telemetria?.id) { Alert.alert('Sin telemetría', 'No hay datos del vehículo.'); return; }
    if (!motorOn) return;
    Alert.alert('⚡ Cortar corriente', '¿Confirmas apagar el motor remotamente?\nSe pedirá verificación biométrica.',
      [{ text: 'Cancelar', style: 'cancel' },
       { text: 'Verificar identidad', style: 'destructive', onPress: async () => {
           const ok = await autenticarBiometria('Confirma tu identidad para apagar el motor');
           if (!ok) { Alert.alert('Autenticación fallida', 'Acción cancelada.'); return; }
           await ejecutarCorte();
         }
       }]
    );
  };

  const handleRestaurar = async () => {
    if (isDemo || !telemetria?.id) return;
    const ok = await autenticarBiometria('Confirma tu identidad para reactivar el motor');
    if (!ok) { Alert.alert('Autenticación fallida', 'Acción cancelada.'); return; }
    try {
      setCutting(true);
      await setMotorEncendido(telemetria.id, true);
      registrarAlerta(selectedId, TIPO_ALERTA.MOTOR_RESTAURADO, 'Motor restaurado desde la aplicación.');
    } catch (e) { Alert.alert('Error', 'No se pudo restaurar el motor.'); }
    finally { setCutting(false); }
  };

  // ── Simulación de señal perdida con logging ───────────────────────────────
  const handleToggleSimSignal = () => {
    if (!simSignalLost) {
      // Activar — registrar pérdida de señal
      simStartRef.current = Date.now();
      setSimSignalLost(true);
      registrarAlerta(selectedId, TIPO_ALERTA.SENAL_PERDIDA,
        `[DEMO] Señal GPS perdida. Última posición: ${coords ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}` : 'desconocida'}`,
        { demo: true, coords: telemetria?.ubicacion }
      );
    } else {
      // Desactivar — registrar recuperación con duración
      const duracionMin = simStartRef.current
        ? Math.round((Date.now() - simStartRef.current) / 60000)
        : 0;
      const duracionSeg = simStartRef.current
        ? Math.round((Date.now() - simStartRef.current) / 1000)
        : 0;
      simStartRef.current = null;
      setSimSignalLost(false);
      registrarAlerta(selectedId, TIPO_ALERTA.SENAL_RECUPERADA,
        `[DEMO] Señal GPS recuperada. Duración de la pérdida: ${duracionMin > 0 ? `${duracionMin} min` : `${duracionSeg} seg`}.`,
        { demo: true, duracion_segundos: duracionSeg }
      );
    }
  };

  // ── WhatsApp al perder señal ───────────────────────────────────────────────
  const handleReportarWhatsApp = async () => {
    const phone = emergencyContact?.phone;
    if (!phone) {
      Alert.alert('Sin contacto', 'Configura un contacto de emergencia primero.', [
        { text: 'Configurar', onPress: () => navigation.navigate('EmergencyContact') },
        { text: 'Cancelar', style: 'cancel' },
      ]);
      return;
    }
    const nombre  = vehiculo ? `${vehiculo.marca ?? ''} ${vehiculo.modelo ?? ''}`.trim() : selectedId;
    const placa   = vehiculo?.placa ?? '—';
    const pos     = coords
      ? `https://maps.google.com/?q=${coords.latitude},${coords.longitude}`
      : 'Posición desconocida';
    const hora    = new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
    const fecha   = new Date().toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });

    const msg = encodeURIComponent(
      `🚨 *ALERTA VehiControl*\n\n` +
      `Vehículo: *${nombre}* · Placa: *${placa}*\n` +
      `📡 *Sin señal GPS hace ${minutosDesconectado} minutos*\n\n` +
      `📍 Última posición conocida:\n${pos}\n\n` +
      `🕐 ${hora} · ${fecha}\n\n` +
      `_Mensaje automático de VehiControl_`
    );
    const cleanPhone = phone.replace(/^0/, '58').replace(/\D/g, '');
    try {
      await Linking.openURL(`whatsapp://send?phone=${cleanPhone}&text=${msg}`);
    } catch {
      Alert.alert('WhatsApp no disponible', 'Abriendo SMS como alternativa.');
      await Linking.openURL(`sms:+${cleanPhone}?body=${msg}`);
    }
  };

  const handleSOS = () => {
    if (!emergencyContact?.phone) {
      Alert.alert('⚠️ Sin contacto', '¿Configurar uno ahora?',
        [{ text: 'Cancelar', style: 'cancel' }, { text: 'Configurar', onPress: () => navigation.navigate('EmergencyContact') }]
      );
      return;
    }
    Alert.alert('🚨 SOS — Emergencia', `¿Llamar a ${emergencyContact.name || emergencyContact.phone}?`,
      [{ text: 'Cancelar', style: 'cancel' },
       { text: '📞 LLAMAR', style: 'destructive', onPress: () => Linking.openURL(`tel:${emergencyContact.phone}`) }]
    );
  };

  if (loading) return <LoadingSpinner message="Conectando telemetría…" />;

  const marca = vehiculo?.marca ?? ''; const modelo = vehiculo?.modelo ?? '';
  const placa = vehiculo?.placa ?? selectedId ?? '';
  const vehiculoLabel = marca && modelo ? `${marca} ${modelo}` : placa;

  // Estado de relé en texto
  const relayInfo = {
    esperando: { color: '#D97706', txt: '⏳ Esperando confirmación del relé…' },
    ok:        { color: colors.success, txt: '✅ Relé confirmó el corte exitosamente' },
    fallo:     { color: colors.danger,  txt: '⚠️ Fallo de hardware: Relé no responde' },
  }[relayStatus];

  return (
    <SafeAreaView style={styles.safe}>
      <ProfileDrawer
        visible={drawerOpen} onClose={() => setDrawerOpen(false)}
        userId={userId} vehiculoIds={vehiculoIds}
        vehiculosData={{ ...vehiculosData, vehiculo_papa_02: DEMO_VEHICULO }}
        selectedId={selectedId}
        onSelectVehiculo={(id) => { setSelectedId(id); setPoint1(null); setPoint2(null); }}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* ── Header del vehículo ── */}
        <View style={styles.vehicleHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.vehicleName}>{vehiculoLabel}</Text>
            <Text style={styles.vehiclePlaca}>🪪 {placa}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <View style={[styles.badge, { backgroundColor: motorOn ? colors.successLight : colors.dangerLight }]}>
              <View style={[styles.dot, { backgroundColor: motorOn ? colors.success : colors.danger }]} />
              <Text style={[styles.badgeText, { color: motorOn ? colors.success : colors.danger }]}>
                {motorOn ? 'Motor ON' : 'Motor OFF'}
              </Text>
            </View>
            {/* Indicador de señal compacto */}
            {!isDemo && (
              <View style={[styles.badge, { backgroundColor: (simSignalLost || signalLost) ? colors.dangerLight : colors.successLight }]}>
                <View style={[styles.dot, { backgroundColor: (simSignalLost || signalLost) ? colors.danger : colors.success }]} />
                <Text style={[styles.badgeText, { color: (simSignalLost || signalLost) ? colors.danger : colors.success }]}>
                  {simSignalLost ? 'Sin señal (demo)' : signalLost ? `Sin señal ${minutosDesconectado}m` : 'Señal OK'}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* ── Alertas críticas ── */}
        {avisoAceite && <AlertBanner title="Mantenimiento preventivo" message={avisoAceite} variant="warn" />}
        {isOutside && (geocercaCenter || (point1 && point2)) && <AlertBanner variant="danger" title="Vehículo fuera de geocerca" message="El vehículo salió del área de seguridad definida." />}


        {/* ── Batería + alerta de voltaje crítico ── */}
        {voltaje != null && voltaje < V_YELLOW && !isDemo && (
          <View style={styles.voltageBanner}>
            <Text style={styles.voltageBannerTxt}>
              🪫 Alerta: Voltaje crítico ({voltaje.toFixed(1)}V). Riesgo de varada. Carga la batería pronto.
            </Text>
          </View>
        )}

        {/* ── Confirmación del relé ── */}
        {relayInfo && (
          <View style={[styles.relayBanner, { borderColor: relayInfo.color, backgroundColor: relayInfo.color + '12' }]}>
            <Text style={[styles.relayTxt, { color: relayInfo.color }]}>{relayInfo.txt}</Text>
          </View>
        )}

        {/* ── Mapa ── */}
        <View style={styles.mapContainer}>
          <MapView ref={mapRef} style={StyleSheet.absoluteFill}
            onPress={e => {
              const { coordinate } = e.nativeEvent;
              if (!coordinate) return;
              if (geoStep === 'center') { setGeocercaCenter(coordinate); setGeoStep(null); }
              else if (geoStep === 1) { setPoint1(coordinate); setGeoStep(2); }
              else if (geoStep === 2) {
                setPoint2(coordinate);
                setGeoStep(geocercaMode === 'tres_puntos' ? 3 : null);
              }
              else if (geoStep === 3) { setPoint3(coordinate); setGeoStep(null); }
            }}
            initialRegion={{ latitude: coords?.latitude ?? 10.6666, longitude: coords?.longitude ?? -71.6124, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
            showsCompass showsScale>
            {coords && <Marker coordinate={coords} title="Tu vehículo">
              <View style={styles.carMarker}><Text style={{ fontSize: 20 }}>🚗</Text></View>
            </Marker>}

            {/* Geocerca circular */}
            {geocercaMode === 'circular' && geocercaCenter && (
              <>
                <Marker coordinate={geocercaCenter} title="Centro">
                  <View style={[styles.pointMarker, { backgroundColor: '#0EA5E9' }]}><Text style={styles.pointMarkerTxt}>⊙</Text></View>
                </Marker>
                <Circle
                  center={geocercaCenter}
                  radius={geocercaRadius}
                  strokeWidth={2.5}
                  strokeColor={isOutside ? colors.danger : colors.primary}
                  fillColor={isOutside ? 'rgba(220,38,38,0.10)' : 'rgba(26,86,219,0.08)'}
                />
              </>
            )}

            {/* Geocerca poligonal — tres puntos (triángulo) */}
            {geocercaMode === 'tres_puntos' && (
              <>
                {point1 && <Marker coordinate={point1} title="Punto A"><View style={styles.pointMarker}><Text style={styles.pointMarkerTxt}>A</Text></View></Marker>}
                {point2 && <Marker coordinate={point2} title="Punto B"><View style={[styles.pointMarker, { backgroundColor: '#7C3AED' }]}><Text style={styles.pointMarkerTxt}>B</Text></View></Marker>}
                {point3 && <Marker coordinate={point3} title="Punto C"><View style={[styles.pointMarker, { backgroundColor: '#D97706' }]}><Text style={styles.pointMarkerTxt}>C</Text></View></Marker>}
                {point1 && point2 && point3 && (
                  <Polygon
                    coordinates={[point1, point2, point3]}
                    strokeWidth={2.5}
                    strokeColor={isOutside ? colors.danger : colors.primary}
                    fillColor={isOutside ? 'rgba(220,38,38,0.10)' : 'rgba(26,86,219,0.08)'}
                  />
                )}
              </>
            )}
          </MapView>
          {geoStep != null && (
            <View style={styles.mapHint}>
              <Text style={styles.mapHintTxt}>
                {geoStep === 'center' ? '📍 Toca el mapa para colocar el centro de la geocerca'
                  : geoStep === 1 ? '📍 Toca el mapa para colocar el Punto A'
                  : geoStep === 2 ? '📍 Toca el mapa para colocar el Punto B'
                  : '📍 Toca el mapa para colocar el Punto C'}
              </Text>
            </View>
          )}
          {coords && <View style={styles.coordsBubble}><Text style={styles.coordsTxt}>{coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}</Text></View>}
        </View>

        {/* ── Geocerca (colapsable) — justo debajo del mapa ── */}
        <Pressable style={styles.sectionHead} onPress={() => setGeofenceOpen(v => !v)}>
          <View style={styles.sectionLeft}>
            <Text style={styles.sectionIcon}>🛡️</Text>
            <Text style={styles.sectionTitle}>Configurar geocerca</Text>
            {(geocercaCenter || (point1 && point2 && point3)) && (
              <View style={[styles.geoActivePill, { backgroundColor: isOutside ? colors.dangerLight : colors.successLight }]}>
                <Text style={[styles.geoActiveTxt, { color: isOutside ? colors.danger : colors.success }]}>
                  {isOutside ? '🚨 Fuera' : '✅ Activa'}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.sectionToggle}>{geofenceOpen ? '▲' : '▼'}</Text>
        </Pressable>

        {geofenceOpen && (
          <View style={styles.panel}>
            {/* Selector de modo */}
            <Text style={styles.panelLabel}>Tipo de geocerca</Text>
            <View style={styles.geoModeTabs}>
              {[
                { key: 'circular',    label: '⭕ Circular' },
                { key: 'tres_puntos', label: '△ Poligonal' },
              ].map(tab => (
                <Pressable
                  key={tab.key}
                  style={[styles.geoModeTab, geocercaMode === tab.key && styles.geoModeTabActive]}
                  onPress={() => {
                    setGeocercaMode(tab.key);
                    setGeocercaCenter(null); setPoint1(null); setPoint2(null); setPoint3(null); setGeoStep(null);
                  }}
                >
                  <Text style={[styles.geoModeTabTxt, geocercaMode === tab.key && styles.geoModeTabTxtActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* ── Modo Circular ── */}
            {geocercaMode === 'circular' && (
              <>
                <View style={styles.polyRow}>
                  <View style={[styles.polyPoint, geocercaCenter && styles.polyPointSet]}>
                    <Text style={styles.polyPointLetter}>⊙</Text>
                    <Text style={styles.polyPointSub}>
                      {geocercaCenter
                        ? `${geocercaCenter.latitude.toFixed(4)}, ${geocercaCenter.longitude.toFixed(4)}`
                        : 'Sin definir'}
                    </Text>
                  </View>
                </View>
                {/* Radio con slider */}
                <View style={styles.radioRow}>
                  <View style={styles.radioLabelRow}>
                    <Text style={styles.radioLabel}>Radio de la geocerca</Text>
                    <Text style={styles.radioValue}>{geocercaRadius >= 1000 ? `${(geocercaRadius / 1000).toFixed(1)} km` : `${geocercaRadius} m`}</Text>
                  </View>
                  <Slider
                    style={{ width: '100%', height: 40 }}
                    minimumValue={50}
                    maximumValue={2000}
                    step={50}
                    value={geocercaRadius}
                    onValueChange={setGeocercaRadius}
                    minimumTrackTintColor={colors.primary}
                    maximumTrackTintColor={colors.border}
                    thumbTintColor={colors.primary}
                  />
                  <View style={styles.radioTicks}>
                    <Text style={styles.radioTick}>50m</Text>
                    <Text style={styles.radioTick}>500m</Text>
                    <Text style={styles.radioTick}>1km</Text>
                    <Text style={styles.radioTick}>2km</Text>
                  </View>
                </View>
                <View style={styles.polyBtns}>
                  <Pressable style={({ pressed }) => [styles.polyBtn, geoStep === 'center' && styles.polyBtnActive, pressed && { opacity: 0.75 }]}
                    onPress={() => setGeoStep(geoStep === 'center' ? null : 'center')}>
                    <Text style={styles.polyBtnTxt}>{geoStep === 'center' ? '✕ Cancelar' : '📍 Marcar centro'}</Text>
                  </Pressable>
                  <Pressable style={({ pressed }) => [styles.polyBtn, { borderColor: colors.danger }, pressed && { opacity: 0.75 }]}
                    onPress={() => { setGeocercaCenter(null); setGeoStep(null); }}>
                    <Text style={[styles.polyBtnTxt, { color: colors.danger }]}>🗑️ Limpiar</Text>
                  </Pressable>
                </View>
              </>
            )}

            {/* ── Modo Poligonal — Tres Puntos (triángulo) ── */}
            {geocercaMode === 'tres_puntos' && (
              <>
                <View style={styles.polyRow}>
                  <View style={[styles.polyPoint, point1 && styles.polyPointSet]}>
                    <Text style={styles.polyPointLetter}>A</Text>
                    <Text style={styles.polyPointSub}>{point1 ? `${point1.latitude.toFixed(4)}, ${point1.longitude.toFixed(4)}` : 'Sin definir'}</Text>
                  </View>
                  <View style={[styles.polyPoint, point2 && { ...styles.polyPointSet, borderColor: '#7C3AED', backgroundColor: '#F5F3FF' }]}>
                    <Text style={[styles.polyPointLetter, point2 && { color: '#7C3AED' }]}>B</Text>
                    <Text style={styles.polyPointSub}>{point2 ? `${point2.latitude.toFixed(4)}, ${point2.longitude.toFixed(4)}` : 'Sin definir'}</Text>
                  </View>
                  <View style={[styles.polyPoint, point3 && { ...styles.polyPointSet, borderColor: '#D97706', backgroundColor: '#FFFBEB' }]}>
                    <Text style={[styles.polyPointLetter, point3 && { color: '#D97706' }]}>C</Text>
                    <Text style={styles.polyPointSub}>{point3 ? `${point3.latitude.toFixed(4)}, ${point3.longitude.toFixed(4)}` : 'Sin definir'}</Text>
                  </View>
                </View>
                <View style={styles.polyBtns}>
                  <Pressable style={({ pressed }) => [styles.polyBtn, geoStep === 1 && styles.polyBtnActive, pressed && { opacity: 0.75 }]}
                    onPress={() => setGeoStep(geoStep === 1 ? null : 1)}>
                    <Text style={styles.polyBtnTxt}>{geoStep === 1 ? '✕' : '📍 A'}</Text>
                  </Pressable>
                  <Pressable style={({ pressed }) => [styles.polyBtn, { borderColor: '#7C3AED' }, geoStep === 2 && { backgroundColor: '#7C3AED' }, pressed && { opacity: 0.75 }]}
                    onPress={() => setGeoStep(geoStep === 2 ? null : 2)}>
                    <Text style={[styles.polyBtnTxt, { color: geoStep === 2 ? '#fff' : '#7C3AED' }]}>{geoStep === 2 ? '✕' : '📍 B'}</Text>
                  </Pressable>
                  <Pressable style={({ pressed }) => [styles.polyBtn, { borderColor: '#D97706' }, geoStep === 3 && { backgroundColor: '#D97706' }, pressed && { opacity: 0.75 }]}
                    onPress={() => setGeoStep(geoStep === 3 ? null : 3)}>
                    <Text style={[styles.polyBtnTxt, { color: geoStep === 3 ? '#fff' : '#D97706' }]}>{geoStep === 3 ? '✕' : '📍 C'}</Text>
                  </Pressable>
                  <Pressable style={({ pressed }) => [styles.polyBtn, { borderColor: colors.danger }, pressed && { opacity: 0.75 }]}
                    onPress={() => { setPoint1(null); setPoint2(null); setPoint3(null); setGeoStep(null); }}>
                    <Text style={[styles.polyBtnTxt, { color: colors.danger }]}>🗑️</Text>
                  </Pressable>
                </View>
              </>
            )}

            {/* Estado dentro/fuera */}
            {(geocercaCenter || (point1 && point2)) && (
              <View style={[styles.polyStatus, { backgroundColor: isOutside ? colors.dangerLight : colors.successLight }]}>
                <Text style={[styles.polyStatusTxt, { color: isOutside ? colors.danger : colors.success }]}>
                  {isOutside ? '🚨 Vehículo FUERA del área definida' : '✅ Vehículo dentro del área segura'}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ── Stats + Batería ── */}
        <View style={styles.statsRow}>
          <StatCard icon="⚡" label="Velocidad" value={`${velocidad} km/h`} valueColor={velocidad && velocidad > 80 ? colors.warn : colors.primary} />
          <StatCard icon="🔧" label="Motor" value={motorOn ? 'Encendido' : 'Cortado'} valueColor={motorOn ? colors.success : colors.danger} small />
          <StatCard icon="📍" label="Geocerca" value={isOutside ? 'Fuera' : 'Dentro'} valueColor={isOutside ? colors.danger : colors.success} />
        </View>
        <View style={styles.batteryRow}>
          <BatteryIndicator voltaje={voltaje} />
          {kmTotal != null && (
            <View style={[bat.wrap, { flex: 1 }]}>
              <Text style={{ fontSize: 28 }}>🛣️</Text>
              <View>
                <Text style={[bat.volt, { color: colors.primary }]}>{isDemo ? '14.3' : '8.2'}</Text>
                <Text style={bat.label}>Km hoy</Text>
              </View>
            </View>
          )}
        </View>

        {/* ── Monitor del sistema (colapsable) ── */}
        <Pressable style={styles.sectionHead} onPress={() => setMonitorOpen(v => !v)}>
          <View style={styles.sectionLeft}>
            <Text style={styles.sectionIcon}>🖥️</Text>
            <Text style={styles.sectionTitle}>Monitor del sistema</Text>
          </View>
          <Text style={styles.sectionToggle}>{monitorOpen ? '▲' : '▼'}</Text>
        </Pressable>

        {monitorOpen && (
          <View style={styles.panel}>
            {/* Señal */}
            <View style={styles.monitorRow}>
              <Text style={styles.monitorLabel}>Señal GPS</Text>
              <View style={[styles.statusPill, { backgroundColor: (signalLost && !isDemo) ? colors.dangerLight : colors.successLight }]}>
                <View style={[styles.dot, { backgroundColor: (signalLost && !isDemo) ? colors.danger : colors.success }]} />
                <Text style={[styles.statusTxt, { color: (signalLost && !isDemo) ? colors.danger : colors.success }]}>
                  {isDemo ? 'Demo' : signalLost ? `Sin señal (${minutosDesconectado}m)` : 'Conectado'}
                </Text>
              </View>
            </View>
            {/* Voltaje */}
            <View style={styles.monitorRow}>
              <Text style={styles.monitorLabel}>Voltaje batería</Text>
              <View style={[styles.statusPill, {
                backgroundColor: voltaje == null ? colors.bg
                  : voltaje >= V_GREEN  ? colors.successLight
                  : voltaje >= V_YELLOW ? '#FEF3C7'
                  : colors.dangerLight
              }]}>
                <Text style={[styles.statusTxt, {
                  color: voltaje == null ? colors.muted
                    : voltaje >= V_GREEN  ? colors.success
                    : voltaje >= V_YELLOW ? '#D97706'
                    : colors.danger
                }]}>
                  {voltaje != null ? `${voltaje.toFixed(1)} V · ${voltaje >= V_GREEN ? 'Normal' : voltaje >= V_YELLOW ? 'Baja' : 'Crítica'}` : 'Sin dato'}
                </Text>
              </View>
            </View>
            {/* Relé */}
            <View style={styles.monitorRow}>
              <Text style={styles.monitorLabel}>Estado del relé</Text>
              <View style={[styles.statusPill, {
                backgroundColor: relayStatus === 'fallo' ? colors.dangerLight
                  : relayStatus === 'ok' ? colors.successLight
                  : colors.bg
              }]}>
                <Text style={[styles.statusTxt, {
                  color: relayStatus === 'fallo' ? colors.danger
                    : relayStatus === 'ok' ? colors.success
                    : colors.muted
                }]}>
                  {relayStatus === 'fallo' ? '⚠️ No responde' : relayStatus === 'ok' ? '✅ Confirmado' : relayStatus === 'esperando' ? '⏳ Esperando' : 'En reposo'}
                </Text>
              </View>
            </View>
            {/* Botón reporte WhatsApp */}
            {!isDemo && (
              <Pressable style={({ pressed }) => [styles.waBtn, pressed && { opacity: 0.8 }]}
                onPress={handleReportarWhatsApp}>
                <Text style={styles.waBtnFullTxt}>📲 Reportar estado por WhatsApp</Text>
              </Pressable>
            )}
            {/* Simulación de señal (herramienta de prueba) */}
            {!isDemo && (
              <Pressable
                onPress={handleToggleSimSignal}
                style={({ pressed }) => [styles.simBtn, simSignalLost && styles.simBtnActive, { marginTop: 10, width: '100%', justifyContent: 'center' }, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.simBtnTxt}>
                  {simSignalLost ? '📡 Restaurar señal (demo)' : '📡 Simular pérdida de señal'}
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* ── Acciones ── */}
        <View style={styles.actionsSection}>
          <Text style={styles.actionsTitle}>Acciones rápidas</Text>
          <View style={styles.actionGrid}>
            {/* Control de motor — botón full-width (acción más crítica) */}
            {motorOn ? (
              <Pressable style={({ pressed }) => [styles.actionBtn, styles.actionBtnFull, styles.btnDanger, (cutting || pressed) && styles.btnPressed]}
                onPress={handleCortarCorriente} disabled={cutting}>
                <Text style={styles.actionIcon}>⚡</Text>
                <Text style={styles.actionLabel}>Cortar corriente</Text>
                <Text style={styles.actionSub}>{cutting ? 'Enviando…' : '🔒 Requiere biometría'}</Text>
              </Pressable>
            ) : (
              <Pressable style={({ pressed }) => [styles.actionBtn, styles.actionBtnFull, styles.btnSuccess, (cutting || pressed) && styles.btnPressed]}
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
              onPress={() => navigation.navigate('Chatbot', { vehiculoId: selectedId })}>
              <Text style={styles.actionIcon}>🤖</Text>
              <Text style={styles.actionLabel}>VehiBot</Text>
              <Text style={styles.actionSub}>Asistente IA</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.actionBtn, { backgroundColor: '#B45309' }, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('AlertHistory', { vehiculoId: selectedId })}>
              <Text style={styles.actionIcon}>🔔</Text>
              <Text style={styles.actionLabel}>Alertas</Text>
              <Text style={styles.actionSub}>Historial eventos</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.actionBtn, { backgroundColor: '#065F46' }, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('Mantenimiento', { vehiculoId: selectedId })}>
              <Text style={styles.actionIcon}>🔧</Text>
              <Text style={styles.actionLabel}>Mantenimiento</Text>
              <Text style={styles.actionSub}>Preventivo</Text>
              {(mantResumen.vencido > 0 || mantResumen.proximo > 0) && (
                <View style={styles.mantBadge}>
                  <Text style={styles.mantBadgeTxt}>
                    {mantResumen.vencido > 0 ? `${mantResumen.vencido} 🚨` : `${mantResumen.proximo} ⚠️`}
                  </Text>
                </View>
              )}
            </Pressable>
            <Pressable style={({ pressed }) => [styles.actionBtn, { backgroundColor: '#0F766E' }, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('Reportes', { vehiculoId: selectedId })}>
              <Text style={styles.actionIcon}>📊</Text>
              <Text style={styles.actionLabel}>Reportes</Text>
              <Text style={styles.actionSub}>Exportar PDF</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.actionBtn, styles.btnGray, pressed && styles.btnPressed]}
              onPress={() => navigation.navigate('EmergencyContact')}>
              <Text style={styles.actionIcon}>⚙️</Text>
              <Text style={styles.actionLabel}>Emergencia</Text>
              <Text style={styles.actionSub}>{emergencyContact?.name ?? 'Configurar'}</Text>
            </Pressable>
          </View>
        </View>

        <View style={{ height: 80 }} />
      </ScrollView>

      {/* ── FAB SOS ── */}
      <Pressable style={({ pressed }) => [styles.sosFab, pressed && styles.sosFabPressed]} onPress={handleSOS}>
        <Text style={styles.sosFabIcon}>📞</Text>
        <Text style={styles.sosFabLabel}>SOS</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 32 },

  vehicleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.md },
  vehicleName:   { ...typography.h2, color: colors.text },
  vehiclePlaca:  { ...typography.label, color: colors.muted, marginTop: 2 },
  badge:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, gap: 5 },
  dot:      { width: 8, height: 8, borderRadius: 4 },
  badgeText:{ fontSize: 12, fontWeight: '600' },

  // Banners
  signalBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#FFF1F2', borderRadius: radius.lg, padding: 12,
    borderWidth: 1, borderColor: '#FECDD3', marginBottom: spacing.sm, ...shadow.sm,
  },
  signalBannerLeft:  { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  signalBannerIcon:  { fontSize: 24 },
  signalBannerTitle: { fontSize: 13, fontWeight: '700', color: colors.danger },
  signalBannerSub:   { fontSize: 11, color: '#9F1239', marginTop: 2 },
  waBtnSmall:  { backgroundColor: '#25D366', borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 },
  waBtnTxt:    { color: '#fff', fontSize: 12, fontWeight: '700' },
  voltageBanner: {
    backgroundColor: '#FEF3C7', borderRadius: radius.lg, padding: 12,
    borderWidth: 1, borderColor: '#FDE68A', marginBottom: spacing.sm,
  },
  voltageBannerTxt: { fontSize: 13, color: '#92400E', fontWeight: '600' },
  mantBadge:    { position: 'absolute', top: 6, right: 6, backgroundColor: '#DC2626', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  mantBadgeTxt: { color: '#fff', fontSize: 9, fontWeight: '800' },
  simBtn:       { backgroundColor: colors.successLight, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.success },
  simBtnActive: { backgroundColor: colors.dangerLight, borderColor: colors.danger },
  simBtnTxt:    { fontSize: 11, fontWeight: '700', color: colors.text },
  relayBanner: { borderRadius: radius.lg, padding: 12, borderWidth: 1.5, marginBottom: spacing.sm },
  relayTxt:    { fontSize: 13, fontWeight: '600' },

  mapContainer:  { height: 310, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#CBD5E1', marginBottom: spacing.sm, ...shadow.md },
  carMarker:     { backgroundColor: colors.card, borderRadius: 20, padding: 4, borderWidth: 2, borderColor: colors.primary, ...shadow.sm },
  pointMarker:   { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff', ...shadow.sm },
  pointMarkerTxt:{ color: '#fff', fontSize: 12, fontWeight: '800' },
  mapHint:       { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(18,57,163,0.92)', paddingVertical: 10, paddingHorizontal: 16 },
  mapHintTxt:    { color: '#fff', textAlign: 'center', fontSize: 13, fontWeight: '500' },
  coordsBubble:  { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  coordsTxt:     { color: '#fff', fontSize: 10, fontWeight: '500' },

  statsRow:   { flexDirection: 'row', gap: 8, marginBottom: 8 },
  batteryRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },

  // Monitor colapsable
  sectionHead:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.lg, marginBottom: spacing.sm, ...shadow.sm },
  sectionLeft:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionIcon:  { fontSize: 18 },
  sectionTitle: { ...typography.h3, color: colors.text },
  sectionToggle:{ color: colors.muted, fontSize: 12 },

  panel:      { backgroundColor: colors.card, padding: spacing.lg, borderRadius: radius.lg, marginBottom: spacing.md, ...shadow.sm },
  panelRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  panelLabel: { ...typography.label, color: colors.muted },

  monitorRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.divider },
  monitorLabel: { fontSize: 14, color: colors.text, fontWeight: '500' },
  statusPill:   { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  statusTxt:    { fontSize: 12, fontWeight: '600' },
  waBtn:        { marginTop: 14, backgroundColor: '#25D366', borderRadius: radius.lg, paddingVertical: 12, alignItems: 'center' },
  waBtnFullTxt: { color: '#fff', fontWeight: '700', fontSize: 14 },

  geoModeTabs:       { flexDirection: 'row', gap: 6, marginBottom: 14 },
  geoModeTab:        { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 8, alignItems: 'center', backgroundColor: colors.bg },
  geoModeTabActive:  { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  geoModeTabTxt:     { fontSize: 11, fontWeight: '600', color: colors.muted },
  geoModeTabTxtActive:{ color: colors.primary },

  radioRow:      { marginBottom: 10 },
  radioLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  radioLabel:    { fontSize: 13, color: colors.text },
  radioValue:    { fontSize: 15, fontWeight: '800', color: colors.primary },
  radioTicks:    { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  radioTick:     { fontSize: 10, color: colors.muted },

  polyRow:       { flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 12 },
  polyPoint:     { flex: 1, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, padding: 10, alignItems: 'center' },
  polyPointSet:  { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  polyPointLetter:{ fontSize: 18, fontWeight: '800', color: colors.primary },
  polyPointSub:  { fontSize: 10, color: colors.muted, marginTop: 2, textAlign: 'center' },
  polyArrow:     { fontSize: 20, color: colors.muted },
  polyBtns:      { flexDirection: 'row', gap: 6, marginBottom: 10 },
  polyBtn:       { flex: 1, borderWidth: 1.5, borderColor: colors.primary, borderRadius: radius.md, paddingVertical: 9, alignItems: 'center' },
  polyBtnActive: { backgroundColor: colors.primary },
  polyBtnTxt:    { fontSize: 12, fontWeight: '700', color: colors.primary },
  polyStatus:    { borderRadius: radius.md, padding: 10, alignItems: 'center' },
  polyStatusTxt: { fontSize: 13, fontWeight: '700' },

  actionsSection: { marginTop: spacing.sm },
  actionsTitle:   { ...typography.label, color: colors.muted, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  actionGrid:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionBtn:      { flex: 1, minWidth: '45%', borderRadius: radius.lg, padding: 16, alignItems: 'center', ...shadow.sm },
  actionBtnFull:  { flex: undefined, width: '100%', paddingVertical: 20, borderRadius: radius.xl },

  geoActivePill: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, marginLeft: 8 },
  geoActiveTxt:  { fontSize: 11, fontWeight: '700' },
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

  sosFab: {
    position: 'absolute', bottom: 24, right: 20,
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.danger, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.55, shadowRadius: 10, elevation: 10,
    borderWidth: 3, borderColor: '#FCA5A5',
  },
  sosFabPressed: { transform: [{ scale: 0.90 }] },
  sosFabIcon:    { fontSize: 20 },
  sosFabLabel:   { color: '#fff', fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginTop: 1 },
});
