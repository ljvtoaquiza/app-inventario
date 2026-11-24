import React, { useContext } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput } from 'react-native';
import { ProductContext } from '../context/ProductContext';

export default function InventoryScreen({ navigation }) {
  const { products } = useContext(ProductContext);

  // Protegemos los cálculos por si la lista está vacía o hay datos corruptos
  const validProducts = products.filter(p => p != null);
  const total = validProducts.length;
  const outOfStock = validProducts.filter(p => p.cantidad && parseInt(p.cantidad) === 0).length;

  const renderItem = ({ item }) => {
    if (!item) return null; // Si el item es undefined, no dibuja nada
    return (
      <TouchableOpacity 
        style={styles.card}
        onPress={() => navigation.navigate('ProductForm', { product: item })}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.productName}>{item.nombre}</Text>
          <View style={styles.stockBadge}>
            <Text style={styles.stockText}>{item.cantidad} uds</Text>
          </View>
        </View>
        <Text style={styles.productDetails}>{item.categoria} • Venta: ${item.precioVenta}</Text>
        <Text style={styles.productExpiry}>Vence: {item.fechaCaducidad}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.statsContainer}>
        <View style={[styles.statBox, {borderLeftColor: 'blue', borderLeftWidth: 4}]}>
          <Text style={styles.statLabel}>TOTAL</Text>
          <Text style={[styles.statValue, {color: 'blue'}]}>{total}</Text>
        </View>
        <View style={[styles.statBox, {borderLeftColor: 'red', borderLeftWidth: 4}]}>
          <Text style={styles.statLabel}>AGOTADOS</Text>
          <Text style={[styles.statValue, {color: 'red'}]}>{outOfStock}</Text>
        </View>
      </View>

      <TextInput style={styles.searchInput} placeholder="Buscar producto por nombre..." />
      
      <TouchableOpacity 
        style={styles.addButton}
        onPress={() => navigation.navigate('ProductForm')}
      >
        <Text style={styles.addButtonText}>+ Agregar Producto</Text>
      </TouchableOpacity>

      <FlatList
        data={validProducts}
        renderItem={renderItem}
        keyExtractor={(item, index) => item && item.id ? item.id.toString() : index.toString()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f4f6f9' },
  statsContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  statBox: { flex: 1, backgroundColor: 'white', padding: 15, marginHorizontal: 5, borderRadius: 8, elevation: 2 },
  statLabel: { fontSize: 12, color: 'gray' },
  statValue: { fontSize: 20, fontWeight: 'bold' },
  searchInput: { backgroundColor: 'white', padding: 12, borderRadius: 8, marginBottom: 15, borderWidth: 1, borderColor: '#ddd' },
  addButton: { backgroundColor: '#3b5998', padding: 15, borderRadius: 8, alignItems: 'center', marginBottom: 15 },
  addButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  card: { backgroundColor: 'white', padding: 15, borderRadius: 8, marginBottom: 10, elevation: 1 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  productName: { fontSize: 16, fontWeight: 'bold' },
  stockBadge: { backgroundColor: '#d4edda', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  stockText: { color: '#155724', fontWeight: 'bold', fontSize: 12 },
  productDetails: { color: 'gray', marginTop: 5 },
  productExpiry: { color: '#856404', marginTop: 5, fontSize: 12 }
});