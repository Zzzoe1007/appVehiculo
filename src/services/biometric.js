import * as LocalAuthentication from 'expo-local-authentication';

/**
 * Solicita autenticación biométrica (huella/rostro).
 * Si el dispositivo no tiene biometría enrollada, cae automáticamente
 * al PIN, patrón o contraseña nativa del sistema.
 *
 * @param {string} motivo  Texto que ve el usuario en el prompt
 * @returns {Promise<boolean>}  true = autenticado, false = cancelado/fallido
 */
export async function autenticarBiometria(motivo = 'Verifica tu identidad para continuar') {
  const tieneHardware  = await LocalAuthentication.hasHardwareAsync();
  const tieneEnrollado = await LocalAuthentication.isEnrolledAsync();

  const resultado = await LocalAuthentication.authenticateAsync({
    promptMessage:          motivo,
    fallbackLabel:          'Usar PIN del dispositivo',
    cancelLabel:            'Cancelar',
    disableDeviceFallback:  false,  // permite PIN/patrón si no hay huella
    requireConfirmation:    false,
  });

  return resultado.success === true;
}

/** Devuelve qué tipos de biometría tiene el dispositivo. */
export async function tipoBiometria() {
  const tipos = await LocalAuthentication.supportedAuthenticationTypesAsync();
  if (tipos.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'rostro';
  if (tipos.includes(LocalAuthentication.AuthenticationType.FINGERPRINT))        return 'huella';
  return 'pin';
}
