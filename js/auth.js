// js/auth.js (persistencia de sesión al refrescar)
const CLAVE_SESION_STORAGE = 'xaherca_sesion_usuario';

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

function limpiarSesionLocal() {
  try {
    localStorage.removeItem(CLAVE_SESION_STORAGE);
  } catch (e) {
    console.warn('No se pudo limpiar la sesión:', e);
  }
}

async function restaurarSesionAlCargar() {
  try {
    const raw = localStorage.getItem(CLAVE_SESION_STORAGE);
    if (!raw) return false;

    const sesion = JSON.parse(raw);
    if (!sesion || !sesion.usuario || !sesion.usuario.id) {
      limpiarSesionLocal();
      return false;
    }

    // Revalida el usuario en Supabase por si cambió su rol, datos o estado activo
    const { data: usrActualizado, error } = await db
      .from('usuarios')
      .select('*')
      .eq('id', sesion.usuario.id)
      .maybeSingle();

    if (error || !usrActualizado || usrActualizado.activo === false) {
      limpiarSesionLocal();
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
    if (typeof permisosUsuarioActual !== 'undefined') {
      permisosUsuarioActual = permisosActivos;
    }
    window.permisosUsuarioActual = permisosActivos;

    guardarSesionLocal(usrActualizado, permisosActivos);
    return true;
  } catch (e) {
    console.error('Error al restaurar sesión:', e);
    return false;
  }
}

function cerrarSesionUsuario() {
  usuarioActual = null;
  if (typeof permisosUsuarioActual !== 'undefined') {
    permisosUsuarioActual = [];
  }
  window.permisosUsuarioActual = [];
  limpiarSesionLocal();
  if (typeof mostrarLogin === 'function') {
    mostrarLogin();
  } else {
    location.reload();
  }
}
