import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { LoginScreen } from '../screens/LoginScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { RouteHistoryScreen } from '../screens/RouteHistoryScreen';
import { RepostajesScreen } from '../screens/RepostajesScreen';
import { ChatbotScreen } from '../screens/ChatbotScreen';
import { EmergencyContactScreen } from '../screens/EmergencyContactScreen';
import { AlertHistoryScreen } from '../screens/AlertHistoryScreen';
import { ReportesScreen } from '../screens/ReportesScreen';
import { MantenimientoScreen } from '../screens/MantenimientoScreen';
import { colors } from '../theme';

const Stack = createNativeStackNavigator();

export function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{
          headerStyle: { backgroundColor: colors.primaryDark },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700', fontSize: 17 },
          headerShadowVisible: true,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Dashboard"
          component={DashboardScreen}
          options={{ title: 'Monitoreo en vivo', headerBackVisible: false }}
        />
        <Stack.Screen
          name="RouteHistory"
          component={RouteHistoryScreen}
          options={{ title: 'Historial de recorridos' }}
        />
        <Stack.Screen
          name="Repostajes"
          component={RepostajesScreen}
          options={{ title: 'Combustible y gastos' }}
        />
        <Stack.Screen
          name="Chatbot"
          component={ChatbotScreen}
          options={{
            title: 'VehiBot — Asistente',
            headerStyle: { backgroundColor: colors.primaryDark },
          }}
        />
        <Stack.Screen
          name="EmergencyContact"
          component={EmergencyContactScreen}
          options={{
            title: 'Contacto de emergencia',
            headerStyle: { backgroundColor: '#B91C1C' },
          }}
        />
        <Stack.Screen
          name="AlertHistory"
          component={AlertHistoryScreen}
          options={{ title: 'Historial de alertas' }}
        />
        <Stack.Screen
          name="Reportes"
          component={ReportesScreen}
          options={{ title: 'Reporte del vehículo' }}
        />
        <Stack.Screen
          name="Mantenimiento"
          component={MantenimientoScreen}
          options={{ title: 'Mantenimiento preventivo', headerStyle: { backgroundColor: '#065F46' } }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
