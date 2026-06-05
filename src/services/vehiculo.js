import firestore from '@react-native-firebase/firestore';

export function listenVehiculoConfig(vehiculoId, onData, onError) {
  return firestore()
    .collection('vehiculos')
    .doc(vehiculoId)
    .onSnapshot(
      (doc) => onData(doc.exists ? { id: doc.id, ...doc.data() } : null),
      (err) => onError(err)
    );
}

export async function setMotorActivo(vehiculoId, activo) {
  await firestore()
    .collection('vehiculos')
    .doc(vehiculoId)
    .set({ motor_activo: !!activo }, { merge: true });
}

export async function saveMantenimientoConfig(
  vehiculoId,
  { ultimo_cambio_aceite_km, intervalo_mantenimiento }
) {
  await firestore()
    .collection('vehiculos')
    .doc(vehiculoId)
    .set(
      {
        ultimo_cambio_aceite_km: Number(ultimo_cambio_aceite_km),
        intervalo_mantenimiento: Number(intervalo_mantenimiento),
      },
      { merge: true }
    );
}

/** Kilometraje total: acepta varios nombres de campo en Firestore. */
export function getKilometrajeTotal(vehiculoCfg) {
  if (!vehiculoCfg) return null;
  const v =
    vehiculoCfg.kilometraje_total ??
    vehiculoCfg.kilometraje_total_acumulado_km ??
    vehiculoCfg.kilometraje_total_acumulado;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function getMantenimientoAviso(vehiculoCfg) {
  const ultimo = Number(vehiculoCfg?.ultimo_cambio_aceite_km);
  const intervalo = Number(vehiculoCfg?.intervalo_mantenimiento);
  const kmTotal = getKilometrajeTotal(vehiculoCfg);
  if (![ultimo, intervalo, kmTotal].every(Number.isFinite) || intervalo <= 0) {
    return null;
  }
  const proximo = ultimo + intervalo;
  const faltan = proximo - kmTotal;
  if (faltan <= 500 && faltan > 0) {
    return `Atención: Cambio de aceite recomendado en ${Math.round(faltan)} km`;
  }
  if (faltan <= 0) {
    return `Atención: Mantenimiento vencido hace ${Math.abs(Math.round(faltan))} km`;
  }
  return null;
}
