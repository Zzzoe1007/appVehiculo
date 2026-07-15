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

// ── Catálogo de ítems de mantenimiento preventivo ─────────────────────────
export const ITEMS_MANTENIMIENTO = [
  { key: 'aceite',        label: 'Aceite del motor',       emoji: '🛢️', intervalo_km: 5000,  intervalo_dias: 180  },
  { key: 'filtro_aceite', label: 'Filtro de aceite',        emoji: '🔧', intervalo_km: 5000,  intervalo_dias: 180  },
  { key: 'filtro_aire',   label: 'Filtro de aire',          emoji: '💨', intervalo_km: 15000, intervalo_dias: 365  },
  { key: 'pastillas',     label: 'Pastillas de freno',      emoji: '🔴', intervalo_km: 30000, intervalo_dias: null },
  { key: 'cauchos',       label: 'Cauchos / Neumáticos',    emoji: '⚫', intervalo_km: 40000, intervalo_dias: 1460 },
  { key: 'liquido_frenos',label: 'Líquido de frenos',       emoji: '🔵', intervalo_km: null,  intervalo_dias: 730  },
  { key: 'bujias',        label: 'Bujías',                  emoji: '⚡', intervalo_km: 20000, intervalo_dias: null },
  { key: 'correa',        label: 'Correa de distribución',  emoji: '⚙️', intervalo_km: 60000, intervalo_dias: 1825 },
  { key: 'refrigerante',  label: 'Líquido refrigerante',    emoji: '🌡️', intervalo_km: null,  intervalo_dias: 730  },
];

/**
 * Calcula el estado de un ítem de mantenimiento.
 * Retorna: { estado: 'ok'|'proximo'|'vencido', porcentaje, faltan_km, faltan_dias, etiqueta }
 */
export function calcularEstadoItem(item, registro, kmActual) {
  const { intervalo_km, intervalo_dias } = item;
  const ultimoKm   = registro?.ultimo_km   ? Number(registro.ultimo_km)   : null;
  const ultimaFecha = registro?.ultima_fecha
    ? (registro.ultima_fecha?.toDate?.() ?? new Date(registro.ultima_fecha))
    : null;

  let porcentaje = 0;
  let faltan_km  = null;
  let faltan_dias = null;

  if (intervalo_km && ultimoKm != null && kmActual != null) {
    const usado = kmActual - ultimoKm;
    const pct   = (usado / intervalo_km) * 100;
    faltan_km   = intervalo_km - usado;
    porcentaje  = Math.max(porcentaje, pct);
  }
  if (intervalo_dias && ultimaFecha) {
    const diasUsados = Math.floor((Date.now() - ultimaFecha.getTime()) / 86400000);
    const pct        = (diasUsados / intervalo_dias) * 100;
    faltan_dias      = intervalo_dias - diasUsados;
    porcentaje       = Math.max(porcentaje, pct);
  }

  const estado = porcentaje === 0 && !ultimoKm && !ultimaFecha
    ? 'sin_datos'
    : porcentaje >= 100  ? 'vencido'
    : porcentaje >= 80   ? 'proximo'
    : 'ok';

  return { estado, porcentaje: Math.min(porcentaje, 150), faltan_km, faltan_dias };
}

/** Guarda en Firestore que se realizó un servicio de mantenimiento ahora. */
export async function registrarServicioMantenimiento(vehiculoId, itemKey, kmActual) {
  await firestore()
    .collection('vehiculos')
    .doc(vehiculoId)
    .set(
      {
        mantenimientos: {
          [itemKey]: {
            ultimo_km:    kmActual ?? 0,
            ultima_fecha: firestore.FieldValue.serverTimestamp(),
          },
        },
      },
      { merge: true }
    );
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
