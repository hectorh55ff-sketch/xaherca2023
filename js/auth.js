// js/auth.js
let usuarioActual = null;
let permisosActuales = new Set();

const PERMISOS_DISPONIBLES = [
  { clave: 'admin_empresa', etiqueta: 'Editar empresa, logos y tasa del día' },
  { clave: 'admin_usuarios', etiqueta: 'Crear usuarios y gestionar permisos' },
  { clave: 'ver_productos', etiqueta: 'Ver productos, precios y casilleros' },
  { clave: 'gestionar_productos', etiqueta: 'Crear/editar productos, stock y casilleros' },
  { clave: 'ver_clientes', etiqueta: 'Ver clientes' },
  { clave: 'gestionar_clientes', etiqueta: 'Crear/editar clientes y crédito' },
  { clave: 'cargar_pedidos', etiqueta: 'Cargar pedidos de ventas' },
  { clave: 'facturar_pedidos', etiqueta: 'Confirmar pedidos y emitir facturas' },
  { clave: 'consolidar_carga', etiqueta: 'Consolidar carga, asignar transporte y ver SKUs' },
  { clave: 'registrar_cobranzas', etiqueta: 'Registrar cobranzas y abonos' }
];

function tienePermiso(clave) {
  if (!usuarioActual) return false;
  if (usuarioActual.rol === 'admin') return true;
  return permisosActuales.has(clave);
}

async function iniciarSesion(event) {
  event.preventDefault();
  const usuarioInput = document.getElementById('login-usuario').value.trim();
  const claveInput = document.getElementById('login-clave').value.trim();
  const msgError = document.getElementById('login-error');
  msgError.textContent = '';

  const { data: user, error } = await db
    .from('usuarios')
    .select('id, nombre, usuario, clave_hash, rol, activo')
    .eq('usuario', usuarioInput)
    .eq('activo', true)
    .maybeSingle();
  console.log('Login debug:', { usuarioInput, claveInput, user, error });

  if (error || !user || user.clave_hash !== claveInput) {
    msgError.textContent = 'Usuario o contraseña incorrectos.';
    return;
  }

  usuarioActual = user;
  permisosActuales.clear();

  const { data: perms } = await db
    .from('permisos_usuario')
    .select('clave_permiso, habilitado')
    .eq('usuario_id', user.id)
    .eq('habilitado', true);

  (perms || []).forEach(p => permisosActuales.add(p.clave_permiso));

  document.getElementById('pantalla-login').style.display = 'none';
  document.getElementById('app-principal').style.display = 'block';
  document.getElementById('usuario-logueado-info').textContent = `${user.nombre} (${user.rol})`;

  aplicarPermisosEnMenu();
  if (typeof cargarModuloAdmin === 'function') {
    cargarModuloAdmin();
  }
}

function cerrarSesion() {
  usuarioActual = null;
  permisosActuales.clear();
  document.getElementById('login-clave').value = '';
  document.getElementById('app-principal').style.display = 'none';
  document.getElementById('pantalla-login').style.display = 'flex';
}

function aplicarPermisosEnMenu() {
  document.getElementById('btn-nav-admin').style.display =
    (tienePermiso('admin_empresa') || tienePermiso('admin_usuarios')) ? 'inline-block' : 'none';
  document.getElementById('btn-nav-productos').style.display =
    (tienePermiso('ver_productos') || tienePermiso('gestionar_productos')) ? 'inline-block' : 'none';
  document.getElementById('btn-nav-clientes').style.display =
    (tienePermiso('ver_clientes') || tienePermiso('gestionar_clientes')) ? 'inline-block' : 'none';
  document.getElementById('btn-nav-pedidos').style.display =
    (tienePermiso('cargar_pedidos') || tienePermiso('facturar_pedidos')) ? 'inline-block' : 'none';
  document.getElementById('btn-nav-consolidacion').style.display =
    tienePermiso('consolidar_carga') ? 'inline-block' : 'none';
  document.getElementById('btn-nav-cobranzas').style.display =
    tienePermiso('registrar_cobranzas') ? 'inline-block' : 'none';
}
