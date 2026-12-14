import * as LocalAuthentication from 'expo-local-authentication';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../supabaseClient';

export default function AuthScreen({ onLoginSuccess }) {
  const [esRegistro, setEsRegistro] = useState(false);
  const [cargando, setCargando] = useState(false);

  // Campos de Login
  const [loginUsuario, setLoginUsuario] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [errorLogin, setErrorLogin] = useState('');

  // Campos de Registro
  const [usuario, setUsuario] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [repitePassword, setRepitePassword] = useState('');

  // Errores por campo en Registro
  const [erroresCampo, setErroresCampo] = useState({
    usuario: '',
    correo: '',
    password: '',
    repitePassword: '',
  });

  // Validación de contraseña (8+ caracteres y bloqueo de "12345678")
  const validarPassword = (valor) => {
    if (valor === '12345678') {
      return 'Error de contraseña';
    }
    if (valor.length > 0 && valor.length < 8) {
      return 'Error de contraseña: mínimo 8 caracteres';
    }
    return '';
  };

  const handlePasswordChange = (texto) => {
    setPassword(texto);
    setErroresCampo((prev) => ({
      ...prev,
      password: validarPassword(texto),
    }));
  };

  // --- REGISTRO EN SUPABASE ---
  const handleRegistro = async () => {
    const nuevosErrores = {
      usuario: '',
      correo: '',
      password: '',
      repitePassword: '',
    };
    let hayError = false;

    if (!usuario.trim()) {
      nuevosErrores.usuario = 'Ingresa un nombre de usuario';
      hayError = true;
    }

    if (!correo.trim() || !correo.includes('@')) {
      nuevosErrores.correo = 'Ingresa un correo válido';
      hayError = true;
    }

    if (!password) {
      nuevosErrores.password = 'Error de contraseña: campo obligatorio';
      hayError = true;
    } else if (password === '12345678') {
      nuevosErrores.password = 'Error de contraseña';
      hayError = true;
    } else if (password.length < 8) {
      nuevosErrores.password = 'Error de contraseña: mínimo 8 caracteres';
      hayError = true;
    }

    if (password !== repitePassword) {
      nuevosErrores.repitePassword = 'Las contraseñas no coinciden';
      hayError = true;
    }

    setErroresCampo(nuevosErrores);
    if (hayError) return;

    setCargando(true);
    try {
      const { error } = await supabase.from('usuarios').insert([
        {
          usuario: usuario.trim(),
          correo: correo.trim().toLowerCase(),
          password: password,
        },
      ]);

      if (error) {
        if (error.code === '23505') {
          Alert.alert('Usuario existente', 'El nombre de usuario o correo ya está registrado.');
        } else {
          Alert.alert('Error al registrar', error.message);
        }
        return;
      }

      Alert.alert('Cuenta creada', 'Tu cuenta fue guardada. Ahora inicia sesión.');
      setLoginUsuario(usuario.trim());
      setLoginPassword('');
      setUsuario('');
      setCorreo('');
      setPassword('');
      setRepitePassword('');
      setEsRegistro(false);
    } catch (err) {
      Alert.alert('Error de conexión', err.message);
    } finally {
      setCargando(false);
    }
  };

  // --- VERIFICACIÓN CON HUELLA DACTILAR ---
  const verificarHuella = async () => {
    const tieneSensor = await LocalAuthentication.hasHardwareAsync();
    const tieneHuellas = await LocalAuthentication.isEnrolledAsync();

    if (!tieneSensor || !tieneHuellas) {
      Alert.alert(
        'Huella no disponible',
        'Tu teléfono no tiene sensor de huella o no has registrado una huella en los Ajustes del dispositivo.'
      );
      return false;
    }

    const resultado = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Coloca tu huella dactilar para ingresar',
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar PIN del teléfono',
      disableDeviceFallback: false,
    });

    return resultado.success;
  };

  // --- INICIO DE SESIÓN CON SUPABASE + HUELLA ---
  const handleLogin = async () => {
    setErrorLogin('');

    if (!loginUsuario.trim() || !loginPassword) {
      setErrorLogin('La combinación de credenciales no tiene una cuenta activa');
      return;
    }

    setCargando(true);
    try {
      const identificador = loginUsuario.trim();

      const { data, error } = await supabase
        .from('usuarios')
        .select('*')
        .eq('password', loginPassword)
        .or(`usuario.ilike.${identificador},correo.ilike.${identificador}`);

      if (error || !data || data.length === 0) {
        setErrorLogin('La combinación de credenciales no tiene una cuenta activa');
        return;
      }

      const usuarioEncontrado = data[0];

      // Solicitar huella dactilar antes de permitir el acceso
      const huellaValida = await verificarHuella();
      if (!huellaValida) {
        setErrorLogin('Verificación con huella dactilar cancelada o no reconocida');
        return;
      }

      if (onLoginSuccess) {
        onLoginSuccess(usuarioEncontrado);
      }
    } catch (err) {
      setErrorLogin('Error al conectar con el servidor');
    } finally {
      setCargando(false);
    }
  };

  const cambiarVista = () => {
    setErrorLogin('');
    setErroresCampo({ usuario: '', correo: '', password: '', repitePassword: '' });
    setEsRegistro(!esRegistro);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {!esRegistro ? (
          /* ================= PANTALLA INICIAR SESIÓN ================= */
          <View style={styles.formWrapper}>
            <Text style={styles.title}>Control de Inventario</Text>
            <Text style={styles.subtitle}>Inicia sesión para gestionar tus productos.</Text>

            <Text style={styles.label}>Usuario</Text>
            <TextInput
              style={styles.input}
              value={loginUsuario}
              onChangeText={setLoginUsuario}
              placeholderTextColor="#6B7280"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              style={styles.input}
              value={loginPassword}
              onChangeText={setLoginPassword}
              secureTextEntry
              placeholderTextColor="#6B7280"
            />

            {errorLogin !== '' && (
              <View style={styles.bannerError}>
                <Text style={styles.bannerErrorText}>{errorLogin}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.button, cargando && styles.buttonDisabled]}
              onPress={handleLogin}
              disabled={cargando}
            >
              {cargando ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Entrar</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={cambiarVista} style={styles.linkContainer}>
              <Text style={styles.linkText}>¿No tienes cuenta? Regístrate</Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* ================= PANTALLA CREAR CUENTA ================= */
          <View style={styles.formWrapper}>
            <Text style={styles.title}>Crear cuenta</Text>
            <Text style={styles.subtitle}>Tu inventario estará siempre seguro.</Text>

            <Text style={styles.label}>Usuario</Text>
            <TextInput
              style={[styles.input, erroresCampo.usuario && styles.inputError]}
              value={usuario}
              onChangeText={(t) => {
                setUsuario(t);
                if (erroresCampo.usuario) {
                  setErroresCampo((p) => ({ ...p, usuario: '' }));
                }
              }}
              autoCapitalize="none"
            />
            {erroresCampo.usuario !== '' && (
              <Text style={styles.fieldErrorText}>{erroresCampo.usuario}</Text>
            )}

            <Text style={styles.label}>Correo</Text>
            <TextInput
              style={[styles.input, erroresCampo.correo && styles.inputError]}
              value={correo}
              onChangeText={(t) => {
                setCorreo(t);
                if (erroresCampo.correo) {
                  setErroresCampo((p) => ({ ...p, correo: '' }));
                }
              }}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            {erroresCampo.correo !== '' && (
              <Text style={styles.fieldErrorText}>{erroresCampo.correo}</Text>
            )}

            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              style={[styles.input, erroresCampo.password && styles.inputError]}
              value={password}
              onChangeText={handlePasswordChange}
              secureTextEntry
            />
            {erroresCampo.password !== '' && (
              <Text style={styles.fieldErrorText}>{erroresCampo.password}</Text>
            )}

            <Text style={styles.label}>Repite la contraseña</Text>
            <TextInput
              style={[styles.input, erroresCampo.repitePassword && styles.inputError]}
              value={repitePassword}
              onChangeText={(t) => {
                setRepitePassword(t);
                if (erroresCampo.repitePassword) {
                  setErroresCampo((p) => ({ ...p, repitePassword: '' }));
                }
              }}
              secureTextEntry
            />
            {erroresCampo.repitePassword !== '' && (
              <Text style={styles.fieldErrorText}>{erroresCampo.repitePassword}</Text>
            )}

            <TouchableOpacity
              style={[styles.button, cargando && styles.buttonDisabled]}
              onPress={handleRegistro}
              disabled={cargando}
            >
              {cargando ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Crear cuenta</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={cambiarVista} style={styles.linkContainer}>
              <Text style={styles.linkText}>¿Ya tienes cuenta? Inicia sesión</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  formWrapper: {
    width: '100%',
  },
  title: {
    fontSize: 34,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 18,
    color: '#D1D5DB',
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#1F242D',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: '#FFFFFF',
  },
  inputError: {
    borderColor: '#EF4444',
    borderWidth: 1.5,
  },
  fieldErrorText: {
    color: '#F87171',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 5,
  },
  bannerError: {
    backgroundColor: '#FDE8E8',
    borderLeftWidth: 4,
    borderLeftColor: '#9B1C1C',
    borderRadius: 8,
    padding: 14,
    marginTop: 18,
  },
  bannerErrorText: {
    color: '#7F1D1D',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  button: {
    backgroundColor: '#1E466E',
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  linkContainer: {
    marginTop: 22,
    alignItems: 'center',
  },
  linkText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
});