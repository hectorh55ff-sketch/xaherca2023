// js/auth.js

const CLAVE_SESION_STORAGE = 'xaherca_sesion_usuario';

let usuarioActual = null;
let permisosUsuarioActual = [];
window.permisosUsuarioActual = permisosUsuarioActual;

const PERMISOS_DISPONIBLES = [
  { clave: 'admin_empresa', etiqueta: 'Administrar Empresa y Tasa' },
  { clave: 'admin_usuarios', etiqueta: 'Administrar Usuarios y Permisos' },
  { clave: 'productos_casilleros', etiqueta: 'Productos y Casilleros' },
  { clave: 'clientes', etiqueta: 'Clientes' },
  { clave: 'pedidos_facturacion', etiqueta: 'Pedidos y Facturación' },
  { clave: 'consolidacion_carga', etiqueta: 'Consolidación de Carga' },
  { clave: 'cobranzas', etiqueta: 'Cobranzas' }
];

function guardarSesionLocal(usuario, permisos = []) {
  try {
    localStorage.setItem(
      CLAVE_SESION_STORAGE,
      JSON.stringify({
        usuario,
        permisos,
        guardado_en: Date.now()
      })
    );
  } catch (e) {
    console.warn('No se pudo guardar la sesión en localStorage:', e);
  }
}

