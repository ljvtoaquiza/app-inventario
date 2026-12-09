import { Audio } from 'expo-av';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useRef, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function SensoresScreen() {
  // --- ESTADOS CÁMARA ---
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [fotoUri, setFotoUri] = useState(null);
  const [zoom, setZoom] = useState(0); // 0 = 1x, 0.25 = 2x
  const cameraRef = useRef(null);

  // --- ESTADOS GPS ---
  const [ubicacion, setUbicacion] = useState(null);

  // --- ESTADOS MICRÓFONO ---
  const [recording, setRecording] = useState(null);
  const [audioUri, setAudioUri] = useState(null);

  // 1. FUNCIÓN TOMAR FOTO
  const tomarFoto = async () => {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) return Alert.alert('Permiso denegado', 'Se requiere acceso a la cámara.');
    }
    if (cameraRef.current) {
      const foto = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      setFotoUri(foto.uri);
    }
  };

  // 2. FUNCIÓN OBTENER GPS
  const obtenerGPS = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return Alert.alert('Permiso denegado', 'Se requiere acceso al GPS.');
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    setUbicacion(loc.coords);
  };

  // 3. FUNCIONES MICRÓFONO
  const iniciarGrabacion = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        return Alert.alert('Permiso denegado', 'Se requiere acceso al micrófono.');
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const { recording: nuevaGrabacion } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(nuevaGrabacion);
    } catch (err) {
      Alert.alert('Error', 'No se pudo iniciar el micrófono: ' + err.message);
    }
  };

  const detenerGrabacion = async () => {
    if (!recording) return;
    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    setAudioUri(uri);
    setRecording(null);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.titulo}>Práctica de Sensores</Text>

      {/* SECCIÓN CÁMARA */}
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

      {/* SECCIÓN GPS */}
      <View style={styles.card}>
        <Text style={styles.subtitulo}>2. GPS</Text>
        <TouchableOpacity style={styles.btn} onPress={obtenerGPS}>
          <Text style={styles.btnText}>Obtener Coordenadas</Text>
        </TouchableOpacity>
        {ubicacion && (
          <View style={styles.infoBox}>
            <Text>Latitud: {ubicacion.latitude}</Text>
            <Text>Longitud: {ubicacion.longitude}</Text>
            <Text>Altitud: {ubicacion.altitude?.toFixed(2)} m</Text>
          </View>
        )}
      </View>

      {/* SECCIÓN MICRÓFONO */}
      <View style={styles.card}>
        <Text style={styles.subtitulo}>3. Micrófono</Text>
        <TouchableOpacity
          style={[styles.btn, recording && styles.btnDanger]}
          onPress={recording ? detenerGrabacion : iniciarGrabacion}
        >
          <Text style={styles.btnText}>
            {recording ? 'Detener Grabación' : 'Grabar Audio'}
          </Text>
        </TouchableOpacity>
        {audioUri && <Text style={styles.uriText}>Audio guardado en: {audioUri}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingTop: 45, backgroundColor: '#f4f6f8' },
  titulo: { fontSize: 22, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' },
  card: { backgroundColor: '#fff', padding: 15, borderRadius: 10, marginBottom: 15, elevation: 2 },
  subtitulo: { fontSize: 17, fontWeight: 'bold', marginBottom: 10 },
  camera: { width: '100%', height: 220, borderRadius: 8, marginBottom: 10 },
  preview: { width: '100%', height: 150, borderRadius: 8, marginTop: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  btn: { backgroundColor: '#2563eb', padding: 12, borderRadius: 8, alignItems: 'center', flex: 1 },
  btnSmall: { backgroundColor: '#475569', padding: 12, borderRadius: 8, alignItems: 'center', width: 55 },
  btnDanger: { backgroundColor: '#dc2626' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  infoBox: { marginTop: 10, padding: 10, backgroundColor: '#e2e8f0', borderRadius: 6 },
  uriText: { marginTop: 8, fontSize: 12, color: '#334155' },
});