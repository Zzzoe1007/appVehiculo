import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import Slider from '@react-native-community/slider';
import * as Notifications from 'expo-notifications';

import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { listenTelemetriaByVehiculoId } from '../services/firestore';
import { distanceMeters } from '../services/geofence';
import {
  getMantenimientoAviso,
  listenVehiculoConfig,
  setMotorActivo,
} from '../services/vehiculo';
import { colors, spacing } from '../theme';

function parseUbicacion(ubicacionStr) {
  if (!ubicacionStr || typeof ubicacionStr !== 'string') return null;
  const parts = ubicacionStr.split(',');
  if (parts.length !== 2) return null;
  const lat = Number(parts[0].trim());
  const lon = Number(parts[1].trim());
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { latitude: lat, longitude: lon };
}

export function DashboardScreen({ route, navigation }) {
  const { vehiculoId } = route.params ?? {};
  const mapRef = useRef(null);
  const lastOutsideRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [telemetria, setTelemetria] = useState(null);
  const [vehiculo, setVehiculo] = useState(null);
  const [cutting, setCutting] = useState(false);

  const [center, setCenter] = useState(null);
  const [radiusM, setRadiusM] = useState(200);
  const [setCenterMode, setSetCenterMode] = useState(false);
  const [geofenceOpen, setGeofenceOpen] = useState(false);

  const [isOutside, setIsOutside] = useState(false);
  const [distanceM, setDistanceM] = useState(null);

  const coords = useMemo(
    () => parseUbicacion(telemetria?.ubicacion),
    [telemetria?.ubicacion]
  );

  const motorActivo = vehiculo?.motor_activo !== false;

  const avisoAceite = useMemo(() => getMantenimientoAviso(vehiculo), [vehiculo]);

  useEffect(() => {
    (async () => {
      try {
        await Notifications.setNotificationChannelAsync('geofence', {
          name: 'Geocercas',
          importance: Notifications.AndroidImportance.HIGH,
        });
        await Notifications.requestPermissionsAsync();
      } catch (e) {
        console.warn('Notifications init failed', e);
      }
    })();
  }, []);

  useEffect(() => {
    if (!vehiculoId) {
      Alert.alert('Error', 'No se recibió vehiculoId.');
      return;
    }

    setLoading(true);
    const unsubTel = listenTelemetriaByVehiculoId(
      vehiculoId,
      (data) => {
        setTelemetria(data);
        setLoading(false);
      },
      (err) => {
        console.error(err);
        Alert.alert('Error', 'No se pudo leer telemetría en tiempo real.');
        setLoading(false);
      }
    );

    const unsubVeh = listenVehiculoConfig(
      vehiculoId,
      setVehiculo,
      (e) => console.error(e)
    );

    return () => {
      unsubTel();
      unsubVeh();
    };
  }, [vehiculoId]);

  useEffect(() => {
    if (!coords || !mapRef.current) return;
    mapRef.current.animateToRegion(
      { ...coords, latitudeDelta: 0.008, longitudeDelta: 0.008 },
      400
    );
  }, [coords?.latitude, coords?.longitude]);

  useEffect(() => {
    if (!center && coords) setCenter(coords);
  }, [center, coords]);

  useEffect(() => {
    if (!coords || !center) return;
    const d = distanceMeters(coords, center);
    if (d === null) return;
    const outside = d > radiusM;
    setDistanceM(d);
    setIsOutside(outside);

    if (!lastOutsideRef.current && outside) {
      Notifications.scheduleNotificationAsync({
        content: {
          title: 'Alerta de geocerca',
          body: 'El vehículo salió del perímetro seguro.',
          sound: 'default',
        },
        trigger: null,
      }).catch(() => {});
    }
    lastOutsideRef.current = outside;
  }, [coords, center, radiusM]);

  const handleMapPress = (e) => {
    if (!setCenterMode) return;
    const { coordinate } = e.nativeEvent;
    if (coordinate) {
      setCenter(coordinate);
      setSetCenterMode(false);
    }
  };

  const handleCortarCorriente = async () => {
    if (!vehiculoId) return;
    if (!motorActivo) {
      Alert.alert('Motor', 'El motor ya está apagado (motor_activo = false).');
      return;
    }
    Alert.alert(
      'Cortar corriente',
      '¿Apagar el motor? Se actualizará motor_activo en Firestore.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              setCutting(true);
              await setMotorActivo(vehiculoId, false);
              Alert.alert('OK', 'motor_activo = false. La LilyGO debe activar el relé.');
            } catch (e) {
              console.error(e);
              Alert.alert('Error', 'No se pudo actualizar el vehículo.');
            } finally {
              setCutting(false);
            }
          },
        },
      ]
    );
  };

  const handleRestaurar = async () => {
    try {
      setCutting(true);
      await setMotorActivo(vehiculoId, true);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo restaurar motor_activo.');
    } finally {
      setCutting(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const velocidad = Number.isFinite(Number(telemetria?.velocidad))
    ? Number(telemetria.velocidad)
    : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.h1}>Monitoreo en vivo</Text>
        <Text style={styles.sub}>Vehículo: {vehiculoId}</Text>

        {avisoAceite ? (
          <AlertBanner title="Mantenimiento" message={avisoAceite} />
        ) : null}

        {isOutside ? (
          <AlertBanner
            variant="danger"
            title="Fuera de geocerca"
            message={`El vehículo está a ${Math.round(distanceM ?? 0)} m del centro (radio ${Math.round(radiusM)} m).`}
          />
        ) : null}

        <View style={styles.mapBox}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            onPress={handleMapPress}
            initialRegion={{
              latitude: coords?.latitude ?? 10.48,
              longitude: coords?.longitude ?? -66.9,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            }}
          >
            {coords ? (
              <Marker coordinate={coords} title="Vehículo" pinColor="#c62828" />
            ) : null}
            {center ? (
              <>
                <Marker coordinate={center} title="Centro geocerca" pinColor={colors.primary} />
                <Circle
                  center={center}
                  radius={radiusM}
                  strokeWidth={2}
                  strokeColor={isOutside ? colors.danger : colors.primary}
                  fillColor={
                    isOutside ? 'rgba(198,40,40,0.15)' : 'rgba(30,90,158,0.12)'
                  }
                />
              </>
            ) : null}
          </MapView>
          {setCenterMode ? (
            <View style={styles.mapHint}>
              <Text style={styles.mapHintText}>Toca el mapa para fijar el centro</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.row}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Velocidad</Text>
            <Text style={styles.statValue}>
              {velocidad === null ? '—' : `${velocidad} km/h`}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Motor</Text>
            <Text
              style={[
                styles.statValue,
                { color: motorActivo ? colors.success : colors.danger },
              ]}
            >
              {motorActivo ? 'Activo' : 'Cortado'}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Geocerca</Text>
            <Text
              style={[
                styles.statValue,
                { color: isOutside ? colors.danger : colors.success },
              ]}
            >
              {isOutside ? 'Fuera' : 'Dentro'}
            </Text>
          </View>
        </View>

        <Pressable
          style={styles.sectionHead}
          onPress={() => setGeofenceOpen((v) => !v)}
        >
          <Text style={styles.sectionTitle}>Configurar geocerca</Text>
          <Text style={styles.sectionToggle}>{geofenceOpen ? '▲' : '▼'}</Text>
        </Pressable>

        {geofenceOpen ? (
          <View style={styles.panel}>
            <Text style={styles.label}>Radio seguro: {Math.round(radiusM)} m</Text>
            <Slider
              value={radiusM}
              minimumValue={50}
              maximumValue={3000}
              step={50}
              onValueChange={setRadiusM}
              minimumTrackTintColor={colors.primary}
            />
            <Button
              title={setCenterMode ? 'Cancelar' : 'Definir centro en el mapa'}
              onPress={() => setSetCenterMode((v) => !v)}
            />
            <Text style={styles.hint}>
              Distancia al centro: {distanceM === null ? '—' : `${Math.round(distanceM)} m`}
            </Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          {motorActivo ? (
            <Pressable
              style={[styles.btnDanger, cutting && styles.btnDisabled]}
              onPress={handleCortarCorriente}
              disabled={cutting}
            >
              <Text style={styles.btnDangerText}>
                {cutting ? 'Enviando…' : 'Cortar corriente'}
              </Text>
            </Pressable>
          ) : (
            <Pressable style={styles.btnOk} onPress={handleRestaurar} disabled={cutting}>
              <Text style={styles.btnOkText}>Restaurar motor (motor_activo = true)</Text>
            </Pressable>
          )}
          <Button
            title="Historial de recorridos"
            onPress={() => navigation.navigate('RouteHistory', { vehiculoId })}
          />
          <Button
            title="Combustible y mantenimiento"
            onPress={() => navigation.navigate('Repostajes', { vehiculoId })}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 32 },
  h1: { fontSize: 22, fontWeight: '700', color: colors.text },
  sub: { color: colors.muted, marginBottom: spacing.md },
  mapBox: {
    height: 260,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#ddd',
    marginBottom: spacing.md,
  },
  mapHint: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(30,90,158,0.9)',
    padding: 8,
  },
  mapHintText: { color: '#fff', textAlign: 'center', fontSize: 13 },
  row: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statLabel: { fontSize: 11, color: colors.muted },
  statValue: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.card,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  sectionTitle: { fontWeight: '600', fontSize: 15 },
  sectionToggle: { color: colors.muted },
  panel: {
    backgroundColor: colors.card,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: { fontSize: 13, color: colors.muted, marginBottom: 4 },
  hint: { fontSize: 12, color: colors.muted, marginTop: 8 },
  actions: { gap: 10 },
  btnDanger: {
    backgroundColor: colors.danger,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnDangerText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  btnOk: {
    backgroundColor: colors.success,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnOkText: { color: '#fff', fontWeight: '600' },
  btnDisabled: { opacity: 0.6 },
});
