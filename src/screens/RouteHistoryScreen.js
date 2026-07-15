import React, { useMemo, useState } from 'react';

// ── Rutas demo (Maracaibo, calles reales) ────────────────────────────────────
// Ruta de hoy: Sector La Lago → Av. Las Delicias → CC Las Américas (~5.8 km)
const RUTA_HOY = [
  { latitude: 10.6944, longitude: -71.6553 }, // inicio — URBE
  { latitude: 10.6942, longitude: -71.6510 }, // Calle 79 este
  { latitude: 10.6940, longitude: -71.6467 }, // continuando
  { latitude: 10.6936, longitude: -71.6425 }, // leve curva
  { latitude: 10.6920, longitude: -71.6422 }, // giro sur — Av. 8
  { latitude: 10.6900, longitude: -71.6420 }, // sur
  { latitude: 10.6878, longitude: -71.6418 }, // sur
  { latitude: 10.6856, longitude: -71.6416 }, // sur
  { latitude: 10.6855, longitude: -71.6378 }, // giro este — Calle 74
  { latitude: 10.6853, longitude: -71.6340 }, // este
  { latitude: 10.6851, longitude: -71.6302 }, // este — Av. Las Delicias
  { latitude: 10.6830, longitude: -71.6300 }, // giro sur
  { latitude: 10.6808, longitude: -71.6298 }, // sur
  { latitude: 10.6787, longitude: -71.6296 }, // sur — CC Las Américas
];

// Ruta de ayer: URBE → Av. El Milagro → Lago Mall (~12.4 km)
const RUTA_AYER = [
  { latitude: 10.6944, longitude: -71.6553 }, // URBE
  { latitude: 10.6942, longitude: -71.6500 }, // Calle 79 este
  { latitude: 10.6918, longitude: -71.6498 }, // sur — Av. Universidad
  { latitude: 10.6892, longitude: -71.6495 }, // sur
  { latitude: 10.6865, longitude: -71.6493 }, // sur
  { latitude: 10.6838, longitude: -71.6490 }, // sur
  { latitude: 10.6810, longitude: -71.6470 }, // sureste
  { latitude: 10.6782, longitude: -71.6445 }, // sureste
  { latitude: 10.6754, longitude: -71.6415 }, // sur — Av. Guajira
  { latitude: 10.6725, longitude: -71.6390 }, // sur
  { latitude: 10.6696, longitude: -71.6365 }, // sur
  { latitude: 10.6668, longitude: -71.6340 }, // sur
  { latitude: 10.6645, longitude: -71.6318 }, // sur — cruce
  { latitude: 10.6640, longitude: -71.6278 }, // este — Av. 4
  { latitude: 10.6638, longitude: -71.6238 }, // este
  { latitude: 10.6637, longitude: -71.6198 }, // este
  { latitude: 10.6635, longitude: -71.6168 }, // este — Lago Mall
  { latitude: 10.6612, longitude: -71.6165 }, // norte al estacionamiento
  { latitude: 10.6598, longitude: -71.6162 }, // destino — Lago Mall
];

function isSameDay(d1, d2) {
  return d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();
}
function getDemoRoute(date) {
  const today     = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (isSameDay(date, today))     return RUTA_HOY;
  if (isSameDay(date, yesterday)) return RUTA_AYER;
  return null;
}
import {
  Alert,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import DateTimePicker from '@react-native-community/datetimepicker';

import { LoadingSpinner } from '../components/LoadingSpinner';
import { fetchTelemetriaPointsByDate } from '../services/firestore';
import { parseUbicacionLatLng, totalDistanceKm } from '../utils/geo';
import { colors, radius, shadow, spacing, typography } from '../theme';

function formatDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateLong(d) {
  const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  return `${days[d.getDay()]}, ${d.getDate()} de ${months[d.getMonth()]} de ${d.getFullYear()}`;
}

function StatPill({ icon, value, label }) {
  return (
    <View style={pillStyles.pill}>
      <Text style={pillStyles.icon}>{icon}</Text>
      <Text style={pillStyles.value}>{value}</Text>
      <Text style={pillStyles.label}>{label}</Text>
    </View>
  );
}
const pillStyles = StyleSheet.create({
  pill: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 14,
    alignItems: 'center',
    ...shadow.sm,
  },
  icon: { fontSize: 22, marginBottom: 4 },
  value: { fontSize: 18, fontWeight: '700', color: colors.primary },
  label: { fontSize: 10, color: colors.muted, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4, textAlign: 'center' },
});

