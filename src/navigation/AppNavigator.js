import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';

import WelcomeScreen from '../screens/WelcomeScreen'; // <-- Importamos la bienvenida
import InventoryScreen from '../screens/InventoryScreen';
import AlertsScreen from '../screens/AlertsScreen';
import ProductForm from '../screens/ProductForm';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function TabNavigator() {
  return (
    <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: '#2f4f4f' }}>
      <Tab.Screen 
        name="Inventario" 
        component={InventoryScreen} 
        options={{ tabBarIcon: ({color}) => <Ionicons name="cube-outline" size={24} color={color} /> }} 
      />
      <Tab.Screen 
        name="Alertas" 
        component={AlertsScreen} 
        options={{ tabBarIcon: ({color}) => <Ionicons name="notifications-outline" size={24} color={color} /> }} 
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  return (
    <NavigationContainer>
      {/* initialRouteName fuerza a que "Welcome" sea la primera pantalla */}
      <Stack.Navigator initialRouteName="Welcome">
        <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Tabs" component={TabNavigator} options={{ headerShown: false }} />
        <Stack.Screen name="ProductForm" component={ProductForm} options={{ title: 'Producto' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}