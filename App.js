import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AuthScreen from './src/screens/AuthScreen';
import InventarioScreen from './src/screens/InventarioScreen';
import SensoresScreen from './src/screens/SensoresScreen';
import { supabase } from './src/supabaseClient';

const STORAGE_SESSION_KEY = '@app_sesion_token';
const DURACION_TOKEN_MS = 15 * 60 * 1000; // 15 minutos
const MARGEN_RENOVACION_MS = 3 * 60 * 1000; // Renueva automáticamente 3 min antes de vencer
const INTERVALO_VERIFICACION_MS = 60 * 1000; // Revisa cada 1 minuto

export default function App() {
  const [usuarioActivo, setUsuarioActivo] = useState(null);
  const [tokenInfo, setTokenInfo] = useState(null);
  const [pestana, setPestana] = useState('inventario');
  const tokenRef = useRef(null);

  useEffect(() => {
    tokenRef.current = tokenInfo;
  }, [tokenInfo]);

  // Genera un nuevo par de tokens (acceso + renovación) con vigencia de 15 min
  const crearDatosToken = (usuario, refreshAnterior = null) => {
    const ahora = Date.now();
    return {
      usuario,
      accessToken: `tok_${usuario.id || usuario.usuario}_${ahora}`,
      refreshToken: refreshAnterior || `ref_${usuario.id || usuario.usuario}_${ahora}`,
      expiraEn: ahora + DURACION_TOKEN_MS,
      ultimaRenovacion: new Date(ahora).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  };

  // Renueva el token en segundo plano sin interrumpir al usuario
  const renovarTokenAutomaticamente = async (sesionActual) => {
    if (!sesionActual || !sesionActual.refreshToken) return;

    try {
      // Renueva sesión en Supabase Auth si existe
      await supabase.auth.refreshSession();

      const sesionRenovada = crearDatosToken(
        sesionActual.usuario,
        sesionActual.refreshToken
      );

      await AsyncStorage.setItem(
        STORAGE_SESSION_KEY,
        JSON.stringify(sesionRenovada)
      );
      setTokenInfo(sesionRenovada);
      console.log('Token renovado automáticamente a las', sesionRenovada.ultimaRenovacion);
    } catch (error) {
      console.log('Reintentando renovación de token en el siguiente ciclo:', error.message);
    }
  };

  // Vigila el tiempo de vida del token mientras la app está abierta
  useEffect(() => {
    if (!usuarioActivo) return;

    supabase.auth.startAutoRefresh();

    const verificarYRenovar = () => {
      const actual = tokenRef.current;
      if (!actual) return;

      const tiempoRestante = actual.expiraEn - Date.now();
      if (tiempoRestante <= MARGEN_RENOVACION_MS) {
        renovarTokenAutomaticamente(actual);
      }
    };

    const temporizador = setInterval(verificarYRenovar, INTERVALO_VERIFICACION_MS);

    const suscripcionAppState = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        verificarYRenovar();
      }
    });

    return () => {
      clearInterval(temporizador);
      suscripcionAppState.remove();
    };
  }, [usuarioActivo]);

  // Al iniciar sesión con usuario, contraseña y huella
  const handleLoginSuccess = async (user) => {
    const nuevaSesion = crearDatosToken(user);
    await AsyncStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(nuevaSesion));
    setTokenInfo(nuevaSesion);
    setPestana('inventario');
    setUsuarioActivo(user);
  };

  // Cerrar sesión y limpiar el token guardado
  const handleSalir = () => {
    Alert.alert('Cerrar sesión', '¿Deseas salir de tu cuenta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem(STORAGE_SESSION_KEY);
          await supabase.auth.signOut();
          setTokenInfo(null);
          setUsuarioActivo(null);
          setPestana('inventario');
        },
      },
    ]);
  };

  if (!usuarioActivo) {
    return <AuthScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

      {/* Barra superior con usuario, estado de token y botón Salir */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.userText}>Usuario: {usuarioActivo.usuario}</Text>
          {tokenInfo && (
            <Text style={styles.tokenText}>
              Token activo (renovado: {tokenInfo.ultimaRenovacion})
            </Text>
          )}
        </View>
        <TouchableOpacity onPress={handleSalir} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Salir</Text>
        </TouchableOpacity>
      </View>

      {/* Contenido de la ventana activa */}
      <View style={styles.content}>
        {pestana === 'inventario' ? (
          <InventarioScreen />
        ) : (
          <SensoresScreen usuario={usuarioActivo} />
        )}
      </View>

      {/* Barra de pestañas inferior */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, pestana === 'inventario' && styles.tabBtnActive]}
          onPress={() => setPestana('inventario')}
        >
          <Text style={[styles.tabText, pestana === 'inventario' && styles.tabTextActive]}>
            Inventario
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, pestana === 'sensores' && styles.tabBtnActive]}
          onPress={() => setPestana('sensores')}
        >
          <Text style={[styles.tabText, pestana === 'sensores' && styles.tabTextActive]}>
            Sitios / Sensores
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f6f8',
  },
  topBar: {
    backgroundColor: '#0f172a',
    paddingTop: 38,
    paddingBottom: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  userText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  tokenText: {
    color: '#34d399',
    fontSize: 11,
    marginTop: 2,
  },
  logoutBtn: {
    backgroundColor: '#dc2626',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 6,
  },
  logoutText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
    paddingTop: 10,
    paddingBottom: Platform.OS === 'android' ? 48 : 24,
    paddingHorizontal: 12,
    gap: 10,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#e2e8f0',
  },
  tabBtnActive: {
    backgroundColor: '#1E466E',
  },
  tabText: {
    color: '#334155',
    fontWeight: 'bold',
    fontSize: 14,
  },
  tabTextActive: {
    color: '#ffffff',
  },
}); 