import React, { useState } from 'react';
import { Alert, Button, StyleSheet, Text, TextInput, View } from 'react-native';

import { LoadingSpinner } from '../components/LoadingSpinner';
import { findUsuarioByCedulaPassword } from '../services/firestore';

export function LoginScreen({ navigation }) {
  const [cedula, setCedula] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!cedula || !password) {
      Alert.alert('Faltan datos', 'Ingresa cédula y password.');
      return;
    }

    try {
      setLoading(true);
      const user = await findUsuarioByCedulaPassword({ cedula, password });
      if (!user) {
        Alert.alert('Usuario no encontrado', 'Cédula o password incorrectos.');
        return;
      }

      const vehiculoId = user.vehiculo_id;
      if (!vehiculoId) {
        Alert.alert(
          'Sin vehículo',
          'El usuario no tiene vehiculo_id asignado en Firestore.'
        );
        return;
      }

      navigation.replace('Dashboard', { vehiculoId, userId: user.id });
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'No se pudo iniciar sesión. Revisa tu conexión.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Vehículos</Text>
      <Text style={styles.subtitle}>Ingresa para ver tu telemetría</Text>

      <View style={styles.form}>
        <TextInput
          style={styles.input}
          value={cedula}
          onChangeText={setCedula}
          placeholder="Cédula"
          keyboardType="numeric"
        />
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          secureTextEntry
        />

        <Button title="Entrar" onPress={handleLogin} />
      </View>

      <Text style={styles.hint}>
        Prototipo: busca en Firestore `Usuarios` por (cedula, password) y lee
        `vehiculo_id`.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 24,
  },
  form: {
    gap: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  hint: {
    marginTop: 16,
    fontSize: 12,
    color: '#999',
  },
});

