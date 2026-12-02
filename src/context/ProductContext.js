import React, { createContext, useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';

export const ProductContext = createContext();

export const ProductProvider = ({ children }) => {
  const [products, setProducts] = useState([]);

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      const { data, error } = await supabase.from('productos').select('*');
      if (error) throw error;
      setProducts(data || []);
    } catch (e) {
      console.error("Error cargando productos de Supabase:", e.message);
    }
  };

  const saveProduct = async (product) => {
    try {
      const { data, error } = await supabase
        .from('productos')
        .insert([product])
        .select();

      if (error) throw error;
      if (data && data.length > 0) {
        setProducts([...products, data[0]]);
      }
    } catch (e) {
      console.error("Error guardando:", e.message);
    }
  };

  const updateProduct = async (updatedProduct) => {
    try {
      const { id, ...dataToUpdate } = updatedProduct;
      const { error } = await supabase
        .from('productos')
        .update(dataToUpdate)
        .eq('id', id);

      if (error) throw error;
      setProducts(products.map(p => p.id === id ? updatedProduct : p));
    } catch (e) {
      console.error("Error actualizando:", e.message);
    }
  };

  const deleteProduct = async (id) => {
    try {
      const { error } = await supabase
        .from('productos')
        .delete()
        .eq('id', id);

      if (error) throw error;
      setProducts(products.filter(p => p.id !== id));
    } catch (e) {
      console.error("Error eliminando:", e.message);
    }
  };

  return (
    <ProductContext.Provider value={{ products, saveProduct, updateProduct, deleteProduct, loadProducts }}>
      {children}
    </ProductContext.Provider>
  );
};