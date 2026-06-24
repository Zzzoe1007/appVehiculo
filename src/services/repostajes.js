import firestore from '@react-native-firebase/firestore';

function fechaMs(doc) {
  const f = doc.fecha;
  if (f?.toDate) return f.toDate().getTime();
  if (f?.seconds) return f.seconds * 1000;
  return 0;
}

/** Trae todos los repostajes del vehículo ordenados por fecha descendente. */
export async function fetchRepostajesByVehiculo(vehiculoId) {
  const qs = await firestore()
    .collection('repostajes')
    .where('vehiculo_id', '==', vehiculoId)
    .get();
  return qs.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => fechaMs(b) - fechaMs(a));
}

export async function addRepostaje({
  vehiculoId,
  fecha,
  kilometraje_actual,
  litros_introducidos,
  costo_total,
  gasolinera,
}) {
  await firestore().collection('repostajes').add({
    vehiculo_id: vehiculoId,
    fecha: firestore.Timestamp.fromDate(fecha),
    kilometraje_actual: Number(kilometraje_actual),
    litros_introducidos: Number(litros_introducidos),
    costo_total: Number(costo_total),
    gasolinera: gasolinera ? String(gasolinera) : null,
    createdAt: firestore.FieldValue.serverTimestamp(),
  });
}

export async function fetchRepostajesLastTwo(vehiculoId) {
  const all = await fetchRepostajesByVehiculo(vehiculoId);
  return all.slice(0, 2);
}

/**
 * Calcula el rendimiento real (km/L) a partir de los dos últimos repostajes:
 *   rendimiento = (km_actual - km_anterior) / litros_actuales
 *
 * Retorna un objeto con el detalle del cálculo, o null si no hay suficientes datos.
 */
export function consumoKmPorLitroFromLastTwo(repostajes) {
  if (!Array.isArray(repostajes) || repostajes.length < 2) return null;
  const [latest, prev] = repostajes;
  const km2 = Number(latest.kilometraje_actual);
  const km1 = Number(prev.kilometraje_actual);
  const litros = Number(latest.litros_introducidos);
  if (![km1, km2, litros].every(Number.isFinite) || litros <= 0) return null;
  const deltaKm = km2 - km1;
  if (deltaKm <= 0) return null;
  const resultado = deltaKm / litros;
  return {
    resultado,
    km2,
    km1,
    deltaKm,
    litros,
    gasolineraActual: latest.gasolinera ?? null,
    gasolineraAnterior: prev.gasolinera ?? null,
  };
}

/** Valor numérico del rendimiento (compatibilidad con código anterior). */
export function consumoKmPorLitroValor(repostajes) {
  const r = consumoKmPorLitroFromLastTwo(repostajes);
  return r ? r.resultado : null;
}

export async function sumRepostajesCostoMesActual(vehiculoId) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
  const all = await fetchRepostajesByVehiculo(vehiculoId);
  let total = 0;
  let count = 0;
  all.forEach((d) => {
    const t = fechaMs(d);
    if (t >= start && t <= end) {
      const v = Number(d.costo_total);
      if (Number.isFinite(v)) { total += v; count++; }
    }
  });
  return { total, count };
}
