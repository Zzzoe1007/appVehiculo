import firestore from '@react-native-firebase/firestore';

export async function findUsuarioByCedulaPassword({ cedula, password }) {
  const snap = await firestore()
    .collection('Usuarios')
    .where('cedula', '==', cedula)
    .where('password', '==', password)
    .limit(1)
    .get();

  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { id: doc.id, ...doc.data() };
}

const TS_FIELDS = ['timestamp', 'createdAt', 'fecha'];

function timestampMs(doc, field) {
  const f = doc[field];
  if (f?.toDate) return f.toDate().getTime();
  if (f?.seconds) return f.seconds * 1000;
  return null;
}

function docTimestampMs(doc) {
  for (const field of TS_FIELDS) {
    const ms = timestampMs(doc, field);
    if (ms != null) return { ms, field };
  }
  return null;
}

/** Sin índice compuesto: trae todo por vehiculo_id y filtra por día en memoria. */
async function fetchTelemetriaPointsByDateInMemory(vehiculoId, start, end) {
  const qs = await firestore()
    .collection('telemetria')
    .where('vehiculo_id', '==', vehiculoId)
    .get();

  const startMs = start.getTime();
  const endMs = end.getTime();

  return qs.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .map((doc) => {
      const ts = docTimestampMs(doc);
      return ts ? { ...doc, __tsMs: ts.ms, __tsField: ts.field } : null;
    })
    .filter((doc) => doc && doc.__tsMs >= startMs && doc.__tsMs <= endMs)
    .sort((a, b) => a.__tsMs - b.__tsMs);
}

async function queryLatestTelemetria(vehiculoId) {
  for (const field of TS_FIELDS) {
    try {
      const qs = await firestore()
        .collection('telemetria')
        .where('vehiculo_id', '==', vehiculoId)
        .orderBy(field, 'desc')
        .limit(1)
        .get();
      if (!qs.empty) {
        const doc = qs.docs[0];
        return { id: doc.id, ...doc.data() };
      }
    } catch (e) {
      // Falta índice o campo: probar siguiente
      console.warn(`telemetria orderBy(${field})`, e.message);
    }
  }
  const qs = await firestore()
    .collection('telemetria')
    .where('vehiculo_id', '==', vehiculoId)
    .limit(1)
    .get();
  if (qs.empty) return null;
  const doc = qs.docs[0];
  return { id: doc.id, ...doc.data() };
}

/** Escucha el punto más reciente de telemetría (marcador en vivo). */
export function listenTelemetriaByVehiculoId(vehiculoId, onData, onError) {
  let unsub = null;
  let activeField = null;

  const attach = (field) => {
    if (unsub) unsub();
    activeField = field;
    let q = firestore()
      .collection('telemetria')
      .where('vehiculo_id', '==', vehiculoId);

    if (field) {
      q = q.orderBy(field, 'desc').limit(1);
    } else {
      q = q.limit(1);
    }

    unsub = q.onSnapshot(
      (qs) => {
        if (qs.empty) {
          onData(null);
          return;
        }
        const doc = qs.docs[0];
        onData({ id: doc.id, ...doc.data() });
      },
      async (err) => {
        if (field && TS_FIELDS.indexOf(field) < TS_FIELDS.length - 1) {
          const next = TS_FIELDS[TS_FIELDS.indexOf(field) + 1];
          attach(next);
          return;
        }
        if (!field) {
          onError(err);
          return;
        }
        attach(null);
      }
    );
  };

  attach('timestamp');
  return () => {
    if (unsub) unsub();
  };
}

export async function fetchTelemetriaPointsByDate({
  vehiculoId,
  date,
  timestampField = 'timestamp',
}) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);

  const tryQuery = async (field) => {
    const qs = await firestore()
      .collection('telemetria')
      .where('vehiculo_id', '==', vehiculoId)
      .where(field, '>=', firestore.Timestamp.fromDate(start))
      .where(field, '<=', firestore.Timestamp.fromDate(end))
      .orderBy(field, 'asc')
      .get();
    return { field, qs };
  };

  for (const field of [timestampField, ...TS_FIELDS.filter((f) => f !== timestampField)]) {
    try {
      const res = await tryQuery(field);
      if (!res.qs.empty) {
        return res.qs.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          __tsField: res.field,
        }));
      }
    } catch (e) {
      console.warn(`historial ${field}`, e.message);
    }
  }

  // Fallback: misma estrategia que repostajes (evita índice vehiculo_id + timestamp).
  const fallback = await fetchTelemetriaPointsByDateInMemory(vehiculoId, start, end);
  if (fallback.length > 0) {
    console.warn('historial: usando filtro en memoria (crea índice compuesto para mejor rendimiento)');
  }
  return fallback;
}

/** Cortacorriente: actualiza motorEncendido en el doc de telemetria (LilyGO lee Firestore). */
export async function setMotorEncendido(telemetriaDocId, encendido) {
  await firestore()
    .collection('telemetria')
    .doc(telemetriaDocId)
    .update({ motorEncendido: !!encendido });
}
