import React, { createContext, useState, useEffect } from 'react';
import { collection, getDocs, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig'; // Importamos tu conexión a Firebase

export const ProductContext = createContext();

export const ProductProvider = ({ children }) => {
  const [products, setProducts] = useState([]);
  const productsCollectionRef = collection(db, 'productos'); // "productos" es el nombre de tu tabla en la nube

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      const data = await getDocs(productsCollectionRef);
      const fetchedProducts = data.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id, // Firebase asigna un ID único automáticamente
      }));
      setProducts(fetchedProducts);
    } catch (e) {
      console.error("Error cargando productos de Firebase:", e);
    }
  };

  const saveProduct = async (product) => {
    try {
      const docRef = await addDoc(productsCollectionRef, product);
      setProducts([...products, { ...product, id: docRef.id }]);
    } catch (e) {
      console.error("Error guardando:", e);
    }
  };

  const updateProduct = async (updatedProduct) => {
    try {
      const productDoc = doc(db, 'productos', updatedProduct.id);
      // Eliminamos el ID del objeto para no duplicarlo en la base de datos
      const { id, ...dataToUpdate } = updatedProduct; 
      await updateDoc(productDoc, dataToUpdate);
      
      setProducts(products.map(p => p.id === updatedProduct.id ? updatedProduct : p));
    } catch (e) {
      console.error("Error actualizando:", e);
    }
  };

  const deleteProduct = async (id) => {
    try {
      const productDoc = doc(db, 'productos', id);
      await deleteDoc(productDoc);
      
      setProducts(products.filter(p => p.id !== id));
    } catch (e) {
      console.error("Error eliminando:", e);
    }
  };

  return (
    <ProductContext.Provider value={{ products, saveProduct, updateProduct, deleteProduct, loadProducts }}>
      {children}
    </ProductContext.Provider>
  );
};