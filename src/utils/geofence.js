// src/utils/geofence.js
import { getDistance, isPointInPolygon } from 'geolib';

// ─── Geocerca CIRCULAR ────────────────────────────────────────────────────────
/**
 * Retorna true si el punto está FUERA del círculo.
 */
export function isOutsideCircle(pointCoords, { lat_centro, lng_centro, radio_metros }) {
  if (!pointCoords || !lat_centro || !lng_centro || !radio_metros) return false;
  const dist = getDistance(
    { latitude: pointCoords.latitude, longitude: pointCoords.longitude },
    { latitude: lat_centro, longitude: lng_centro }
  );
  return dist > radio_metros;
}

// ─── Geocerca POLIGONAL ───────────────────────────────────────────────────────
/**
 * Retorna true si el punto está FUERA del polígono.
 * polygonCoords: [{latitude, longitude}, ...]  mínimo 3 puntos.
 */
export function isOutsidePolygon(pointCoords, polygonCoords) {
  if (!pointCoords || !Array.isArray(polygonCoords) || polygonCoords.length < 3) return false;
  return !isPointInPolygon(
    { latitude: pointCoords.latitude, longitude: pointCoords.longitude },
    polygonCoords.map((p) => ({ latitude: p.latitude, longitude: p.longitude }))
  );
}

// ─── Distancia en metros entre dos puntos ─────────────────────────────────────
export function distanceMeters(fromCoords, toCoords) {
  if (!fromCoords || !toCoords) return null;
  return getDistance(
    { latitude: fromCoords.latitude, longitude: fromCoords.longitude },
    { latitude: toCoords.latitude, longitude: toCoords.longitude }
  );
}
