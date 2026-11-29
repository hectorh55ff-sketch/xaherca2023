// js/productos.js

if (typeof formatoVES !== 'function') {
  window.formatoVES = function (monto) {
    return 'Bs. ' + Number(monto || 0).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4
    });
  };
}

let _canalRealtimeProductos = null;
let _subpestanaProductosActiva = 'sku';

function _formatoUSD(valor) {
  const num = Number(valor || 0);
  return `$ ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

function _formatoBsLocal(valor) {
  const num = Number(valor || 0);
  return formatoVES(num);
}

function _escapar(txt) {
  return String(txt ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _esUuidValido(valor) {
  return typeof valor === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(valor.trim());
}

function _obtenerSkuProducto(p) {
  if (!p) return '';
  return p.codigo_sku || p.sku || '';
}

function _obtenerDatosEmpaqueProducto(p) {
  const unidadesPorCaja = Math.max(1, parseInt(p?.unidades_por_caja, 10) || 1);
  const tipoEmpaque = (p?.tipo_empaque || (p?.es_caja === false ? 'Unidad' : 'Caja')).trim();
  const esCaja = (tipoEmpaque.toLowerCase() !== 'unidad') && unidadesPorCaja > 1;
  return {
    esCaja,
    tipoEmpaque,
    unidadesPorCaja
  };
}

function _extraerEtiquetaUsuario(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const candidatos = [
    obj.nombre_completo,
    obj.nombre,
    obj.full_name,
    obj.usuario,
    obj.username,
    obj.user_metadata?.nombre_completo,
    obj.user_metadata?.nombre,
    obj.user_metadata?.full_name,
    obj.user_metadata?.name,
    obj.email
  ];
  for (const val of candidatos) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

async function _obtenerUsuarioActualNombre() {
  const candidatosGlobales = [
    typeof usuarioActual !== 'undefined' ? usuarioActual : null,
    typeof window !== 'undefined' ? window.usuarioActual : null,
    typeof window !== 'undefined' ? window.perfilActual : null,
    typeof window !== 'undefined' ? window.currentUser : null
  ];

  for (const g of candidatosGlobales) {
    const nombre = _extraerEtiquetaUsuario(g);
    if (nombre) return nombre;
  }

  try {
    if (typeof db !== 'undefined' && db.auth && typeof db.auth.getUser === 'function') {
      const { data } = await db.auth.getUser();
      const authUser = data?.user || null;
      if (authUser) {
        const metaNombre = _extraerEtiquetaUsuario(authUser);

        for (const tabla of ['perfiles', 'usuarios', 'profiles']) {
          try {
            let resPerfil = await db.from(tabla).select('*').eq('id', authUser.id).maybeSingle();
            if (!resPerfil?.data && authUser.email) {
              resPerfil = await db.from(tabla).select('*').eq('email', authUser.email).maybeSingle();
            }
            const nombreTabla = _extraerEtiquetaUsuario(resPerfil?.data);
            if (nombreTabla) return nombreTabla;
          } catch (_) {
            // Continuar con el siguiente candidato
          }
        }

        if (metaNombre) return metaNombre;
      }
    }
  } catch (_) {
    // Fallback abajo
  }

  return 'Administrador';
}

function _obtenerHoraActualTexto() {
  const ahora = new Date();
  const hh = String(ahora.getHours()).padStart(2, '0');
  const min = String(ahora.getMinutes()).padStart(2, '0');
  const ss = String(ahora.getSeconds()).padStart(2, '0');
  return `${hh}:${min}:${ss}`;
}

function _obtenerFechaHoraActualTexto() {
  const ahora = new Date();
  const yyyy = ahora.getFullYear();
  const mm = String(ahora.getMonth() + 1).padStart(2, '0');
  const dd = String(ahora.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${_obtenerHoraActualTexto()}`;
}

