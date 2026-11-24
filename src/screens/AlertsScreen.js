import React, { useContext } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { ProductContext } from '../context/ProductContext';

export default function AlertsScreen() {
  const { products } = useContext(ProductContext);

  // 1. Filtramos datos corruptos antes de hacer los cálculos
  const validProducts = products.filter(p => p != null);

  const lowStock = validProducts.filter(p => p.cantidad && parseInt(p.cantidad) <= parseInt(p.stockMinimo) && parseInt(p.cantidad) > 0);
  const outOfStock = validProducts.filter(p => p.cantidad && parseInt(p.cantidad) === 0);

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Stock Bajo ({lowStock.length})</Text>
      <FlatList
        data={lowStock}
        // 2. Protegemos el keyExtractor
        keyExtractor={(item, index) => item && item.id ? item.id.toString() : index.toString()}
        renderItem={({ item }) => {
          if (!item) return null; // 3. Protegemos el renderizado
          return (
            <View style={styles.card}>
              <Text style={styles.productName}>{item.nombre}</Text>
              <Text style={styles.warningText}>Quedan: {item.cantidad} uds (Mínimo: {item.stockMinimo})</Text>
            </View>
          );
        }}
      />

      <Text style={styles.header}>Agotados ({outOfStock.length})</Text>
      <FlatList
        data={outOfStock}
        // 2. Protegemos el keyExtractor
        keyExtractor={(item, index) => item && item.id ? item.id.toString() : index.toString()}
        renderItem={({ item }) => {
          if (!item) return null; // 3. Protegemos el renderizado
          return (
            <View style={styles.card}>
              <Text style={styles.productName}>{item.nombre}</Text>
              <Text style={styles.dangerText}>Sin stock</Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f4f6f9' },
  header: { fontSize: 18, fontWeight: 'bold', marginBottom: 10, marginTop: 10, color: '#333' },
  card: { backgroundColor: 'white', padding: 15, borderRadius: 8, marginBottom: 10, elevation: 1 },
  productName: { fontSize: 16, fontWeight: 'bold' },
  warningText: { color: '#856404', marginTop: 5 },
  dangerText: { color: '#dc3545', marginTop: 5 }
});