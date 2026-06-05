import { getDistance, isPointInPolygon } from 'geolib';

export function distanceMeters(fromCoords, toCoords) {
  if (!fromCoords || !toCoords) return null;
  return getDistance(
    { latitude: fromCoords.latitude, longitude: fromCoords.longitude },
    { latitude: toCoords.latitude, longitude: toCoords.longitude }
  );
}

export function isInsidePolygon(pointCoords, polygonCoords) {
  if (!pointCoords || !Array.isArray(polygonCoords) || polygonCoords.length < 3) {
    return null;
  }
  return isPointInPolygon(
    { latitude: pointCoords.latitude, longitude: pointCoords.longitude },
    polygonCoords.map((p) => ({ latitude: p.latitude, longitude: p.longitude }))
  );
}

