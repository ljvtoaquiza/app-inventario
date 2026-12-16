import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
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
  const [guardandoSitio, setGuardandoSitio] = useState(false);

  const [sitios, setSitios] = useState([]);
  const [cargandoSitios, setCargandoSitios] = useState(true);
  const [errorCargaSitios, setErrorCargaSitios] = useState('');
  const [cargandoMasSitios, setCargandoMasSitios] = useState(false);
  const [paginaSitios, setPaginaSitios] = useState(0);
  const [hayMasSitios, setHayMasSitios] = useState(true);

  // --- ESTADOS ESCÁNER QR ---
  const [scannerQrVisible, setScannerQrVisible] = useState(false);
  const [ultimoQrUrl, setUltimoQrUrl] = useState('');
  const qrProcesandoRef = useRef(false);

  // --- ESTADOS MODAL EDITAR SITIO ---
  const [modalEditarVisible, setModalEditarVisible] = useState(false);
  const [sitioEditando, setSitioEditando] = useState(null);
  const [editNombre, setEditNombre] = useState('');
  const [editErrorNombre, setEditErrorNombre] = useState('');
  const [editDescripcion, setEditDescripcion] = useState('');
  const [editLatitud, setEditLatitud] = useState('');
  const [editLongitud, setEditLongitud] = useState('');
  const [editFotoUri, setEditFotoUri] = useState(null);
  const [actualizandoSitio, setActualizandoSitio] = useState(false);

  // --- ESTADOS CÁMARA ---
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [fotoUri, setFotoUri] = useState(null);
  const [zoom, setZoom] = useState(0);
  const cameraRef = useRef(null);

  // --- ESTADOS MICRÓFONO (carga segura bajo demanda) ---
  const audioRecorderRef = useRef(null);
  const [grabando, setGrabando] = useState(false);
  const [audioUri, setAudioUri] = useState(null);

  const ultimaSacudidaRef = useRef(0);
  const recargarSitiosRef = useRef(null);

  // Cargar sitios del usuario activo (20 por página) con manejo de caída del backend
  const cargarSitios = async (paginaDestino = 0, reiniciar = false) => {
    if (reiniciar) {
      setCargandoSitios(true);
      setErrorCargaSitios('');
    } else {
      setCargandoMasSitios(true);
    }

    const desde = paginaDestino * PAGE_SIZE;
    const hasta = desde + PAGE_SIZE - 1;

    try {
      const { data, error } = await supabase
        .from('sitios')
        .select('*')
        .eq('usuario', usuarioActual)
        .order('id', { ascending: false })
        .range(desde, hasta);

      if (error) {
        throw error;
      }

      if (data) {
        setErrorCargaSitios('');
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
    } catch (err) {
      setErrorCargaSitios(
        'No se pudo conectar con el servidor. Verifica que el backend esté activo e intenta de nuevo.'
      );
      if (reiniciar) {
        setSitios([]);
      }
    } finally {
      setCargandoSitios(false);
      setCargandoMasSitios(false);
    }
  };

  useEffect(() => {
    recargarSitiosRef.current = () => {
      cargarSitios(0, true);
    };
  });

  // Detector de sacudida: vibra y recarga los sitios del usuario (pausado en modales)
  useEffect(() => {
    Accelerometer.setUpdateInterval(100);

    const suscripcion = Accelerometer.addListener(({ x, y, z }) => {
      if (modalEditarVisible || scannerQrVisible) return;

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
  }, [modalEditarVisible, scannerQrVisible]);

  useEffect(() => {
    setSitios([]);
    cargarSitios(0, true);
  }, [usuarioActual]);

  const cargarSiguientePaginaSitios = () => {
    if (!cargandoSitios && !cargandoMasSitios && hayMasSitios && !errorCargaSitios) {
      cargarSitios(paginaSitios + 1, false);
    }
  };

  // Detectar fin de scroll para paginar 20 en 20
  const handleScroll = ({ nativeEvent }) => {
    const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
    const cercaDelFinal =
      layoutMeasurement.height + contentOffset.y >= contentSize.height - 100;
    if (cercaDelFinal) {
      cargarSiguientePaginaSitios();
    }
  };

  // Abrir cámara en modo escáner QR
  const abrirScannerQr = async () => {
    try {
      if (!cameraPermission?.granted) {
        const res = await requestCameraPermission();
        if (!res.granted) {
          Alert.alert(
            'Permiso de cámara denegado',
            'Activa el acceso a la cámara para escanear códigos QR.',
            [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Abrir Ajustes', onPress: () => Linking.openSettings() },
            ]
          );
          return;
        }
      }

      qrProcesandoRef.current = false;
      setScannerQrVisible(true);
    } catch (error) {
      Alert.alert('Error de cámara', 'No se pudo abrir el escáner QR.');
    }
  };

  // Procesar código QR escaneado y abrir el sitio
  const handleQrScanned = async ({ data }) => {
    if (qrProcesandoRef.current || !data) return;
    qrProcesandoRef.current = true;

    const contenido = String(data).trim();
    Vibration.vibrate(250);
    setScannerQrVisible(false);

    const esUrl = /^(https?:\/\/|www\.)/i.test(contenido);
    if (esUrl) {
      const urlFinal = /^https?:\/\//i.test(contenido)
        ? contenido
        : `https://${contenido}`;
      setUltimoQrUrl(urlFinal);

      try {
        await Linking.openURL(urlFinal);
      } catch (error) {
        Alert.alert('No se pudo abrir el sitio', `Enlace leído del QR: ${urlFinal}`);
      }
      return;
    }

    const sitioEncontrado = sitios.find(
      (s) =>
        String(s.id) === contenido ||
        `sitio:${s.id}` === contenido.toLowerCase() ||
        s.nombre?.trim().toLowerCase() === contenido.toLowerCase()
    );

    if (sitioEncontrado) {
      abrirModalEditar(sitioEncontrado);
      return;
    }

    Alert.alert('QR escaneado', `Contenido leído: ${contenido}`);
  };

  // Elegir foto desde la galería del teléfono (para crear o editar)
  const elegirFotoGaleria = async (destino = 'crear') => {
    try {
      const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permiso.granted) {
        Alert.alert(
          'Permiso de galería denegado',
          'Activa el acceso a tus fotos en los ajustes del teléfono para elegir una imagen.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Abrir Ajustes', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }

      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.25,
        base64: true,
      });

      if (!resultado.canceled && resultado.assets && resultado.assets.length > 0) {
        const asset = resultado.assets[0];
        const imagenGuardable = asset.base64
          ? `data:image/jpeg;base64,${asset.base64}`
          : asset.uri;

        if (destino === 'editar') {
          setEditFotoUri(imagenGuardable);
        } else {
          setFotoUri(imagenGuardable);
        }
      }
    } catch (error) {
      Alert.alert('Error de galería', 'No se pudo abrir la galería de imágenes.');
    }
  };

  // Abrir modal de edición con los datos actuales del sitio
  const abrirModalEditar = (sitio) => {
    setSitioEditando(sitio);
    setEditNombre(sitio.nombre || '');
    setEditErrorNombre('');
    setEditDescripcion(sitio.descripcion || '');
    setEditLatitud(String(sitio.latitud ?? ''));
    setEditLongitud(String(sitio.longitud ?? ''));
    setEditFotoUri(sitio.foto_url || null);
    setModalEditarVisible(true);
  };

  const cerrarModalEditar = () => {
    setModalEditarVisible(false);
    setSitioEditando(null);
    setEditErrorNombre('');
  };

  // Guardar cambios del sitio editado
  const actualizarSitio = async () => {
    setEditErrorNombre('');

    if (!editNombre.trim()) {
      setEditErrorNombre('El nombre es obligatorio');
      return;
    }

    if (!editLatitud.trim() || !editLongitud.trim()) {
      return Alert.alert('Faltan coordenadas', 'Ingresa latitud y longitud.');
    }

    setActualizandoSitio(true);

    try {
      const datosActualizados = {
        nombre: editNombre.trim(),
        descripcion: editDescripcion.trim(),
        latitud: editLatitud.trim(),
        longitud: editLongitud.trim(),
        foto_url: editFotoUri || null,
      };

      const { error, status } = await supabase
        .from('sitios')
        .update(datosActualizados)
        .eq('id', sitioEditando.id)
        .eq('usuario', usuarioActual);

      if (error) {
        if (
          status === 409 ||
          error.code === '23505' ||
          error.message?.toLowerCase().includes('duplicate') ||
          error.message?.toLowerCase().includes('unique')
        ) {
          setEditErrorNombre('Error 409: Nombre ya registrado');
          return;
        }

        Alert.alert('Error al actualizar', error.message);
        return;
      }

      setSitios((prev) =>
        prev.map((s) =>
          s.id === sitioEditando.id ? { ...s, ...datosActualizados } : s
        )
      );
      cerrarModalEditar();
      Alert.alert('Sitio actualizado', 'Los cambios y la foto se guardaron correctamente.');
      cargarSitios(0, true);
    } catch (err) {
      Alert.alert('Error de conexión', 'No se pudo conectar con el servidor para guardar los cambios.');
    } finally {
      setActualizandoSitio(false);
    }
  };

  // Compartir sitio mediante el menú del sistema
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
        setErrorUbicacion(true);
        setMensajeUbicacion(
          'No se pudo obtener la señal GPS en este momento. Puedes ingresar las coordenadas manualmente.'
        );
        return;
      }

      setLatitud(String(posicion.coords.latitude));
      setLongitud(String(posicion.coords.longitude));
      setErrorUbicacion(false);
      setPermisoBloqueado(false);
      setMensajeUbicacion('Ubicación obtenida correctamente.');
      Vibration.vibrate(400);
    } catch (error) {
      setErrorUbicacion(true);
      setMensajeUbicacion(
        'No se pudo acceder a la ubicación. Puedes ingresar las coordenadas manualmente sin problema.'
      );
    } finally {
      setObteniendoUbicacion(false);
    }
  };

  // Guardar sitio con foto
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

    setGuardandoSitio(true);

    try {
      const { error, status } = await supabase.from('sitios').insert([
        {
          usuario: usuarioActual,
          nombre: nombreSitio.trim(),
          descripcion: descripcionSitio.trim(),
          latitud: latitud.trim(),
          longitud: longitud.trim(),
          foto_url: fotoUri || null,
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
      setFotoUri(null);
      setMensajeUbicacion('');
      setPermisoBloqueado(false);
      cargarSitios(0, true);
    } catch (err) {
      Alert.alert('Error de conexión', 'No se pudo conectar con el servidor para guardar el sitio.');
    } finally {
      setGuardandoSitio(false);
    }
  };

  // 2. TOMAR FOTO
  const tomarFoto = async () => {
    try {
      if (!cameraPermission?.granted) {
        const res = await requestCameraPermission();
        if (!res.granted) {
          return Alert.alert('Permiso denegado', 'Se requiere acceso a la cámara.');
        }
      }
      if (cameraRef.current) {
        const foto = await cameraRef.current.takePictureAsync({
          quality: 0.25,
          base64: true,
        });
        const imagenGuardable = foto.base64
          ? `data:image/jpeg;base64,${foto.base64}`
          : foto.uri;
        setFotoUri(imagenGuardable);
        Vibration.vibrate(150);
      }
    } catch (error) {
      Alert.alert('Error de cámara', 'No se pudo capturar la foto. Intenta de nuevo.');
    }
  };

  // 3. MICRÓFONO (carga segura al presionar Grabar)
  const iniciarGrabacion = async () => {
    try {
      const expoAudio = require('expo-audio');
      const permiso = await expoAudio.AudioModule.requestRecordingPermissionsAsync();
      if (!permiso.granted) {
        return Alert.alert('Permiso denegado', 'Se requiere acceso al micrófono.');
      }
      if (expoAudio.setAudioModeAsync) {
        await expoAudio.setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
      }
      const recorder = new expoAudio.AudioModule.AudioRecorder(
        expoAudio.RecordingPresets?.HIGH_QUALITY
      );
      await recorder.prepareToRecordAsync();
      recorder.record();
      audioRecorderRef.current = recorder;
      setGrabando(true);
    } catch (err) {
      Alert.alert('Error de micrófono', 'No se pudo iniciar el micrófono: ' + err.message);
    }
  };

  const detenerGrabacion = async () => {
    try {
      if (audioRecorderRef.current) {
        await audioRecorderRef.current.stop();
        setAudioUri(audioRecorderRef.current.uri || null);
        audioRecorderRef.current = null;
      }
      setGrabando(false);
    } catch (err) {
      setGrabando(false);
      Alert.alert('Error', 'No se pudo detener la grabación: ' + err.message);
    }
  };

  return (
    <View style={styles.screenWrapper}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        onScroll={handleScroll}
        scrollEventThrottle={200}
      >
        <Text style={styles.titulo}>{`Sitios y Sensores (${usuarioActual})`}</Text>

        {/* ================= BOTÓN ESCANEAR QR ================= */}
        <TouchableOpacity style={styles.btnQr} onPress={abrirScannerQr}>
          <Text style={styles.btnText}>Escanear código QR</Text>
        </TouchableOpacity>

        {ultimoQrUrl !== '' && (
          <View style={styles.qrBanner}>
            <Text style={styles.qrBannerLabel}>Último sitio QR abierto:</Text>
            <TouchableOpacity onPress={() => Linking.openURL(ultimoQrUrl)}>
              <Text style={styles.qrBannerLink} numberOfLines={1}>
                {ultimoQrUrl}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {avisoSacudida !== '' && (
          <View style={styles.shakeBanner}>
            <Text style={styles.shakeBannerText}>{avisoSacudida}</Text>
          </View>
        )}

        {/* ================= SECCIÓN 1: CÁMARA ================= */}
        <View style={styles.card}>
          <Text style={styles.subtitulo}>1. Cámara (foto para el sitio)</Text>
          {!cameraPermission?.granted ? (
            <TouchableOpacity style={styles.btn} onPress={requestCameraPermission}>
              <Text style={styles.btnText}>Activar Cámara</Text>
            </TouchableOpacity>
          ) : (
            <>
              {!scannerQrVisible ? (
                <CameraView
                  ref={cameraRef}
                  style={styles.camera}
                  facing="back"
                  zoom={zoom}
                />
              ) : (
                <View style={styles.cameraPlaceholder} />
              )}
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
              {fotoUri && (
                <View style={styles.previewWrapper}>
                  <Image source={{ uri: fotoUri }} style={styles.preview} />
                  <Text style={styles.fotoListaText}>
                    Foto lista: se adjuntará al guardar el sitio.
                  </Text>
                </View>
              )}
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

        {/* ================= SECCIÓN 3: CREAR UN SITIO ================= */}
        <View style={styles.card}>
          <Text style={styles.subtitulo}>3. Crear un sitio</Text>

          {fotoUri ? (
            <View style={styles.fotoAdjuntaBox}>
              <Image source={{ uri: fotoUri }} style={styles.fotoAdjuntaThumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.fotoAdjuntaTitulo}>Foto adjunta</Text>
                <Text style={styles.fotoAdjuntaSub}>
                  Aparecerá como miniatura en la lista.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.btnQuitarFoto}
                onPress={() => setFotoUri(null)}
              >
                <Text style={styles.btnQuitarFotoText}>Quitar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.sinFotoHint}>
              Tip: toma una foto en la sección 1 o elige una de tu galería.
            </Text>
          )}

          <TouchableOpacity
            style={[styles.btn, styles.btnGaleria]}
            onPress={() => elegirFotoGaleria('crear')}
          >
            <Text style={styles.btnText}>Elegir foto de galería</Text>
          </TouchableOpacity>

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

          <TouchableOpacity
            style={[styles.btn, { marginTop: 14 }]}
            onPress={guardarSitio}
            disabled={guardandoSitio}
          >
            {guardandoSitio ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.btnText}>Guardar sitio</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ================= LISTA DE SITIOS ================= */}
        <Text style={styles.listaTitulo}>Mis sitios registrados ({sitios.length})</Text>

        {errorCargaSitios !== '' && (
          <View style={styles.errorBackendBox}>
            <Text style={styles.errorBackendTitulo}>Error de conexión con el servidor</Text>
            <Text style={styles.errorBackendTexto}>{errorCargaSitios}</Text>
            <TouchableOpacity
              style={styles.btnReintentar}
              onPress={() => cargarSitios(0, true)}
              disabled={cargandoSitios}
            >
              {cargandoSitios ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.btnReintentarText}>Reintentar</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {cargandoSitios ? (
          <ActivityIndicator size="large" color="#1E466E" style={{ marginVertical: 20 }} />
        ) : errorCargaSitios !== '' ? null : sitios.length === 0 ? (
          <Text style={styles.emptyText}>
            No tienes sitios registrados con este usuario.
          </Text>
        ) : (
          sitios.map((item) => (
            <View key={String(item.id)} style={styles.sitioItem}>
              <View style={styles.sitioRow}>
                {item.foto_url ? (
                  <Image source={{ uri: item.foto_url }} style={styles.miniatura} />
                ) : null}

                <View style={styles.sitioContenido}>
                  <View style={styles.sitioHeader}>
                    <Text style={styles.sitioNombre}>{item.nombre}</Text>
                    <View style={styles.accionesRow}>
                      <TouchableOpacity
                        style={styles.btnEditar}
                        onPress={() => abrirModalEditar(item)}
                      >
                        <Text style={styles.btnEditarText}>Editar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnCompartir}
                        onPress={() => compartirSitio(item)}
                      >
                        <Text style={styles.btnCompartirText}>Compartir</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  {item.descripcion ? (
                    <Text style={styles.sitioDesc}>{item.descripcion}</Text>
                  ) : null}
                  <Text style={styles.sitioCoords}>
                    Lat: {item.latitud} | Lng: {item.longitud}
                  </Text>
                </View>
              </View>
            </View>
          ))
        )}

        {cargandoMasSitios ? (
          <View style={styles.footerLoader}>
            <ActivityIndicator size="small" color="#1E466E" />
            <Text style={styles.footerText}>Cargando siguiente página de sitios...</Text>
          </View>
        ) : hayMasSitios && sitios.length > 0 && !errorCargaSitios ? (
          <TouchableOpacity
            style={styles.btnCargarMas}
            onPress={cargarSiguientePaginaSitios}
          >
            <Text style={styles.btnCargarMasText}>Cargar más sitios</Text>
          </TouchableOpacity>
        ) : !hayMasSitios && sitios.length > 0 && !errorCargaSitios ? (
          <Text style={styles.footerEndText}>
            Mostrando todos tus sitios ({sitios.length})
          </Text>
        ) : null}
      </ScrollView>

      {/* ================= MODAL ESCÁNER QR ================= */}
      <Modal
        visible={scannerQrVisible}
        animationType="fade"
        onRequestClose={() => setScannerQrVisible(false)}
      >
        <View style={styles.scannerContainer}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            facing="back"
            onBarcodeScanned={handleQrScanned}
            barcodeScannerSettings={{
              barcodeTypes: ['qr'],
            }}
          />

          <View style={styles.scannerOverlay}>
            <Text style={styles.scannerTitle}>Apunta al código QR del sitio</Text>
            <View style={styles.scannerFrame} />
            <TouchableOpacity
              style={styles.btnCancelScanner}
              onPress={() => setScannerQrVisible(false)}
            >
              <Text style={styles.btnText}>Cancelar escaneo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ================= MODAL EDITAR SITIO + GALERÍA ================= */}
      <Modal
        visible={modalEditarVisible}
        animationType="slide"
        onRequestClose={cerrarModalEditar}
      >
        <ScrollView
          contentContainerStyle={styles.modalContainer}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.titulo}>Editar Sitio</Text>

          {editFotoUri ? (
            <View style={styles.editFotoPreviewBox}>
              <Image source={{ uri: editFotoUri }} style={styles.editFotoPreview} />
              <TouchableOpacity
                style={[styles.btnQuitarFoto, { alignSelf: 'flex-end', marginTop: 8 }]}
                onPress={() => setEditFotoUri(null)}
              >
                <Text style={styles.btnQuitarFotoText}>Quitar foto</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.sinFotoHint}>Este sitio aún no tiene foto.</Text>
          )}

          <TouchableOpacity
            style={[styles.btn, styles.btnGaleria, { marginBottom: 12 }]}
            onPress={() => elegirFotoGaleria('editar')}
          >
            <Text style={styles.btnText}>Elegir foto de la galería</Text>
          </TouchableOpacity>

          <View style={styles.labelRow}>
            <Text style={styles.label}>Nombre del sitio</Text>
            {editErrorNombre !== '' && (
              <Text style={styles.errorInline}>{editErrorNombre}</Text>
            )}
          </View>
          <TextInput
            style={[styles.input, editErrorNombre !== '' && styles.inputError]}
            value={editNombre}
            onChangeText={(texto) => {
              setEditNombre(texto);
              if (editErrorNombre) setEditErrorNombre('');
            }}
          />

          <Text style={styles.label}>Descripción</Text>
          <TextInput
            style={styles.input}
            value={editDescripcion}
            onChangeText={setEditDescripcion}
          />

          <View style={styles.coordRow}>
            <View style={styles.coordCol}>
              <Text style={styles.label}>Latitud</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={editLatitud}
                onChangeText={setEditLatitud}
              />
            </View>

            <View style={styles.coordCol}>
              <Text style={styles.label}>Longitud</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={editLongitud}
                onChangeText={setEditLongitud}
              />
            </View>
          </View>

          <View style={styles.modalRow}>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: '#64748b' }]}
              onPress={cerrarModalEditar}
              disabled={actualizandoSitio}
            >
              <Text style={styles.btnText}>Cancelar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btn}
              onPress={actualizarSitio}
              disabled={actualizandoSitio}
            >
              {actualizandoSitio ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.btnText}>Guardar cambios</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screenWrapper: { flex: 1, backgroundColor: '#f4f6f8' },
  container: { flexGrow: 1, padding: 16, paddingBottom: 32, backgroundColor: '#f4f6f8' },
  titulo: { fontSize: 20, fontWeight: 'bold', marginBottom: 12, textAlign: 'center', color: '#0f172a' },
  btnQr: {
    backgroundColor: '#0284c7',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
    elevation: 2,
  },
  qrBanner: {
    backgroundColor: '#e0f2fe',
    borderLeftWidth: 4,
    borderLeftColor: '#0284c7',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginBottom: 12,
  },
  qrBannerLabel: { color: '#0369a1', fontSize: 12, fontWeight: 'bold' },
  qrBannerLink: { color: '#0c4a6e', fontSize: 13, textDecorationLine: 'underline', marginTop: 2 },
  shakeBanner: {
    backgroundColor: '#dcfce7',
    borderLeftWidth: 4,
    borderLeftColor: '#16a34a',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginBottom: 12,
  },
  shakeBannerText: { color: '#166534', fontWeight: 'bold', fontSize: 13 },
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
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginTop: 6, marginBottom: 4 },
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
  btnGaleria: { backgroundColor: '#6d28d9', marginBottom: 8 },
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
  btnAjustesText: { color: '#ffffff', fontWeight: 'bold', fontSize: 12 },
  fotoAdjuntaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
    gap: 10,
  },
  fotoAdjuntaThumb: { width: 52, height: 52, borderRadius: 6, backgroundColor: '#e2e8f0' },
  fotoAdjuntaTitulo: { fontSize: 13, fontWeight: 'bold', color: '#166534' },
  fotoAdjuntaSub: { fontSize: 11, color: '#15803d', marginTop: 2 },
  btnQuitarFoto: { backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  btnQuitarFotoText: { color: '#b91c1c', fontWeight: 'bold', fontSize: 12 },
  sinFotoHint: {
    fontSize: 12,
    color: '#64748b',
    backgroundColor: '#f1f5f9',
    padding: 8,
    borderRadius: 6,
    marginBottom: 8,
  },
  listaTitulo: { fontSize: 16, fontWeight: 'bold', color: '#0f172a', marginBottom: 10, marginTop: 4 },
  errorBackendBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderLeftWidth: 4,
    borderLeftColor: '#dc2626',
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
  },
  errorBackendTitulo: {
    color: '#991b1b',
    fontWeight: 'bold',
    fontSize: 15,
    marginBottom: 4,
  },
  errorBackendTexto: {
    color: '#7f1d1d',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  btnReintentar: {
    backgroundColor: '#dc2626',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  btnReintentarText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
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
  sitioRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  miniatura: { width: 64, height: 64, borderRadius: 8, backgroundColor: '#e2e8f0' },
  sitioContenido: { flex: 1 },
  sitioHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  sitioNombre: { fontWeight: 'bold', color: '#0f172a', fontSize: 15, flex: 1 },
  accionesRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btnEditar: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d97706',
  },
  btnEditarText: { color: '#92400e', fontWeight: 'bold', fontSize: 12 },
  btnCompartir: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#0284c7',
  },
  btnCompartirText: { color: '#0369a1', fontWeight: 'bold', fontSize: 12 },
  sitioDesc: { color: '#334155', fontSize: 13, marginTop: 4 },
  sitioCoords: { color: '#64748b', fontSize: 12, marginTop: 4 },
  footerLoader: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, gap: 8 },
  footerText: { color: '#1E466E', fontWeight: '600', fontSize: 13 },
  footerEndText: { textAlign: 'center', color: '#64748b', fontSize: 12, paddingVertical: 14 },
  btnCargarMas: {
    backgroundColor: '#e2e8f0',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 6,
  },
  btnCargarMasText: { color: '#1E466E', fontWeight: 'bold', fontSize: 13 },
  camera: { width: '100%', height: 220, borderRadius: 8, marginBottom: 10 },
  cameraPlaceholder: { width: '100%', height: 220, borderRadius: 8, marginBottom: 10, backgroundColor: '#0f172a' },
  previewWrapper: { marginTop: 10 },
  preview: { width: '100%', height: 150, borderRadius: 8 },
  fotoListaText: { marginTop: 6, fontSize: 12, color: '#166534', fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  uriText: { marginTop: 8, fontSize: 12, color: '#334155' },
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
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  scannerFrame: {
    width: 240,
    height: 240,
    borderWidth: 3,
    borderColor: '#38bdf8',
    borderRadius: 16,
    backgroundColor: 'transparent',
  },
  btnCancelScanner: {
    backgroundColor: '#dc2626',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 10,
  },
  modalContainer: { padding: 24, paddingTop: 45, paddingBottom: 50, backgroundColor: '#ffffff' },
  editFotoPreviewBox: { marginBottom: 12 },
  editFotoPreview: { width: '100%', height: 200, borderRadius: 10, backgroundColor: '#e2e8f0' },
  modalRow: { flexDirection: 'row', gap: 10, marginTop: 22 },
});