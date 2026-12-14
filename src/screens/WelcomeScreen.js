import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function WelcomeScreen({ navigation }) {
  return (
    <View style={styles.container}>
      {/* Ícono de cubo gigante como logo */}
      <Ionicons name="cube" size={120} color="#3b5998" />
      
      <Text style={styles.title}>Mi Inventario</Text>
      <Text style={styles.subtitle}>Gestiona tus productos y alertas fácilmente</Text>
      
      <TouchableOpacity 
        style={styles.button} 
        // Usamos "replace" en lugar de "navigate" para que el usuario no pueda 
        // regresar a la bienvenida usando el botón "Atrás" de su celular.
        onPress={() => navigation.replace('Tabs')}
      >
        <Text style={styles.buttonText}>Comenzar</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f4f6f9', padding: 20 },
  title: { fontSize: 36, fontWeight: 'bold', color: '#2f4f4f', marginTop: 20 },
  subtitle: { fontSize: 16, color: '#666', marginTop: 10, marginBottom: 50, textAlign: 'center' },
  button: { backgroundColor: '#3b5998', paddingVertical: 15, paddingHorizontal: 50, borderRadius: 30, elevation: 3 },
  buttonText: { color: 'white', fontSize: 18, fontWeight: 'bold' }
});