function leerSesionLocal() {
  try {
    const raw = localStorage.getItem(CLAVE_SESION_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.usuario || !parsed.usuario.id) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function limpiarSesionLocal() {
  try {
    localStorage.removeItem(CLAVE_SESION_STORAGE);
  } catch (e) {
    console.warn('No se pudo limpiar la sesión:', e);
  }
}

function tienePermiso(clavePermiso) {
  if (!usuarioActual) return false;
  if (usuarioActual.rol === 'admin') return true;
  const lista = Array.isArray(window.permisosUsuarioActual)
    ? window.permisosUsuarioActual
    : permisosUsuarioActual;
  return Array.isArray(lista) && lista.includes(clavePermiso);
}

function aplicarEstadoSesionEnUI() {
  const pantallaLogin = document.getElementById('pantalla-login');
  const appPrincipal = document.getElementById('app-principal');
  const etiquetaUsr = document.getElementById('usuario-logueado-info');

  if (usuarioActual) {
    if (pantallaLogin) pantallaLogin.style.display = 'none';
    if (appPrincipal) appPrincipal.style.display = 'block';
    if (etiquetaUsr) {
      etiquetaUsr.textContent = `${usuarioActual.nombre || usuarioActual.usuario} (${usuarioActual.usuario})`;
    }
  } else {
    if (pantallaLogin) pantallaLogin.style.display = 'flex';
    if (appPrincipal) appPrincipal.style.display = 'none';
    if (etiquetaUsr) {
      etiquetaUsr.textContent = '';
    }
  }
}

async function restaurarSesionAlCargar() {
  const sesion = leerSesionLocal();
  if (!sesion) {
    usuarioActual = null;
    permisosUsuarioActual = [];
    window.permisosUsuarioActual = [];
    return false;
  }

  usuarioActual = sesion.usuario;
  permisosUsuarioActual = Array.isArray(sesion.permisos) ? sesion.permisos : [];
  window.permisosUsuarioActual = permisosUsuarioActual;

  if (typeof db === 'undefined' || !db || typeof db.from !== 'function') {
    return true;
  }

  try {
    const { data: usrActualizado, error } = await db
      .from('usuarios')
      .select('*')
      .eq('id', sesion.usuario.id)
      .maybeSingle();

    if (error) {
      console.warn('No se pudo revalidar sesión en línea, usando caché local:', error.message);
      return true;
    }

    if (!usrActualizado || usrActualizado.activo === false) {
      cerrarSesionLocal();
      return false;
    }

    const { data: permsDB } = await db
      .from('permisos_usuario')
      .select('clave_permiso, habilitado')
      .eq('usuario_id', usrActualizado.id);

    const permisosActivos = Array.isArray(permsDB)
      ? permsDB.filter(p => p.habilitado !== false).map(p => p.clave_permiso)
      : (sesion.permisos || []);

    usuarioActual = usrActualizado;
    permisosUsuarioActual = permisosActivos;
    window.permisosUsuarioActual = permisosActivos;

    guardarSesionLocal(usrActualizado, permisosActivos);
    return true;
  } catch (e) {
    console.warn('Error al revalidar sesión al cargar:', e);
    return true;
  }
}

function cerrarSesionLocal() {
  usuarioActual = null;
  permisosUsuarioActual = [];
  window.permisosUsuarioActual = [];
  limpiarSesionLocal();
  aplicarEstadoSesionEnUI();
}

function cerrarSesion() {
  cerrarSesionLocal();
  const inputUsuario = document.getElementById('login-usuario');
  const inputClave = document.getElementById('login-clave');
  const msgError = document.getElementById('login-error');
  if (inputUsuario) inputUsuario.value = '';
  if (inputClave) inputClave.value = '';
  if (msgError) msgError.textContent = '';
}

const cerrarSesionUsuario = cerrarSesion;

function _obtenerClaveGuardada(usr) {
  if (!usr || typeof usr !== 'object') return '';
  return String(usr.clave_hash ?? usr.clave ?? usr.password ?? '').trim();
}

async function iniciarSesion(event) {
  if (event) event.preventDefault();

  const inputUsr = document.getElementById('login-usuario');
  const inputClave = document.getElementById('login-clave');
  const msgError = document.getElementById('login-error');
  const btnSubmit = event && event.target ? event.target.querySelector('button[type="submit"]') : null;

  if (msgError) msgError.textContent = '';

  if (typeof db === 'undefined' || !db || typeof db.from !== 'function') {
    if (msgError) msgError.textContent = 'Error de configuración: no se inicializó la conexión con Supabase (db).';
    return;
  }

  const usuarioTexto = inputUsr ? inputUsr.value.trim() : '';
  const claveTexto = inputClave ? inputClave.value.trim() : '';

  if (!usuarioTexto || !claveTexto) {
    if (msgError) msgError.textContent = 'Ingresa tu usuario y contraseña.';
    return;
  }

  try {
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = 'Validando...';
    }

    const { data: usr, error } = await db
      .from('usuarios')
      .select('*')
      .eq('usuario', usuarioTexto)
      .maybeSingle();

    if (error) {
      console.error('Error consultando usuarios:', error);
      if (msgError) msgError.textContent = 'Error al consultar usuario: ' + error.message;
      return;
    }

    if (!usr) {
      if (msgError) msgError.textContent = 'Usuario o contraseña incorrectos.';
      return;
    }

    if (usr.activo === false) {
      if (msgError) msgError.textContent = 'Este usuario se encuentra desactivado.';
      return;
    }

    const claveGuardada = _obtenerClaveGuardada(usr);
    if (claveGuardada && claveGuardada !== claveTexto) {
      if (msgError) msgError.textContent = 'Usuario o contraseña incorrectos.';
      return;
    }

    let permisosActivos = [];
    const { data: permsDB, error: permsError } = await db
      .from('permisos_usuario')
      .select('clave_permiso, habilitado')
      .eq('usuario_id', usr.id);

    if (!permsError && Array.isArray(permsDB)) {
      permisosActivos = permsDB
        .filter(p => p.habilitado !== false)
        .map(p => p.clave_permiso);
    }

    usuarioActual = usr;
    permisosUsuarioActual = permisosActivos;
    window.permisosUsuarioActual = permisosActivos;

    guardarSesionLocal(usr, permisosActivos);
    aplicarEstadoSesionEnUI();

    if (typeof refrescarHeaderEmpresaYTasa === 'function') {
      await refrescarHeaderEmpresaYTasa(true);
    }
    if (typeof cargarModuloAdmin === 'function') {
      await cargarModuloAdmin();
    }
  } catch (err) {
    console.error('Excepción en iniciarSesion:', err);
    if (msgError) {
      msgError.textContent = 'Ocurrió un error al iniciar sesión: ' + (err && err.message ? err.message : err);
    }
  } finally {
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Entrar';
    }
  }
}

window.iniciarSesion = iniciarSesion;
window.cerrarSesion = cerrarSesion;
window.cerrarSesionUsuario = cerrarSesionUsuario;

document.addEventListener('DOMContentLoaded', async () => {
  if (typeof inyectarEstilosBotonesAdmin === 'function') {
    inyectarEstilosBotonesAdmin();
  }

  const restaurada = await restaurarSesionAlCargar();
  aplicarEstadoSesionEnUI();

  if (typeof db !== 'undefined' && db && typeof db.from === 'function') {
    if (typeof refrescarHeaderEmpresaYTasa === 'function') {
      await refrescarHeaderEmpresaYTasa(true);
    }

    if (restaurada && typeof cargarModuloAdmin === 'function') {
      await cargarModuloAdmin();
    }
  }
});
