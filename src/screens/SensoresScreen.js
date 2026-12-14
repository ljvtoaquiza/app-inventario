import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Share,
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

export default function SensoresScreen({ usuario }) {
  const usuarioActual = usuario?.usuario || 'Invitado';

  // --- ESTADOS CREAR SITIO, GPS Y PAGINACIÓN ---
  const [nombreSitio, setNombreSitio] = useState('');
  const [errorNombre, setErrorNombre] = useState('');
  const [descripcionSitio, setDescripcionSitio] = useState('');
  const [latitud, setLatitud] = useState('');
  const [longitud, setLongitud] = useState('');
  const [obteniendoUbicacion, setObteniendoUbicacion] = useState(false);
  const [mensajeUbicacion, setMensajeUbicacion] = useState('');
  const [errorUbicacion, setErrorUbicacion] = useState(false);
  const [permisoBloqueado, setPermisoBloqueado] = useState(false);
  const [avisoSacudida, setAvisoSacudida] = useState('');

  const [sitios, setSitios] = useState([]);
  const [cargandoSitios, setCargandoSitios] = useState(true);
  const [cargandoMasSitios, setCargandoMasSitios] = useState(false);
  const [paginaSitios, setPaginaSitios] = useState(0);
  const [hayMasSitios, setHayMasSitios] = useState(true);

  // --- ESTADOS CÁMARA ---
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [fotoUri, setFotoUri] = useState(null);
  const [zoom, setZoom] = useState(0);
  const cameraRef = useRef(null);

  // --- ESTADOS MICRÓFONO (expo-audio) ---
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [grabando, setGrabando] = useState(false);
  const [audioUri, setAudioUri] = useState(null);

  const ultimaSacudidaRef = useRef(0);
  const recargarSitiosRef = useRef(null);

  // Cargar únicamente los sitios del usuario activo (20 por página)
  const cargarSitios = async (paginaDestino = 0, reiniciar = false) => {
    if (reiniciar) {
      setCargandoSitios(true);
    } else {
      setCargandoMasSitios(true);
    }

    const desde = paginaDestino * PAGE_SIZE;
    const hasta = desde + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from('sitios')
      .select('*')
      .eq('usuario', usuarioActual)
      .order('id', { ascending: false })
      .range(desde, hasta);

    if (!error && data) {
      setHayMasSitios(data.length === PAGE_SIZE);
      setPaginaSitios(paginaDestino);

      if (reiniciar) {
        setSitios(data);
      } else {
        setSitios((prev) => {
          const idsExistentes = new Set(prev.map((s) => s.id));
          const nuevos = data.filter((s) => !idsExistentes.has(s.id));
          return [...prev, ...nuevos];
        });
      }
    }

    setCargandoSitios(false);
    setCargandoMasSitios(false);
  };

  useEffect(() => {
    recargarSitiosRef.current = () => {
      cargarSitios(0, true);
    };
  });

  // Detector de sacudida: vibra y recarga los sitios del usuario
  useEffect(() => {
    Accelerometer.setUpdateInterval(100);

    const suscripcion = Accelerometer.addListener(({ x, y, z }) => {
      const fuerzaTotal = Math.sqrt(x * x + y * y + z * z);
      const ahora = Date.now();

      if (
        fuerzaTotal > UMBRAL_SACUDIDA &&
        ahora - ultimaSacudidaRef.current > COOLDOWN_SACUDIDA_MS
      ) {
        ultimaSacudidaRef.current = ahora;
        Vibration.vibrate(300);
        setAvisoSacudida('Recargando sitios...');
        if (recargarSitiosRef.current) {
          recargarSitiosRef.current();
        }
        setTimeout(() => setAvisoSacudida(''), 2000);
      }
    });

    return () => suscripcion.remove();
  }, []);

  useEffect(() => {
    setSitios([]);
    cargarSitios(0, true);
  }, [usuarioActual]);

  const cargarSiguientePaginaSitios = () => {
    if (!cargandoSitios && !cargandoMasSitios && hayMasSitios) {
      cargarSitios(paginaSitios + 1, false);
    }
  };

  // Compartir sitio mediante el menú del sistema (nombre + enlace al mapa)
  const compartirSitio = async (sitio) => {
    try {
      const lat = String(sitio.latitud).trim();
      const lng = String(sitio.longitud).trim();
      const enlaceMapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lat)},${encodeURIComponent(lng)}`;

      const mensaje = sitio.descripcion
        ? `${sitio.nombre} - ${sitio.descripcion}\nVer en el mapa: ${enlaceMapa}`
        : `${sitio.nombre}\nVer en el mapa: ${enlaceMapa}`;

      await Share.share({
        title: sitio.nombre,
        message: mensaje,
      });
    } catch (error) {
      Alert.alert('Error al compartir', 'No se pudo abrir el menú del sistema.');
    }
  };

  // 1. USAR MI UBICACIÓN (Manejo seguro si se niega el permiso, sin cerrarse la app)
  const usarMiUbicacion = async () => {
    setMensajeUbicacion('');
    setErrorUbicacion(false);
    setPermisoBloqueado(false);
    setObteniendoUbicacion(true);

    try {
      const { status, canAskAgain } =
        await Location.requestForegroundPermissionsAsync();

      if (status !== 'granted') {
        const aviso =
          'Permiso de ubicación denegado. Puedes escribir la latitud y longitud manualmente o habilitar el permiso en Ajustes.';
        setErrorUbicacion(true);
        setPermisoBloqueado(!canAskAgain);
        setMensajeUbicacion(aviso);

        Alert.alert('Permiso de ubicación denegado', aviso, [
          { text: 'Ingresar manual', style: 'cancel' },
          { text: 'Abrir Ajustes', onPress: () => Linking.openSettings() },
        ]);
        return;
      }

      const gpsActivo = await Location.hasServicesEnabledAsync();
      if (!gpsActivo) {
        const avisoGps =
          'El GPS del teléfono está apagado. Enciéndelo o escribe las coordenadas manualmente.';
        setErrorUbicacion(true);
        setMensajeUbicacion(avisoGps);
        Alert.alert('GPS desactivado', avisoGps);
        return;
      }

      let posicion = null;
      try {
        posicion = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      } catch {
        posicion = await Location.getLastKnownPositionAsync();
      }

      if (!posicion?.coords) {
        const avisoSinSenal =
          'No se pudo obtener la señal GPS en este momento. Puedes ingresar las coordenadas manualmente.';
        setErrorUbicacion(true);
        setMensajeUbicacion(avisoSinSenal);
        return;
      }

      setLatitud(String(posicion.coords.latitude));
      setLongitud(String(posicion.coords.longitude));
      setErrorUbicacion(false);
      setPermisoBloqueado(false);
      setMensajeUbicacion('Ubicación obtenida correctamente.');

      Vibration.vibrate(400);
    } catch (error) {
      const avisoError =
        'No se pudo acceder a la ubicación. Puedes ingresar las coordenadas manualmente sin problema.';
      setErrorUbicacion(true);
      setMensajeUbicacion(avisoError);
    } finally {
      setObteniendoUbicacion(false);
    }
  };

  // Guardar sitio asociado al usuario activo y detectar Error 409
  const guardarSitio = async () => {
    setErrorNombre('');

    if (!nombreSitio.trim()) {
      setErrorNombre('El nombre es obligatorio');
      return;
    }

    if (!latitud.trim() || !longitud.trim()) {
      return Alert.alert(
        'Faltan coordenadas',
        'Presiona "Usar mi ubicación" o ingresa latitud y longitud.'
      );
    }

    const { error, status } = await supabase.from('sitios').insert([
      {
        usuario: usuarioActual,
        nombre: nombreSitio.trim(),
        descripcion: descripcionSitio.trim(),
        latitud: latitud.trim(),
        longitud: longitud.trim(),
      },
    ]);

    if (error) {
      if (
        status === 409 ||
        error.code === '23505' ||
        error.message?.toLowerCase().includes('duplicate') ||
        error.message?.toLowerCase().includes('unique')
      ) {
        setErrorNombre('Error 409: Nombre ya registrado');
        return;
      }

      Alert.alert('Error al guardar sitio', error.message);
      return;
    }

    Alert.alert('Sitio creado', `"${nombreSitio.trim()}" se guardó correctamente.`);
    setNombreSitio('');
    setErrorNombre('');
    setDescripcionSitio('');
    setLatitud('');
    setLongitud('');
    setMensajeUbicacion('');
    setPermisoBloqueado(false);
    cargarSitios(0, true);
  };

  // 2. FUNCIÓN TOMAR FOTO
  const tomarFoto = async () => {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        return Alert.alert('Permiso denegado', 'Se requiere acceso a la cámara.');
      }
    }
    if (cameraRef.current) {
      const foto = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      setFotoUri(foto.uri);
    }
  };

  // 3. FUNCIONES MICRÓFONO
  const iniciarGrabacion = async () => {
    try {
      const permiso = await AudioModule.requestRecordingPermissionsAsync();
      if (!permiso.granted) {
        return Alert.alert('Permiso denegado', 'Se requiere acceso al micrófono.');
      }
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setGrabando(true);
    } catch (err) {
      Alert.alert('Error', 'No se pudo iniciar el micrófono: ' + err.message);
    }
  };

  const detenerGrabacion = async () => {
    try {
      await audioRecorder.stop();
      setGrabando(false);
      setAudioUri(audioRecorder.uri);
    } catch (err) {
      Alert.alert('Error', 'No se pudo detener la grabación: ' + err.message);
    }
  };

  return (
    <FlatList
      data={sitios}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      onEndReached={cargarSiguientePaginaSitios}
      onEndReachedThreshold={0.2}
      ListHeaderComponent={
        <>
          <Text style={styles.titulo}>
            {`Sitios y Sensores (${usuarioActual})`}
          </Text>

          {avisoSacudida !== '' && (
            <View style={styles.shakeBanner}>
              <Text style={styles.shakeBannerText}>{avisoSacudida}</Text>
            </View>
          )}

          {/* ================= SECCIÓN 1: CÁMARA ================= */}
          <View style={styles.card}>
            <Text style={styles.subtitulo}>1. Cámara</Text>
            {!cameraPermission?.granted ? (
              <TouchableOpacity style={styles.btn} onPress={requestCameraPermission}>
                <Text style={styles.btnText}>Activar Cámara</Text>
              </TouchableOpacity>
            ) : (
              <>
                <CameraView ref={cameraRef} style={styles.camera} facing="back" zoom={zoom} />
                <View style={styles.row}>
                  <TouchableOpacity style={styles.btnSmall} onPress={() => setZoom(0)}>
                    <Text style={styles.btnText}>1x</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnSmall} onPress={() => setZoom(0.25)}>
                    <Text style={styles.btnText}>2x</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btn} onPress={tomarFoto}>
                    <Text style={styles.btnText}>Tomar Foto</Text>
                  </TouchableOpacity>
                </View>
                {fotoUri && <Image source={{ uri: fotoUri }} style={styles.preview} />}
              </>
            )}
          </View>

          {/* ================= SECCIÓN 2: MICRÓFONO ================= */}
          <View style={styles.card}>
            <Text style={styles.subtitulo}>2. Micrófono</Text>
            <TouchableOpacity
              style={[styles.btn, grabando && styles.btnDanger]}
              onPress={grabando ? detenerGrabacion : iniciarGrabacion}
            >
              <Text style={styles.btnText}>
                {grabando ? 'Detener Grabación' : 'Grabar Audio'}
              </Text>
            </TouchableOpacity>
            {audioUri && <Text style={styles.uriText}>Audio guardado en: {audioUri}</Text>}
          </View>

          {/* ================= SECCIÓN 3: CREAR UN SITIO + GPS ================= */}
          <View style={styles.card}>
            <Text style={styles.subtitulo}>3. Crear un sitio</Text>

            <View style={styles.labelRow}>
              <Text style={styles.label}>Nombre del sitio</Text>
              {errorNombre !== '' && (
                <Text style={styles.errorInline}>{errorNombre}</Text>
              )}
            </View>
            <TextInput
              style={[styles.input, errorNombre !== '' && styles.inputError]}
              placeholder="Ej. Centro Histórico"
              value={nombreSitio}
              onChangeText={(texto) => {
                setNombreSitio(texto);
                if (errorNombre) setErrorNombre('');
              }}
            />

            <Text style={styles.label}>Descripción</Text>
            <TextInput
              style={styles.input}
              placeholder="Detalle o referencia del lugar"
              value={descripcionSitio}
              onChangeText={setDescripcionSitio}
            />

            <TouchableOpacity
              style={[styles.btn, styles.btnUbicacion]}
              onPress={usarMiUbicacion}
              disabled={obteniendoUbicacion}
            >
              {obteniendoUbicacion ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.btnText}>Usar mi ubicación</Text>
              )}
            </TouchableOpacity>

            {mensajeUbicacion !== '' && (
              <View style={[styles.alertaBox, errorUbicacion ? styles.alertaError : styles.alertaOk]}>
                <Text style={errorUbicacion ? styles.alertaErrorText : styles.alertaOkText}>
                  {mensajeUbicacion}
                </Text>
                {permisoBloqueado && (
                  <TouchableOpacity
                    style={styles.btnAjustes}
                    onPress={() => Linking.openSettings()}
                  >
                    <Text style={styles.btnAjustesText}>Abrir Ajustes del teléfono</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <View style={styles.coordRow}>
              <View style={styles.coordCol}>
                <Text style={styles.label}>Latitud</Text>
                <TextInput
                  style={styles.input}
                  placeholder="-0.180653"
                  keyboardType="numeric"
                  value={latitud}
                  onChangeText={setLatitud}
                />
              </View>

              <View style={styles.coordCol}>
                <Text style={styles.label}>Longitud</Text>
                <TextInput
                  style={styles.input}
                  placeholder="-78.467834"
                  keyboardType="numeric"
                  value={longitud}
                  onChangeText={setLongitud}
                />
              </View>
            </View>

            <TouchableOpacity style={[styles.btn, { marginTop: 14 }]} onPress={guardarSitio}>
              <Text style={styles.btnText}>Guardar sitio</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.listaTitulo}>
            Mis sitios registrados ({sitios.length})
          </Text>
        </>
      }
      ListEmptyComponent={
        cargandoSitios ? (
          <ActivityIndicator size="large" color="#1E466E" style={{ marginVertical: 20 }} />
        ) : (
          <Text style={styles.emptyText}>
            No tienes sitios registrados con este usuario.
          </Text>
        )
      }
      renderItem={({ item }) => (
        <View style={styles.sitioItem}>
          <View style={styles.sitioHeader}>
            <Text style={styles.sitioNombre}>{item.nombre}</Text>
            <TouchableOpacity
              style={styles.btnCompartir}
              onPress={() => compartirSitio(item)}
            >
              <Text style={styles.btnCompartirText}>Compartir</Text>
            </TouchableOpacity>
          </View>
          {item.descripcion ? (
            <Text style={styles.sitioDesc}>{item.descripcion}</Text>
          ) : null}
          <Text style={styles.sitioCoords}>
            Lat: {item.latitud} | Lng: {item.longitud}
          </Text>
        </View>
      )}
      ListFooterComponent={
        cargandoMasSitios ? (
          <View style={styles.footerLoader}>
            <ActivityIndicator size="small" color="#1E466E" />
            <Text style={styles.footerText}>Cargando siguiente página de sitios...</Text>
          </View>
        ) : !hayMasSitios && sitios.length > 0 ? (
          <Text style={styles.footerEndText}>
            Mostrando todos tus sitios ({sitios.length})
          </Text>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 30, backgroundColor: '#f4f6f8' },
  titulo: { fontSize: 20, fontWeight: 'bold', marginBottom: 14, textAlign: 'center', color: '#0f172a' },
  shakeBanner: {
    backgroundColor: '#dcfce7',
    borderLeftWidth: 4,
    borderLeftColor: '#16a34a',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginBottom: 12,
  },
  shakeBannerText: {
    color: '#166534',
    fontWeight: 'bold',
    fontSize: 13,
  },
  card: { backgroundColor: '#fff', padding: 15, borderRadius: 10, marginBottom: 15, elevation: 2 },
  subtitulo: { fontSize: 17, fontWeight: 'bold', marginBottom: 10, color: '#0f172a' },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 4,
    gap: 8,
  },
  label: { fontSize: 13, fontWeight: '600', color: '#334155' },
  errorInline: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#f8fafc',
  },
  inputError: { borderColor: '#dc2626', borderWidth: 1.5, backgroundColor: '#fef2f2' },
  btn: { backgroundColor: '#1E466E', padding: 12, borderRadius: 8, alignItems: 'center', flex: 1 },
  btnUbicacion: { backgroundColor: '#0f766e', marginTop: 12 },
  btnSmall: { backgroundColor: '#475569', padding: 12, borderRadius: 8, alignItems: 'center', width: 55 },
  btnDanger: { backgroundColor: '#dc2626' },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  coordRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  coordCol: { flex: 1 },
  alertaBox: { padding: 10, borderRadius: 8, marginTop: 10, borderLeftWidth: 4 },
  alertaError: { backgroundColor: '#fef2f2', borderLeftColor: '#dc2626' },
  alertaErrorText: { color: '#991b1b', fontSize: 13, fontWeight: '600', lineHeight: 18 },
  alertaOk: { backgroundColor: '#f0fdf4', borderLeftColor: '#16a34a' },
  alertaOkText: { color: '#166534', fontSize: 13, fontWeight: '600' },
  btnAjustes: {
    marginTop: 8,
    backgroundColor: '#991b1b',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  btnAjustesText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  listaTitulo: { fontSize: 16, fontWeight: 'bold', color: '#0f172a', marginBottom: 10, marginTop: 4 },
  emptyText: { textAlign: 'center', color: '#64748b', marginVertical: 16 },
  sitioItem: {
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    elevation: 1,
    borderLeftWidth: 4,
    borderLeftColor: '#1E466E',
  },
  sitioHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sitioNombre: { fontWeight: 'bold', color: '#0f172a', fontSize: 15, flex: 1 },
  btnCompartir: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#0284c7',
  },
  btnCompartirText: {
    color: '#0369a1',
    fontWeight: 'bold',
    fontSize: 12,
  },
  sitioDesc: { color: '#334155', fontSize: 13, marginTop: 4 },
  sitioCoords: { color: '#64748b', fontSize: 12, marginTop: 4 },
  footerLoader: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, gap: 8 },
  footerText: { color: '#1E466E', fontWeight: '600', fontSize: 13 },
  footerEndText: { textAlign: 'center', color: '#64748b', fontSize: 12, paddingVertical: 14 },
  camera: { width: '100%', height: 220, borderRadius: 8, marginBottom: 10 },
  preview: { width: '100%', height: 150, borderRadius: 8, marginTop: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  uriText: { marginTop: 8, fontSize: 12, color: '#334155' },
});