function _obtenerFechaHoyLocalFallback() {
  const ahora = new Date();
  const yyyy = ahora.getFullYear();
  const mm = String(ahora.getMonth() + 1).padStart(2, '0');
  const dd = String(ahora.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function _sumarDiasAFecha(fechaStr, dias) {
  const d = parseInt(dias, 10) || 0;
  if (!fechaStr) return '';
  const partes = String(fechaStr).slice(0, 10).split('-').map(Number);
  if (partes.length !== 3 || partes.some(Number.isNaN)) return '';
  const dt = new Date(partes[0], partes[1] - 1, partes[2]);
  dt.setDate(dt.getDate() + d);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function _diasEntreFechas(fechaBaseStr, fechaObjetivoStr) {
  const p1 = String(fechaBaseStr || '').slice(0, 10).split('-').map(Number);
  const p2 = String(fechaObjetivoStr || '').slice(0, 10).split('-').map(Number);
  if (p1.length !== 3 || p2.length !== 3 || [...p1, ...p2].some(Number.isNaN)) return 0;
  const utc1 = Date.UTC(p1[0], p1[1] - 1, p1[2]);
  const utc2 = Date.UTC(p2[0], p2[1] - 1, p2[2]);
  return Math.round((utc2 - utc1) / 86400000);
}

function iniciarRealtimeProductos() {
  if (_canalRealtimeProductos || typeof db === 'undefined' || typeof db.channel !== 'function') {
    return;
  }

  _canalRealtimeProductos = db
    .channel('sync-productos-casilleros-compras')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'casilleros' }, async () => {
      if (document.getElementById('tabla-casilleros') && typeof cargarCasilleros === 'function') {
        await cargarCasilleros();
      }
      if (document.getElementById('prod-envase-retornable') && typeof _poblarOpcionesEnvaseRetornable === 'function') {
        await _poblarOpcionesEnvaseRetornable();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, async () => {
      if (document.getElementById('tabla-productos') && typeof cargarProductos === 'function') {
        await cargarProductos();
      }
      if ((document.getElementById('compra-producto') || document.getElementById('filtro-compra-producto')) && typeof _poblarSelectProductosCompra === 'function') {
        await _poblarSelectProductosCompra();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'compras' }, async () => {
      if (document.getElementById('tabla-compras') && typeof cargarCompras === 'function') {
        await cargarCompras();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'compra_items' }, async () => {
      if (document.getElementById('tabla-compras') && typeof cargarCompras === 'function') {
        await cargarCompras();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'compra_items_borrador' }, async () => {
      if (document.getElementById('tabla-items-compra-borrador') && typeof _renderizarItemsCompraBorrador === 'function') {
        await _renderizarItemsCompraBorrador();
      }
    })
    .subscribe();
}

window.onTasaActualizadaRealtime = async function () {
  if (document.getElementById('tabla-productos') && typeof cargarProductos === 'function') {
    await cargarProductos();
  }
  if (document.getElementById('compra-tasa')) {
    const tasa = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(false) : null;
    if (tasa) {
      document.getElementById('compra-tasa').value = Number(tasa);
      if (typeof _renderizarItemsCompraBorrador === 'function') {
        await _renderizarItemsCompraBorrador();
      }
    }
  }
};

function _actualizarEstiloSubpestanas() {
  const tabs = [
    { id: 'sku', btnId: 'btn-subtab-sku', panelId: 'subpanel-productos-sku' },
    { id: 'casilleros', btnId: 'btn-subtab-casilleros', panelId: 'subpanel-productos-casilleros' },
    { id: 'compras', btnId: 'btn-subtab-compras', panelId: 'subpanel-productos-compras' }
  ];

  for (const t of tabs) {
    const btn = document.getElementById(t.btnId);
    const panel = document.getElementById(t.panelId);
    const activa = _subpestanaProductosActiva === t.id;

    if (panel) {
      panel.style.display = activa ? 'block' : 'none';
    }
    if (btn) {
      btn.className = activa
        ? 'btn-accion-admin btn-primary-admin'
        : 'btn-accion-admin btn-secundario-admin';
      btn.setAttribute('aria-selected', activa ? 'true' : 'false');
    }
  }
}

async function seleccionarSubpestanaProductos(tab) {
  if (!['sku', 'casilleros', 'compras'].includes(tab)) {
    tab = 'sku';
  }
  _subpestanaProductosActiva = tab;
  _actualizarEstiloSubpestanas();

  if (tab === 'sku' && typeof cargarProductos === 'function') {
    await cargarProductos();
  } else if (tab === 'casilleros' && typeof cargarCasilleros === 'function') {
    await cargarCasilleros();
  } else if (tab === 'compras') {
    if (typeof _poblarSelectProductosCompra === 'function') {
      await _poblarSelectProductosCompra();
    }
    if (typeof cargarCompras === 'function') {
      await cargarCompras();
    }
  }
}

async function cargarModuloProductos() {
  if (typeof inyectarEstilosBotonesAdmin === 'function') {
    inyectarEstilosBotonesAdmin();
  }
  iniciarRealtimeProductos();

  const contenedor = document.getElementById('contenedor-productos');
  if (!contenedor) return;

  if (typeof tienePermiso === 'function' && !tienePermiso('productos_casilleros')) {
    contenedor.innerHTML = '<p>No tienes permisos para ver Productos, Casilleros y Compras.</p>';
    return;
  }

  const htmlSku = typeof obtenerPlantillaSubpestanaSku === 'function'
    ? obtenerPlantillaSubpestanaSku()
    : '<p>Módulo SKU no cargado.</p>';

  const htmlCasilleros = typeof obtenerPlantillaSubpestanaCasilleros === 'function'
    ? obtenerPlantillaSubpestanaCasilleros()
    : '<p>Módulo Casilleros no cargado.</p>';

  const htmlCompras = typeof obtenerPlantillaSubpestanaCompras === 'function'
    ? obtenerPlantillaSubpestanaCompras()
    : '<p>Módulo Compras no cargado.</p>';

  contenedor.innerHTML = `
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;" role="tablist" aria-label="Secciones de Productos y Casilleros">
      <button type="button" id="btn-subtab-sku" role="tab" onclick="seleccionarSubpestanaProductos('sku')">
        Productos (SKU)
      </button>
      <button type="button" id="btn-subtab-casilleros" role="tab" onclick="seleccionarSubpestanaProductos('casilleros')">
        Casilleros
      </button>
      <button type="button" id="btn-subtab-compras" role="tab" onclick="seleccionarSubpestanaProductos('compras')">
        Compras
      </button>
    </div>

    <div id="subpanel-productos-sku">${htmlSku}</div>
    <div id="subpanel-productos-casilleros" style="display:none;">${htmlCasilleros}</div>
    <div id="subpanel-productos-compras" style="display:none;">${htmlCompras}</div>
  `;

  _actualizarEstiloSubpestanas();

  await Promise.all([
    typeof cargarProductos === 'function' ? cargarProductos() : Promise.resolve(),
    typeof cargarCasilleros === 'function' ? cargarCasilleros() : Promise.resolve(),
    typeof _poblarSelectProductosCompra === 'function' ? _poblarSelectProductosCompra() : Promise.resolve(),
    typeof cargarCompras === 'function' ? cargarCompras() : Promise.resolve()
  ]);
}

document.addEventListener('DOMContentLoaded', () => {
  iniciarRealtimeProductos();
  if (document.getElementById('contenedor-productos')) {
    cargarModuloProductos();
  }
});
