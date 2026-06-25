import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Voice from '@react-native-voice/voice';
import { colors, radius, shadow } from '../theme';

// Frases que activan el cortacircuito
const FRASES_CORTE = [
  'apagar vehículo',
  'apagar vehiculo',
  'cortar corriente',
  'apagar motor',
  'cortar motor',
  'apagar el vehículo',
  'apagar el vehiculo',
  'cortar la corriente',
];

// Verifica si el texto contiene alguna frase de corte
function detectarComando(texto) {
  const t = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const frases = FRASES_CORTE.map((f) =>
    f.normalize('NFD').replace(/[̀-ͯ]/g, '')
  );
  return frases.some((f) => t.includes(f));
}

/**
 * Botón de micrófono que escucha comandos de voz.
 * Al detectar "Apagar vehículo" / "Cortar corriente" llama a onComandoCorte().
 * El componente padre es responsable de ejecutar la biometría antes de actuar.
 */
export function VoiceCommandButton({ onComandoCorte, disabled }) {
  const [estado, setEstado]     = useState('idle'); // idle | escuchando | procesando | error
  const [parcial, setParcial]   = useState('');
  const pulseAnim               = useRef(new Animated.Value(1)).current;
  const pulseLoop               = useRef(null);

  useEffect(() => {
    Voice.onSpeechStart   = () => { setEstado('escuchando'); setParcial(''); };
    Voice.onSpeechEnd     = () => setEstado('procesando');
    Voice.onSpeechError   = () => { setEstado('error'); setTimeout(() => setEstado('idle'), 2000); };
    Voice.onSpeechPartialResults = (e) => {
      const texto = e.value?.[0] ?? '';
      setParcial(texto);
    };
    Voice.onSpeechResults = (e) => {
      const texto = e.value?.[0] ?? '';
      setParcial('');
      setEstado('idle');
      if (detectarComando(texto)) {
        onComandoCorte?.();
      }
    };

    return () => { Voice.destroy().then(Voice.removeAllListeners); };
  }, [onComandoCorte]);

  // Animación de pulso mientras escucha
  useEffect(() => {
    if (estado === 'escuchando') {
      pulseLoop.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.25, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1.00, duration: 600, useNativeDriver: true }),
        ])
      );
      pulseLoop.current.start();
    } else {
      pulseLoop.current?.stop();
      pulseAnim.setValue(1);
    }
  }, [estado]);

  const handlePress = async () => {
    if (estado === 'escuchando') {
      await Voice.stop();
      setEstado('idle');
      return;
    }
    try {
      await Voice.start('es-VE'); // español Venezuela
      setEstado('escuchando');
    } catch (e) {
      console.error('[Voz]', e);
      setEstado('error');
      setTimeout(() => setEstado('idle'), 2000);
    }
  };

  const color = {
    idle:        colors.primary,
    escuchando:  '#DC2626',
    procesando:  '#D97706',
    error:       '#6B7280',
  }[estado];

  const emoji = {
    idle:        '🎤',
    escuchando:  '🔴',
    procesando:  '⏳',
    error:       '⚠️',
  }[estado];

  const label = {
    idle:        'Comando de voz',
    escuchando:  'Escuchando…',
    procesando:  'Procesando…',
    error:       'Error de voz',
  }[estado];

  return (
    <View style={styles.wrapper}>
      <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
        <Pressable
          style={({ pressed }) => [
            styles.btn,
            { backgroundColor: color },
            pressed && styles.pressed,
            disabled && styles.disabledBtn,
          ]}
          onPress={handlePress}
          disabled={disabled || estado === 'procesando'}
        >
          <Text style={styles.emoji}>{emoji}</Text>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.sub}>
            {estado === 'escuchando' && parcial ? `"${parcial}"` : 'Di "Apagar vehículo"'}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  btn: {
    borderRadius: radius.lg,
    padding: 16,
    alignItems: 'center',
    ...shadow.md,
  },
  pressed:     { opacity: 0.80, transform: [{ scale: 0.97 }] },
  disabledBtn: { opacity: 0.45 },
  emoji:       { fontSize: 28, marginBottom: 6 },
  label:       { color: '#fff', fontWeight: '700', fontSize: 14 },
  sub:         { color: 'rgba(255,255,255,0.70)', fontSize: 11, marginTop: 2, textAlign: 'center' },
});
