import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [appBloqueada, setAppBloqueada] = useState(false);
  const [mensajeBloqueo, setMensajeBloqueo] = useState('');
  const [sesionPendiente, setSesionPendiente] = useState(null);

  const [usuarioActivo, setUsuarioActivo] = useState(null);
  const [tokenInfo, setTokenInfo] = useState(null);
  const [pestana, setPestana] = useState('inventario');
  const [sesionId, setSesionId] = useState(0);
  const tokenRef = useRef(null);

  useEffect(() => {
    tokenRef.current = tokenInfo;
  }, [tokenInfo]);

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

  const renovarTokenAutomaticamente = async (sesionActual) => {
    if (!sesionActual || !sesionActual.refreshToken) return;

    try {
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

  // Solicita huella biométrica para desbloquear la sesión guardada
  const solicitarHuellaDesbloqueo = async (sesionGuardada) => {
    if (!sesionGuardada) return;

    try {
      const resultado = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verifica tu huella para abrir la app',
        cancelLabel: 'Cancelar',
        disableDeviceFallback: true,
      });

      if (resultado.success) {
        setAppBloqueada(false);
        setMensajeBloqueo('');
        setSesionPendiente(null);
        setTokenInfo(sesionGuardada);
        setPestana('inventario');
        setSesionId((prev) => prev + 1);
        setUsuarioActivo(sesionGuardada.usuario);

        if (sesionGuardada.expiraEn - Date.now() <= MARGEN_RENOVACION_MS) {
          renovarTokenAutomaticamente(sesionGuardada);
        }
      } else {
        setAppBloqueada(true);
        setMensajeBloqueo(
          'Autenticación cancelada. Verifica tu huella para desbloquear la aplicación.'
        );
      }
    } catch (error) {
      setAppBloqueada(true);
      setMensajeBloqueo('No se pudo validar la huella. Intenta nuevamente.');
    }
  };

  // Al abrir la app: revisa si existe sesión activa y pide huella si está registrada
  useEffect(() => {
    const restaurarYVerificarHuella = async () => {
      try {
        const sesionJson = await AsyncStorage.getItem(STORAGE_SESSION_KEY);
        if (!sesionJson) {
          setVerificandoSesion(false);
          return;
        }

        const sesionGuardada = JSON.parse(sesionJson);
        if (!sesionGuardada?.usuario) {
          await AsyncStorage.removeItem(STORAGE_SESSION_KEY);
          setVerificandoSesion(false);
          return;
        }

        const tieneHardware = await LocalAuthentication.hasHardwareAsync();
        const tieneHuellaRegistrada = await LocalAuthentication.isEnrolledAsync();

        if (tieneHardware && tieneHuellaRegistrada) {
          setSesionPendiente(sesionGuardada);
          setAppBloqueada(true);
          setVerificandoSesion(false);
          await solicitarHuellaDesbloqueo(sesionGuardada);
        } else {
          // Si el teléfono no tiene biometría registrada, restaura la sesión
          setTokenInfo(sesionGuardada);
          setUsuarioActivo(sesionGuardada.usuario);
          setVerificandoSesion(false);
        }
      } catch (error) {
        console.log('Error al restaurar sesión:', error.message);
        setVerificandoSesion(false);
      }
    };

    restaurarYVerificarHuella();
  }, []);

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

  const handleLoginSuccess = async (user) => {
    const nuevaSesion = crearDatosToken(user);
    try {
      await AsyncStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(nuevaSesion));
    } catch (error) {
      console.log('No se pudo guardar la sesión local:', error.message);
    }
    setAppBloqueada(false);
    setSesionPendiente(null);
    setMensajeBloqueo('');
    setTokenInfo(nuevaSesion);
    setPestana('inventario');
    setSesionId((prev) => prev + 1);
    setUsuarioActivo(user);
  };

  const cerrarSesionCompleta = async () => {
    try {
      supabase.auth.stopAutoRefresh();
      await AsyncStorage.removeItem(STORAGE_SESSION_KEY);
      await supabase.auth.signOut();
    } catch (error) {
      console.log('Aviso al cerrar sesión:', error.message);
    } finally {
      setAppBloqueada(false);
      setSesionPendiente(null);
      setMensajeBloqueo('');
      setTokenInfo(null);
      setPestana('inventario');
      setUsuarioActivo(null);
    }
  };

  const handleSalir = () => {
    Alert.alert('Cerrar sesión', '¿Deseas salir de tu cuenta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: cerrarSesionCompleta,
      },
    ]);
  };

  // Pantalla de carga inicial mientras revisa AsyncStorage
  if (verificandoSesion) {
    return (
      <View style={styles.lockContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={styles.loadingText}>Verificando sesión...</Text>
      </View>
    );
  }

  // Pantalla "App bloqueada" si cancela la huella al abrir la app
  if (appBloqueada && sesionPendiente) {
    return (
      <View style={styles.lockContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
        <View style={styles.lockCard}>
          <Text style={styles.lockTitle}>App bloqueada</Text>
          <Text style={styles.lockUser}>
            Cuenta: {sesionPendiente.usuario?.usuario}
          </Text>
          <Text style={styles.lockMessage}>
            {mensajeBloqueo ||
              'Confirma tu huella registrada para continuar.'}
          </Text>

          <TouchableOpacity
            style={styles.unlockBtn}
            onPress={() => solicitarHuellaDesbloqueo(sesionPendiente)}
          >
            <Text style={styles.unlockBtnText}>Desbloquear con huella</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.lockLogoutBtn}
            onPress={cerrarSesionCompleta}
          >
            <Text style={styles.lockLogoutText}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!usuarioActivo) {
    return <AuthScreen key={`auth-${sesionId}`} onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

      {/* Barra superior */}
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
          <InventarioScreen key={`inv-${usuarioActivo.usuario}-${sesionId}`} />
        ) : (
          <SensoresScreen
            key={`sen-${usuarioActivo.usuario}-${sesionId}`}
            usuario={usuarioActivo}
          />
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
  lockContainer: {
    flex: 1,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    color: '#e2e8f0',
    marginTop: 12,
    fontSize: 15,
  },
  lockCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    elevation: 4,
  },
  lockTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#dc2626',
    marginBottom: 6,
  },
  lockUser: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 10,
  },
  lockMessage: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  unlockBtn: {
    width: '100%',
    backgroundColor: '#1E466E',
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  unlockBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  lockLogoutBtn: {
    width: '100%',
    backgroundColor: '#fee2e2',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
  },
  lockLogoutText: {
    color: '#b91c1c',
    fontWeight: 'bold',
    fontSize: 14,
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