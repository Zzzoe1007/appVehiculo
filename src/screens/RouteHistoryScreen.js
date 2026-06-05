import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import DateTimePicker from '@react-native-community/datetimepicker';

import { LoadingSpinner } from '../components/LoadingSpinner';
import { fetchTelemetriaPointsByDate } from '../services/firestore';
import { parseUbicacionLatLng, totalDistanceKm } from '../utils/geo';
import { colors, spacing } from '../theme';

function formatDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function RouteHistoryScreen({ route }) {
  const { vehiculoId } = route.params ?? {};
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [points, setPoints] = useState([]);

  const distanceKm = useMemo(() => totalDistanceKm(points), [points]);

  const handleBuscar = async () => {
    if (!vehiculoId) {
      Alert.alert('Error', 'No se recibió vehiculoId.');
      return;
    }

    try {
      setLoading(true);
      const docs = await fetchTelemetriaPointsByDate({
        vehiculoId,
        date: selectedDate,
      });
      const coords = docs.map((d) => parseUbicacionLatLng(d.ubicacion)).filter(Boolean);
      setPoints(coords);
      if (coords.length === 0) {
        Alert.alert(
          'Sin datos',
          'No hay puntos de telemetría ese día. Verifica el campo timestamp en Firestore.'
        );
      }
    } catch (e) {
      console.error(e);
      Alert.alert(
        'Error',
        'No se pudo cargar el historial. Crea el índice compuesto (vehiculo_id + timestamp) si Firebase lo indica.'
      );
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const initial = points[0] ?? { latitude: 10.48, longitude: -66.9 };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.h1}>Historial de recorridos</Text>
        <Text style={styles.sub}>Vehículo: {vehiculoId}</Text>
      </View>

      <View style={styles.controls}>
        <Text style={styles.label}>Fecha</Text>
        <Pressable style={styles.dateBtn} onPress={() => setShowPicker(true)}>
          <Text style={styles.dateText}>{formatDate(selectedDate)}</Text>
          <Text style={styles.dateHint}>Toca para abrir calendario</Text>
        </Pressable>

        {showPicker && (
          <DateTimePicker
            value={selectedDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, date) => {
              setShowPicker(Platform.OS === 'ios');
              if (date) setSelectedDate(date);
            }}
          />
        )}

        <Button title="Cargar ruta del día" onPress={handleBuscar} />

        <View style={styles.kmCard}>
          <Text style={styles.kmLabel}>Kilometraje del trayecto (Haversine)</Text>
          <Text style={styles.kmValue}>{distanceKm.toFixed(2)} km</Text>
          <Text style={styles.small}>{points.length} puntos GPS</Text>
        </View>
      </View>

      <View style={styles.mapBox}>
        <MapView
          style={StyleSheet.absoluteFill}
          initialRegion={{
            latitude: initial.latitude,
            longitude: initial.longitude,
            latitudeDelta: 0.08,
            longitudeDelta: 0.08,
          }}
        >
          {points.length > 1 && (
            <Polyline coordinates={points} strokeWidth={4} strokeColor={colors.primary} />
          )}
          {points.length > 0 && (
            <>
              <Marker coordinate={points[0]} title="Inicio" pinColor="green" />
              <Marker coordinate={points[points.length - 1]} title="Fin" pinColor="red" />
            </>
          )}
        </MapView>
        {points.length === 0 && (
          <View style={styles.overlay}>
            <Text style={styles.overlayText}>Selecciona fecha y pulsa Cargar ruta</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { padding: spacing.lg, paddingBottom: 0 },
  h1: { fontSize: 20, fontWeight: '700' },
  sub: { color: colors.muted, marginTop: 4 },
  controls: { padding: spacing.lg, gap: 10 },
  label: { fontSize: 12, color: colors.muted },
  dateBtn: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
  },
  dateText: { fontSize: 18, fontWeight: '600' },
  dateHint: { fontSize: 11, color: colors.muted, marginTop: 4 },
  kmCard: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kmLabel: { fontSize: 12, color: colors.muted },
  kmValue: { fontSize: 24, fontWeight: '700', color: colors.primary, marginTop: 4 },
  small: { fontSize: 12, color: colors.muted, marginTop: 4 },
  mapBox: {
    flex: 1,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#ddd',
    minHeight: 280,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayText: { color: '#fff', fontSize: 14 },
});
