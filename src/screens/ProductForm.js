import React, { useState, useContext, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { ProductContext } from '../context/ProductContext';

export default function ProductForm({ route, navigation }) {
  const { saveProduct, updateProduct, deleteProduct } = useContext(ProductContext);
  
  // Extraemos el producto de forma segura (si no existe, es null)
  const editingProduct = route?.params?.product || null;

  const [form, setForm] = useState({
    nombre: '', categoria: '', cantidad: '0', stockMinimo: '5',
    precioCompra: '0', precioVenta: '0', fechaCaducidad: ''
  });

  useEffect(() => {
    if (editingProduct) {
      setForm(editingProduct);
      navigation.setOptions({ title: 'Editar Producto' });
    } else {
      navigation.setOptions({ title: 'Nuevo Producto' });
    }
  }, [editingProduct]);

  const handleSave = () => {
    // Si estamos editando y el producto tiene un ID válido, actualiza
    if (editingProduct && editingProduct.id) {
      updateProduct(form);
    } else {
      // Si no hay producto, crea uno nuevo
      saveProduct(form);
    }
    navigation.goBack();
  };

  const handleDelete = () => {
    // Protegemos la lectura del ID al eliminar
    if (editingProduct && editingProduct.id) {
      deleteProduct(editingProduct.id);
    }
    navigation.goBack();
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.label}>Nombre *</Text>
      <TextInput style={styles.input} value={form.nombre} onChangeText={(text) => setForm({...form, nombre: text})} placeholder="Ej: Leche Entera 1L" />

      <Text style={styles.label}>Categoría</Text>
      <TextInput style={styles.input} value={form.categoria} onChangeText={(text) => setForm({...form, categoria: text})} placeholder="Ej: Lácteos" />

      <View style={styles.row}>
        <View style={{flex: 1, marginRight: 10}}>
          <Text style={styles.label}>Cantidad Actual</Text>
          <TextInput style={styles.input} keyboardType="numeric" value={form.cantidad.toString()} onChangeText={(text) => setForm({...form, cantidad: text})} />
        </View>
        <View style={{flex: 1}}>
          <Text style={styles.label}>Stock Mínimo</Text>
          <TextInput style={styles.input} keyboardType="numeric" value={form.stockMinimo.toString()} onChangeText={(text) => setForm({...form, stockMinimo: text})} />
        </View>
      </View>

      <View style={styles.row}>
        <View style={{flex: 1, marginRight: 10}}>
          <Text style={styles.label}>Precio de Compra ($)</Text>
          <TextInput style={styles.input} keyboardType="numeric" value={form.precioCompra.toString()} onChangeText={(text) => setForm({...form, precioCompra: text})} />
        </View>
        <View style={{flex: 1}}>
          <Text style={styles.label}>Precio de Venta ($)</Text>
          <TextInput style={styles.input} keyboardType="numeric" value={form.precioVenta.toString()} onChangeText={(text) => setForm({...form, precioVenta: text})} />
        </View>
      </View>

      <Text style={styles.label}>Fecha de Caducidad (YYYY-MM-DD)</Text>
      <TextInput style={styles.input} value={form.fechaCaducidad} onChangeText={(text) => setForm({...form, fechaCaducidad: text})} placeholder="Ej: 2026-12-31" />

      <TouchableOpacity style={styles.btnSave} onPress={handleSave}>
        <Text style={styles.btnText}>Guardar Producto</Text>
      </TouchableOpacity>

      {/* Solo mostramos el botón de eliminar si el producto ya existía y tiene ID */}
      {editingProduct && editingProduct.id && (
        <TouchableOpacity style={styles.btnDelete} onPress={handleDelete}>
          <Text style={styles.btnText}>Eliminar Producto</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity style={styles.btnCancel} onPress={() => navigation.goBack()}>
        <Text style={styles.btnCancelText}>Cancelar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#f4f6f9' },
  label: { fontSize: 14, color: '#333', marginBottom: 5, marginTop: 10 },
  input: { backgroundColor: 'white', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#ddd' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  btnSave: { backgroundColor: '#28a745', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 25 },
  btnDelete: { backgroundColor: '#dc3545', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  btnCancel: { padding: 15, alignItems: 'center', marginTop: 10 },
  btnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  btnCancelText: { color: '#6c757d', fontWeight: 'bold', fontSize: 16 }
});