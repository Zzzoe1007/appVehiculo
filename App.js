import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import firebase from '@react-native-firebase/app';

// Verificación de conexión a Firebase (usa la config nativa de google-services.json)
const projectId = firebase.app().options.projectId || '—';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>ExpoVehiculos</Text>
      <Text style={styles.subtitle}>Conectad0 a Firebase</Text>
      <Text style={styles.project}>Proyecto: {projectId}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#0a0',
    marginBottom: 4,
  },
  project: {
    fontSize: 12,
    color: '#666',
  },
});
