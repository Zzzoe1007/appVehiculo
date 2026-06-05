import firestore from '@react-native-firebase/firestore';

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
  const qs = await firestore()
    .collection('repostajes')
    .where('vehiculo_id', '==', vehiculoId)
    .orderBy('fecha', 'desc')
    .limit(2)
    .get();
  return qs.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Rendimiento real en km/L (últimos 2 repostajes). */
export function consumoKmPorLitroFromLastTwo(repostajes) {
  if (!Array.isArray(repostajes) || repostajes.length < 2) return null;
  const [latest, prev] = repostajes;
  const km2 = Number(latest.kilometraje_actual);
  const km1 = Number(prev.kilometraje_actual);
  const litros = Number(latest.litros_introducidos);
  if (![km1, km2, litros].every(Number.isFinite) || litros <= 0) return null;
  const deltaKm = km2 - km1;
  if (deltaKm <= 0) return null;
  return deltaKm / litros;
}

export async function sumRepostajesCostoMesActual(vehiculoId) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

  const qs = await firestore()
    .collection('repostajes')
    .where('vehiculo_id', '==', vehiculoId)
    .where('fecha', '>=', firestore.Timestamp.fromDate(start))
    .where('fecha', '<=', firestore.Timestamp.fromDate(end))
    .get();

  let total = 0;
  qs.docs.forEach((d) => {
    const v = Number(d.data()?.costo_total);
    if (Number.isFinite(v)) total += v;
  });
  return total;
}
