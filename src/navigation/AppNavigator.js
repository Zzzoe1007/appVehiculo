import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { LoginScreen } from '../screens/LoginScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { RouteHistoryScreen } from '../screens/RouteHistoryScreen';
import { RepostajesScreen } from '../screens/RepostajesScreen';

const Stack = createNativeStackNavigator();

export function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Login">
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{ title: 'Ingresar' }}
        />
        <Stack.Screen
          name="Dashboard"
          component={DashboardScreen}
          options={{ title: 'Dashboard' }}
        />
        <Stack.Screen
          name="RouteHistory"
          component={RouteHistoryScreen}
          options={{ title: 'Historial' }}
        />
        <Stack.Screen
          name="Repostajes"
          component={RepostajesScreen}
          options={{ title: 'Gastos' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

