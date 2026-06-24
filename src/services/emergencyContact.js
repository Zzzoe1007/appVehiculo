import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@vehicontrol_emergency_contact';

/**
 * Guarda el contacto de emergencia localmente (AsyncStorage).
 * @param {{ name: string, phone: string }} contact
 */
export async function saveEmergencyContact(contact) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(contact));
}

/**
 * Recupera el contacto de emergencia guardado.
 * Retorna null si no existe.
 * @returns {Promise<{ name: string, phone: string } | null>}
 */
export async function loadEmergencyContact() {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Elimina el contacto de emergencia guardado. */
export async function clearEmergencyContact() {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