export function RouteHistoryScreen({ route }) {
  const { vehiculoId } = route.params ?? {};
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [points, setPoints] = useState([]);
  const [searched, setSearched] = useState(false);
  const [isDemo, setIsDemo] = useState(false);

  const distanceKm = useMemo(() => totalDistanceKm(points), [points]);

  // Estimación de tiempo a 30 km/h promedio urbano
  const estimatedMinutes = distanceKm > 0 ? Math.round((distanceKm / 30) * 60) : 0;

  const handleBuscar = async () => {
    if (!vehiculoId) {
      Alert.alert('Error', 'No se recibió vehiculoId.');
      return;
    }
    try {
      setLoading(true);
      setSearched(true);
      setIsDemo(false);
      const docs = await fetchTelemetriaPointsByDate({ vehiculoId, date: selectedDate });
      const coords = docs.map((d) => parseUbicacionLatLng(d.ubicacion)).filter(Boolean);
      if (coords.length > 0) {
        setPoints(coords);
      } else {
        // Cargar ruta demo si es hoy o ayer
        const demoRoute = getDemoRoute(selectedDate);
        if (demoRoute) {
          setPoints(demoRoute);
          setIsDemo(true);
        } else {
          setPoints([]);
          Alert.alert('Sin registros', 'No hay puntos de telemetría registrados en esa fecha.');
        }
      }
    } catch (e) {
      console.error(e);
      // Intentar demo como fallback
      const demoRoute = getDemoRoute(selectedDate);
      if (demoRoute) {
        setPoints(demoRoute);
        setIsDemo(true);
      } else {
        Alert.alert('Error', 'No se pudo cargar el historial.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingSpinner message="Cargando ruta del día…" />;

  const initial = points[0] ?? { latitude: 10.6666, longitude: -71.6124 };
  const hasPoints = points.length > 0;

  // Centro del mapa ajustado a la ruta
  const mapRegion = hasPoints
    ? {
        latitude: (points[0].latitude + points[points.length - 1].latitude) / 2,
        longitude: (points[0].longitude + points[points.length - 1].longitude) / 2,
        latitudeDelta: Math.abs(points[0].latitude - points[points.length - 1].latitude) * 2 + 0.01,
        longitudeDelta: Math.abs(points[0].longitude - points[points.length - 1].longitude) * 2 + 0.01,
      }
    : {
        latitude: initial.latitude,
        longitude: initial.longitude,
        latitudeDelta: 0.08,
        longitudeDelta: 0.08,
      };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Selector de fecha ── */}
        <View style={styles.dateCard}>
          <Text style={styles.dateCardTitle}>📅  Selecciona una fecha</Text>
          <Pressable
            style={({ pressed }) => [styles.datePressable, pressed && { opacity: 0.8 }]}
            onPress={() => setShowPicker(true)}
          >
            <View>
              <Text style={styles.dateMain}>{formatDateLong(selectedDate)}</Text>
              <Text style={styles.dateSub}>{formatDate(selectedDate)} · Toca para cambiar</Text>
            </View>
            <Text style={styles.dateChevron}>📆</Text>
          </Pressable>

          {showPicker && (
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              maximumDate={new Date()}
              onChange={(event, date) => {
                setShowPicker(Platform.OS === 'ios');
                if (date) setSelectedDate(date);
              }}
            />
          )}

          <Pressable
            style={({ pressed }) => [styles.searchBtn, pressed && { opacity: 0.85 }]}
            onPress={handleBuscar}
          >
            <Text style={styles.searchBtnText}>🔍  Cargar ruta del día</Text>
          </Pressable>
        </View>

        {/* Banner de demo */}
        {isDemo && (
          <View style={styles.demoBanner}>
            <Text style={styles.demoBannerTxt}>
              📍 Ruta de demostración — datos precargados por calles de Maracaibo
            </Text>
          </View>
        )}

        {/* ── Estadísticas del recorrido ── */}
        {(hasPoints || searched) && (
          <View style={styles.statsRow}>
            <StatPill
              icon="🛣️"
              value={`${distanceKm.toFixed(2)} km`}
              label="Distancia total"
            />
            <StatPill
              icon="📍"
              value={String(points.length)}
              label="Puntos GPS"
            />
            {estimatedMinutes > 0 && (
              <StatPill
                icon="⏱️"
                value={`~${estimatedMinutes} min`}
                label="Tiempo est."
              />
            )}
          </View>
        )}

        {/* ── Mapa ── */}
        <View style={styles.mapContainer}>
          <MapView
            style={StyleSheet.absoluteFill}
            region={mapRegion}
            showsCompass
            showsScale
          >
            {hasPoints && (
              <>
                <Polyline
                  coordinates={points}
                  strokeWidth={4}
                  strokeColor={colors.primary}
                  lineDashPattern={undefined}
                />
                {/* Marcador de inicio */}
                <Marker coordinate={points[0]} title="Inicio del recorrido">
                  <View style={styles.markerStart}>
                    <Text style={styles.markerText}>A</Text>
                  </View>
                </Marker>
                {/* Marcador de fin */}
                <Marker coordinate={points[points.length - 1]} title="Fin del recorrido">
                  <View style={styles.markerEnd}>
                    <Text style={styles.markerText}>B</Text>
                  </View>
                </Marker>
              </>
            )}
          </MapView>

          {/* Overlay cuando no hay datos */}
          {!hasPoints && (
            <View style={styles.mapOverlay}>
              <Text style={styles.mapOverlayIcon}>🗺️</Text>
              <Text style={styles.mapOverlayText}>
                {searched
                  ? 'No se encontraron datos para esa fecha'
                  : 'Selecciona una fecha y pulsa "Cargar ruta"'}
              </Text>
            </View>
          )}
        </View>

        {/* ── Leyenda del mapa ── */}
        {hasPoints && (
          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#16A34A' }]} />
              <Text style={styles.legendText}>Inicio del recorrido</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
              <Text style={styles.legendText}>Fin del recorrido</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendLine]} />
              <Text style={styles.legendText}>Trayecto GPS (Haversine)</Text>
            </View>
          </View>
        )}

        {/* ── Cálculo Haversine explicado ── */}
        {hasPoints && distanceKm > 0 && (
          <View style={styles.mathCard}>
            <Text style={styles.mathTitle}>🧮 Cálculo de distancia (Haversine)</Text>
            <Text style={styles.mathBody}>
              Se suman las distancias entre cada par de puntos GPS consecutivos usando la fórmula de Haversine, que calcula la distancia sobre la superficie esférica de la Tierra.
            </Text>
            <View style={styles.mathResult}>
              <Text style={styles.mathResultLabel}>Total de la ruta</Text>
              <Text style={styles.mathResultValue}>{distanceKm.toFixed(3)} km</Text>
            </View>
            <Text style={styles.mathNote}>
              {points.length} puntos registrados · {points.length - 1} segmentos calculados
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 40 },

  dateCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...shadow.sm,
  },
  dateCardTitle: { ...typography.label, color: colors.muted, marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  datePressable: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateMain: { fontSize: 16, fontWeight: '600', color: colors.text },
  dateSub: { fontSize: 12, color: colors.muted, marginTop: 3 },
  dateChevron: { fontSize: 22 },
  searchBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: 14,
    alignItems: 'center',
    ...shadow.md,
  },
  searchBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: spacing.md,
  },

  mapContainer: {
    height: 320,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: '#CBD5E1',
    marginBottom: spacing.md,
    ...shadow.md,
  },
  markerStart: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  markerEnd: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  markerText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  mapOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  mapOverlayIcon: { fontSize: 48, marginBottom: 12 },
  mapOverlayText: { color: '#fff', fontSize: 15, textAlign: 'center', fontWeight: '500', lineHeight: 22 },

  legend: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: 8,
    ...shadow.sm,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendDot: { width: 14, height: 14, borderRadius: 7 },
  legendLine: { width: 28, height: 4, borderRadius: 2, backgroundColor: colors.primary },
  legendText: { ...typography.caption, color: colors.textSecondary },

  mathCard: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    ...shadow.sm,
  },
  mathTitle: { ...typography.h3, color: colors.primaryDark, marginBottom: 8 },
  mathBody: { ...typography.caption, color: colors.textSecondary, lineHeight: 18, marginBottom: 12 },
  mathResult: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 8,
  },
  mathResultLabel: { color: 'rgba(255,255,255,0.80)', fontSize: 13 },
  mathResultValue: { color: '#fff', fontSize: 20, fontWeight: '800' },
  mathNote: { ...typography.small, color: colors.muted, textAlign: 'center' },

  demoBanner: {
    backgroundColor: '#FEF9C3',
    borderRadius: radius.lg,
    padding: 12,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#FDE047',
  },
  demoBannerTxt: { fontSize: 13, color: '#713F12', fontWeight: '600', textAlign: 'center' },
});
