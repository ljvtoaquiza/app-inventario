import { CameraView, useCameraPermissions } from 'expo-camera';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { supabase } from '../supabaseClient';

const PAGE_SIZE = 20;
const UMBRAL_SACUDIDA = 1.85;
const COOLDOWN_SACUDIDA_MS = 2000;

export default function InventarioScreen() {
  const [productos, setProductos] = useState([]);
  const [categoriasDisponibles, setCategoriasDisponibles] = useState(['Todas']);
  const [cargando, setCargando] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [hayMas, setHayMas] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [avisoSacudida, setAvisoSacudida] = useState('');

  // Estados del escáner de código de barras
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [scannerVisible, setScannerVisible] = useState(false);
  const [modoScanner, setModoScanner] = useState('formulario');
  const [escaneado, setEscaneado] = useState(false);

  // Estado para edición
  const [productoEditando, setProductoEditando] = useState(null);

  // Estados de búsqueda (retraso 0,4 s) y filtro por categoría
  const [busqueda, setBusqueda] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [esperandoRetraso, setEsperandoRetraso] = useState(false);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState('Todas');

  // Campos del formulario
  const [codigoBarras, setCodigoBarras] = useState('');
  const [errorCodigo, setErrorCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [errorNombre, setErrorNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [stockMinimo, setStockMinimo] = useState('');
  const [precioCompra, setPrecioCompra] = useState('');
  const [precioVenta, setPrecioVenta] = useState('');
  const [fechaCaducidad, setFechaCaducidad] = useState('');

  const ultimaSacudidaRef = useRef(0);
  const recargarRef = useRef(null);

  // Cargar categorías únicas desde Supabase
  const cargarCategorias = async () => {
    const { data, error } = await supabase.from('productos').select('categoria');
    if (!error && data) {
      const unicas = Array.from(
        new Set(
          data
            .map((item) => (item.categoria || 'General').trim())
            .filter((cat) => cat.length > 0)
        )
      );
      setCategoriasDisponibles(['Todas', ...unicas]);
    }
  };

  // Cargar productos paginados (20 por página)
  const cargarProductos = async (paginaDestino = 0, reiniciar = false) => {
    if (reiniciar) {
      setCargando(true);
    } else {
      setCargandoMas(true);
    }

    const desde = paginaDestino * PAGE_SIZE;
    const hasta = desde + PAGE_SIZE - 1;

    let query = supabase
      .from('productos')
      .select('*')
      .order('id', { ascending: false })
      .range(desde, hasta);

    if (categoriaSeleccionada !== 'Todas') {
      query = query.ilike('categoria', categoriaSeleccionada);
    }

    const termino = busquedaDebounced.trim();
    if (termino !== '') {
      query = query.or(
        `nombre.ilike.%${termino}%,categoria.ilike.%${termino}%,codigo_barras.ilike.%${termino}%`
      );
    }

    const { data, error } = await query;

    if (error) {
      Alert.alert('Error al cargar', error.message);
    } else {
      const lista = data || [];
      setHayMas(lista.length === PAGE_SIZE);
      setPagina(paginaDestino);

      if (reiniciar) {
        setProductos(lista);
      } else {
        setProductos((prev) => {
          const idsExistentes = new Set(prev.map((p) => p.id));
          const nuevos = lista.filter((p) => !idsExistentes.has(p.id));
          return [...prev, ...nuevos];
        });
      }
    }

    setCargando(false);
    setCargandoMas(false);
  };

  // Mantener referencia actualizada de recarga para el acelerómetro
  useEffect(() => {
    recargarRef.current = () => {
      cargarCategorias();
      cargarProductos(0, true);
    };
  });

  // Detector de sacudida: vibra y recarga la lista
  useEffect(() => {
    Accelerometer.setUpdateInterval(100);

    const suscripcion = Accelerometer.addListener(({ x, y, z }) => {
      if (modalVisible || scannerVisible) return;

      const fuerzaTotal = Math.sqrt(x * x + y * y + z * z);
      const ahora = Date.now();

      if (
        fuerzaTotal > UMBRAL_SACUDIDA &&
        ahora - ultimaSacudidaRef.current > COOLDOWN_SACUDIDA_MS
      ) {
        ultimaSacudidaRef.current = ahora;
        Vibration.vibrate(300);
        setAvisoSacudida('Recargando inventario...');
        if (recargarRef.current) {
          recargarRef.current();
        }
        setTimeout(() => setAvisoSacudida(''), 2000);
      }
    });

    return () => suscripcion.remove();
  }, [modalVisible, scannerVisible]);

  // Debounce de 0,4 s al escribir en el buscador
  useEffect(() => {
    if (busqueda === busquedaDebounced) {
      setEsperandoRetraso(false);
      return;
    }

    setEsperandoRetraso(true);
    const temporizador = setTimeout(() => {
      setBusquedaDebounced(busqueda);
      setEsperandoRetraso(false);
    }, 400);

    return () => clearTimeout(temporizador);
  }, [busqueda]);

  // Reiniciar a página 0 cada vez que cambia el filtro o el texto buscado
  useEffect(() => {
    cargarCategorias();
    cargarProductos(0, true);
  }, [busquedaDebounced, categoriaSeleccionada]);

  // Cargar página siguiente al llegar al final de la lista
  const cargarSiguientePagina = () => {
    if (!cargando && !cargandoMas && hayMas) {
      cargarProductos(pagina + 1, false);
    }
  };

  // Abrir cámara para escanear código de barras
  const abrirScanner = async (modo) => {
    if (!cameraPermission?.granted) {
      const permiso = await requestCameraPermission();
      if (!permiso.granted) {
        Alert.alert(
          'Permiso denegado',
          'Activa el permiso de cámara para escanear códigos de barras.'
        );
        return;
      }
    }

    setModoScanner(modo);
    setEscaneado(false);
    setScannerVisible(true);
  };

  // Capturar lectura del código de barras
  const handleBarCodeScanned = ({ data }) => {
    if (escaneado) return;
    setEscaneado(true);
    Vibration.vibrate(250);
    setScannerVisible(false);

    if (modoScanner === 'buscar') {
      setBusqueda(data);
      setBusquedaDebounced(data);
    } else {
      setCodigoBarras(data);
      setErrorCodigo('');
    }
  };

  const limpiarFormulario = () => {
    setProductoEditando(null);
    setCodigoBarras('');
    setErrorCodigo('');
    setNombre('');
    setErrorNombre('');
    setCategoria('');
    setCantidad('');
    setStockMinimo('');
    setPrecioCompra('');
    setPrecioVenta('');
    setFechaCaducidad('');
  };

  const abrirModalNuevo = () => {
    limpiarFormulario();
    setModalVisible(true);
  };

  const abrirModalEditar = (item) => {
    setProductoEditando(item);
    setCodigoBarras(item.codigo_barras || '');
    setErrorCodigo('');
    setErrorNombre('');
    setNombre(item.nombre || '');
    setCategoria(item.categoria || '');
    setCantidad(String(item.cantidad ?? ''));
    setStockMinimo(String(item.stockMinimo ?? ''));
    setPrecioCompra(String(item.precioCompra ?? ''));
    setPrecioVenta(String(item.precioVenta ?? ''));
    setFechaCaducidad(item.fechaCaducidad || '');
    setModalVisible(true);
  };

  const guardarProducto = async () => {
    setErrorNombre('');
    setErrorCodigo('');

    if (!nombre.trim()) {
      setErrorNombre('El nombre es obligatorio');
      return;
    }

    if (!cantidad.trim()) {
      return Alert.alert('Campo requerido', 'Ingresa la cantidad del producto.');
    }

    const datosProducto = {
      codigo_barras: codigoBarras.trim() || null,
      nombre: nombre.trim(),
      categoria: categoria.trim() || 'General',
      cantidad: cantidad.trim(),
      stockMinimo: stockMinimo.trim() || '0',
      precioCompra: precioCompra.trim() || '0',
      precioVenta: precioVenta.trim() || '0',
      fechaCaducidad: fechaCaducidad.trim() || 'N/A',
    };

    let respuesta;
    if (productoEditando) {
      respuesta = await supabase
        .from('productos')
        .update(datosProducto)
        .eq('id', productoEditando.id);
    } else {
      respuesta = await supabase.from('productos').insert([datosProducto]);
    }

    const { error, status } = respuesta;

    if (error) {
      if (
        status === 409 ||
        error.code === '23505' ||
        error.message?.toLowerCase().includes('duplicate') ||
        error.message?.toLowerCase().includes('unique')
      ) {
        if (error.message?.toLowerCase().includes('codigo_barras')) {
          setErrorCodigo('Error 409: Código ya registrado');
        } else {
          setErrorNombre('Error 409: Nombre ya registrado');
        }
        return;
      }

      Alert.alert('Error al guardar', error.message);
      return;
    }

    limpiarFormulario();
    setModalVisible(false);
    cargarCategorias();
    cargarProductos(0, true);
  };

  const eliminarProducto = (id) => {
    Alert.alert('Eliminar', '¿Deseas eliminar este producto?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('productos').delete().eq('id', id);
          if (error) Alert.alert('Error', error.message);
          else {
            cargarCategorias();
            cargarProductos(0, true);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.titulo}>Inventario de Productos</Text>
        <TouchableOpacity style={styles.btnAgregar} onPress={abrirModalNuevo}>
          <Text style={styles.btnText}>+ Nuevo</Text>
        </TouchableOpacity>
      </View>

      {avisoSacudida !== '' && (
        <View style={styles.shakeBanner}>
          <Text style={styles.shakeBannerText}>{avisoSacudida}</Text>
        </View>
      )}

      {/* Barra de búsqueda + Botón Escanear código de barras */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar nombre, categoría o código..."
            placeholderTextColor="#64748b"
            value={busqueda}
            onChangeText={setBusqueda}
          />
          {esperandoRetraso && (
            <ActivityIndicator size="small" color="#1E466E" style={{ marginRight: 8 }} />
          )}
          {busqueda.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setBusqueda('');
                setBusquedaDebounced('');
              }}
              style={styles.clearBtn}
            >
              <Text style={styles.clearBtnText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={styles.btnScanSearch}
          onPress={() => abrirScanner('buscar')}
        >
          <Text style={styles.btnText}>Escanear</Text>
        </TouchableOpacity>
      </View>

      {/* Filtro horizontal por categoría */}
      <View style={styles.categoriasWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {categoriasDisponibles.map((cat) => {
            const seleccionada = cat === categoriaSeleccionada;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.chip, seleccionada && styles.chipActivo]}
                onPress={() => setCategoriaSeleccionada(cat)}
              >
                <Text style={[styles.chipText, seleccionada && styles.chipTextActivo]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Lista paginada */}
      {cargando ? (
        <ActivityIndicator size="large" color="#1E466E" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={productos}
          keyExtractor={(item) => String(item.id)}
          onEndReached={cargarSiguientePagina}
          onEndReachedThreshold={0.3}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No hay productos registrados.</Text>
          }
          ListFooterComponent={
            cargandoMas ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color="#1E466E" />
                <Text style={styles.footerText}>Cargando siguiente página...</Text>
              </View>
            ) : !hayMas && productos.length > 0 ? (
              <Text style={styles.footerEndText}>
                Mostrando todos los productos ({productos.length})
              </Text>
            ) : null
          }
          renderItem={({ item }) => {
            const bajoStock = Number(item.cantidad) <= Number(item.stockMinimo);
            return (
              <View style={[styles.card, bajoStock && styles.cardAlerta]}>
                <View style={styles.cardHeader}>
                  <Text style={styles.prodNombre}>{item.nombre}</Text>
                  <View style={styles.cardActions}>
                    <TouchableOpacity onPress={() => abrirModalEditar(item)}>
                      <Text style={styles.editText}>Editar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => eliminarProducto(item.id)}>
                      <Text style={styles.deleteText}>Eliminar</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                {item.codigo_barras ? (
                  <Text style={styles.prodCodigo}>Código: {item.codigo_barras}</Text>
                ) : null}
                <Text style={styles.prodInfo}>Categoría: {item.categoria}</Text>
                <Text style={styles.prodInfo}>
                  Stock: {item.cantidad} (Mín: {item.stockMinimo})
                </Text>
                <Text style={styles.prodInfo}>
                  Compra: ${item.precioCompra} | Venta: ${item.precioVenta}
                </Text>
                <Text style={styles.prodInfo}>Caducidad: {item.fechaCaducidad}</Text>
              </View>
            );
          }}
        />
      )}

      {/* Modal para crear o editar producto */}
      <Modal visible={modalVisible} animationType="slide">
        <ScrollView contentContainerStyle={styles.modalContainer} keyboardShouldPersistTaps="handled">
          <Text style={styles.titulo}>
            {productoEditando ? 'Editar Producto' : 'Nuevo Producto'}
          </Text>

          <View style={styles.labelRow}>
            <Text style={styles.label}>Código de barras</Text>
            {errorCodigo !== '' && (
              <Text style={styles.errorInline}>{errorCodigo}</Text>
            )}
          </View>
          <View style={styles.barcodeInputRow}>
            <TextInput
              style={[
                styles.input,
                { flex: 1 },
                errorCodigo !== '' && styles.inputError,
              ]}
              placeholder="Escanea o escribe el código"
              value={codigoBarras}
              onChangeText={(texto) => {
                setCodigoBarras(texto);
                if (errorCodigo) setErrorCodigo('');
              }}
            />
            <TouchableOpacity
              style={styles.btnScanForm}
              onPress={() => abrirScanner('formulario')}
            >
              <Text style={styles.btnText}>Escanear</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.labelRow}>
            <Text style={styles.label}>Nombre del producto</Text>
            {errorNombre !== '' && (
              <Text style={styles.errorInline}>{errorNombre}</Text>
            )}
          </View>
          <TextInput
            style={[styles.input, errorNombre !== '' && styles.inputError]}
            placeholder="Ej. Arroz 1kg"
            value={nombre}
            onChangeText={(texto) => {
              setNombre(texto);
              if (errorNombre) setErrorNombre('');
            }}
          />

          <Text style={styles.label}>Categoría</Text>
          <TextInput style={styles.input} placeholder="Ej. Granos" value={categoria} onChangeText={setCategoria} />

          <Text style={styles.label}>Cantidad</Text>
          <TextInput style={styles.input} placeholder="Ej. 20" keyboardType="numeric" value={cantidad} onChangeText={setCantidad} />

          <Text style={styles.label}>Stock mínimo</Text>
          <TextInput style={styles.input} placeholder="Ej. 5" keyboardType="numeric" value={stockMinimo} onChangeText={setStockMinimo} />

          <Text style={styles.label}>Precio compra</Text>
          <TextInput style={styles.input} placeholder="Ej. 1.20" keyboardType="numeric" value={precioCompra} onChangeText={setPrecioCompra} />

          <Text style={styles.label}>Precio venta</Text>
          <TextInput style={styles.input} placeholder="Ej. 1.50" keyboardType="numeric" value={precioVenta} onChangeText={setPrecioVenta} />

          <Text style={styles.label}>Fecha caducidad (o N/A)</Text>
          <TextInput style={styles.input} placeholder="Ej. 2026-12-31" value={fechaCaducidad} onChangeText={setFechaCaducidad} />

          <View style={styles.modalRow}>
            <TouchableOpacity
              style={[styles.btnAgregar, { backgroundColor: '#64748b', flex: 1 }]}
              onPress={() => {
                limpiarFormulario();
                setModalVisible(false);
              }}
            >
              <Text style={styles.btnText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btnAgregar, { flex: 1 }]} onPress={guardarProducto}>
              <Text style={styles.btnText}>
                {productoEditando ? 'Actualizar' : 'Guardar'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Modal>

      {/* Modal de Cámara para Escaneo de Código de Barras */}
      <Modal visible={scannerVisible} animationType="fade">
        <View style={styles.scannerContainer}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            facing="back"
            onBarcodeScanned={escaneado ? undefined : handleBarCodeScanned}
            barcodeScannerSettings={{
              barcodeTypes: [
                'ean13',
                'ean8',
                'upc_a',
                'upc_e',
                'code128',
                'code39',
                'qr',
              ],
            }}
          />

          <View style={styles.scannerOverlay}>
            <Text style={styles.scannerTitle}>Apunta al código de barras</Text>
            <View style={styles.scannerFrame} />
            <TouchableOpacity
              style={styles.btnCancelScanner}
              onPress={() => setScannerVisible(false)}
            >
              <Text style={styles.btnText}>Cancelar escaneo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f4f6f8' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  titulo: { fontSize: 20, fontWeight: 'bold', color: '#0f172a' },
  btnAgregar: { backgroundColor: '#1E466E', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  shakeBanner: {
    backgroundColor: '#dcfce7',
    borderLeftWidth: 4,
    borderLeftColor: '#16a34a',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginBottom: 8,
  },
  shakeBannerText: {
    color: '#166534',
    fontWeight: 'bold',
    fontSize: 13,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: '#0f172a' },
  btnScanSearch: {
    backgroundColor: '#0f766e',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  clearBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  clearBtnText: { fontSize: 16, color: '#64748b', fontWeight: 'bold' },
  categoriasWrapper: { marginBottom: 12, height: 38 },
  chip: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
    justifyContent: 'center',
  },
  chipActivo: { backgroundColor: '#1E466E' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  chipTextActivo: { color: '#ffffff' },
  emptyText: { textAlign: 'center', marginTop: 40, color: '#64748b' },
  footerLoader: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, gap: 8 },
  footerText: { color: '#1E466E', fontWeight: '600', fontSize: 13 },
  footerEndText: { textAlign: 'center', color: '#64748b', fontSize: 12, paddingVertical: 14 },
  card: { backgroundColor: '#fff', padding: 14, borderRadius: 10, marginBottom: 10, elevation: 2 },
  cardAlerta: { borderLeftWidth: 4, borderLeftColor: '#dc2626' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  prodNombre: { fontSize: 17, fontWeight: 'bold', color: '#0f172a', flex: 1, paddingRight: 8 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  editText: { color: '#1E466E', fontWeight: 'bold', fontSize: 14 },
  deleteText: { color: '#dc2626', fontWeight: 'bold', fontSize: 14 },
  prodCodigo: { fontSize: 13, fontWeight: '700', color: '#0f766e', marginBottom: 2 },
  prodInfo: { fontSize: 14, color: '#334155', marginTop: 2 },
  modalContainer: { padding: 24, paddingTop: 45, paddingBottom: 50 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 4,
    gap: 8,
  },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginTop: 10, marginBottom: 4 },
  errorInline: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  barcodeInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnScanForm: {
    backgroundColor: '#0f766e',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    backgroundColor: '#f8fafc',
  },
  inputError: { borderColor: '#dc2626', borderWidth: 1.5, backgroundColor: '#fef2f2' },
  modalRow: { flexDirection: 'row', gap: 10, marginTop: 22 },
  scannerContainer: { flex: 1, backgroundColor: '#000' },
  scannerOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 60,
    paddingBottom: Platform.OS === 'android' ? 60 : 40,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  scannerTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  scannerFrame: {
    width: 270,
    height: 170,
    borderWidth: 3,
    borderColor: '#10b981',
    borderRadius: 14,
    backgroundColor: 'transparent',
  },
  btnCancelScanner: {
    backgroundColor: '#dc2626',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 10,
  },
});