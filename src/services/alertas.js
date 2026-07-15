import firestore from '@react-native-firebase/firestore';

export const TIPO_ALERTA = {
  SENAL_PERDIDA:    'senal_perdida',
  SENAL_RECUPERADA: 'senal_recuperada',
  BATERIA_CRITICA:  'bateria_critica',
  GEOCERCA_SALIDA:  'geocerca_salida',
  CORTE_MOTOR:      'corte_motor',
  MOTOR_RESTAURADO: 'motor_restaurado',
  FALLO_RELE:       'fallo_rele',
  ERROR_IA:         'error_ia',
  ERROR_SISTEMA:    'error_sistema',
};

export const ALERTA_META = {
  senal_perdida:    { emoji: '📡', label: 'Señal perdida',       color: '#DC2626', esError: false },
  senal_recuperada: { emoji: '📶', label: 'Señal recuperada',    color: '#059669', esError: false },
  bateria_critica:  { emoji: '🪫', label: 'Batería crítica',     color: '#D97706', esError: false },
  geocerca_salida:  { emoji: '📍', label: 'Salida de geocerca',  color: '#7C3AED', esError: false },
  corte_motor:      { emoji: '⚡', label: 'Motor cortado',       color: '#1D4ED8', esError: false },
  motor_restaurado: { emoji: '✅', label: 'Motor restaurado',    color: '#059669', esError: false },
  fallo_rele:       { emoji: '⚠️', label: 'Fallo de relé',       color: '#DC2626', esError: true  },
  error_ia:         { emoji: '🤖', label: 'Error del asistente', color: '#DC2626', esError: true  },
  error_sistema:    { emoji: '🔴', label: 'Error del sistema',   color: '#DC2626', esError: true  },
};

export async function registrarAlerta(vehiculoId, tipo, mensaje, datos = {}) {
  try {
    await firestore().collection('alertas').add({
      vehiculo_id: vehiculoId,
      tipo,
      mensaje,
      datos,
      timestamp: firestore.FieldValue.serverTimestamp(),
    });
  } catch (e) {
    console.warn('[Alertas] No se pudo registrar alerta:', e.message);
  }
}

export function listenAlertas(vehiculoId, onData, limit = 60) {
  return firestore()
    .collection('alertas')
    .where('vehiculo_id', '==', vehiculoId)
    .orderBy('timestamp', 'desc')
    .limit(limit)
    .onSnapshot(
      (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      console.error,
    );
}
