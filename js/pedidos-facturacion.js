// js/pedidos-facturacion.js

let _pfSubpestanaActiva = 'pedidos';
let _pfCatalogoClientes = [];
let _pfCatalogoProductos = [];
let _pfMapaCategorias = {};
let _pfMapaCasilleros = {};
let _pfPedidosCache = [];
let _pfFacturasCache = [];

let _pfClienteActual = null;
let _pfProductoSeleccionado = null;
let _pfModoVentaSeleccionado = 'bulto';
let _pfCategoriaFiltro = 'Todo';
let _pfItemsPedido = [];

let _pfPedidoEditandoFacturacion = null;
let _pfItemsEdicionFacturacion = [];

window.PF_EMAIL_ENDPOINT = window.PF_EMAIL_ENDPOINT || '';

function _esPantallaMovilPf() {
  return typeof window !== 'undefined' && window.innerWidth <= 768;
}

function _clienteDbPf() {
  try {
    if (typeof db !== 'undefined' && db && typeof db.from === 'function') {
      window.db = db;
      return db;
    }
  } catch (_) {}
  if (window.db && typeof window.db.from === 'function') return window.db;
  if (window.supabaseClient && typeof window.supabaseClient.from === 'function') return window.supabaseClient;
  if (window.supabase && typeof window.supabase.from === 'function') return window.supabase;
  return null;
}

function _parsearNumeroPf(val, def = 0) {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : def;
  }
  if (val === undefined || val === null || val === '') return def;
  const limpio = String(val)
    .replace(/\s+/g, '')
    .replace(/[^0-9.,-]/g, '');
  if (!limpio) return def;

  let normalizado = limpio;
  if (limpio.includes(',') && limpio.includes('.')) {
    if (limpio.lastIndexOf(',') > limpio.lastIndexOf('.')) {
      normalizado = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      normalizado = limpio.replace(/,/g, '');
    }
  } else if (limpio.includes(',')) {
    normalizado = limpio.replace(',', '.');
  }

  const num = Number(normalizado);
  return Number.isFinite(num) ? num : def;
}

function _escaparPf(valor) {
  if (typeof _escapar === 'function') return _escapar(valor);
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _escaparJsStrPf(valor) {
  return String(valor ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '&#39;')
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, ' ');
}

function _usdPf(num) {
  const v = _parsearNumeroPf(num, 0);
  if (typeof _formatoUSD === 'function') return _formatoUSD(v);
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _bsPf(num, decimales = 2) {
  const v = _parsearNumeroPf(num, 0);
  if (decimales === 4) {
    return 'Bs. ' + v.toLocaleString('es-VE', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  }
  if (typeof _formatoBs === 'function') return _formatoBs(v);
  return 'Bs. ' + v.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _extraerInfoUsuarioPf() {
  let nombre = '';
  let rol = '';

  const objetosCandidatos = [
    window.usuarioActual,
    window.sesionActual?.usuario,
    window.sesionActual,
    window.usuarioLogueado,
    window.currentUser
  ];

  for (const c of objetosCandidatos) {
    if (!c) continue;
    if (typeof c === 'string' && c.trim() && !nombre) {
      nombre = c.trim();
    } else if (typeof c === 'object') {
      const n = c.nombre || c.usuario || c.username || c.email || c.correo;
      const r = c.rol || c.role || c.perfil || c.tipo_usuario || c.nivel || c.cargo;
      if (n && String(n).trim() && !nombre) nombre = String(n).trim();
      if (r && String(r).trim() && !rol) rol = String(r).trim();
    }
  }

  if (!rol && typeof window.rolActual === 'string') rol = window.rolActual.trim();

  try {
    const claves = [
      'usuario_activo',
      'sesion_usuario',
      'usuario_actual',
      'rol_usuario',
      'usuario_rol',
      'user_role'
    ];
    for (const k of claves) {
      const raw = localStorage.getItem(k) || sessionStorage.getItem(k);
      if (!raw) continue;
      if (raw.trim().startsWith('{')) {
        const p = JSON.parse(raw);
        const n = p?.nombre || p?.usuario || p?.username || p?.email || p?.correo;
        const r = p?.rol || p?.role || p?.perfil || p?.tipo_usuario || p?.nivel || p?.cargo;
        if (n && String(n).trim() && !nombre) nombre = String(n).trim();
        if (r && String(r).trim() && !rol) rol = String(r).trim();
      } else if (raw.trim()) {
        if (k.includes('rol') || k.includes('role')) {
          if (!rol) rol = raw.trim();
        } else if (!nombre) {
          nombre = raw.trim();
        }
      }
    }
  } catch (_) {}

  const elInfo = document.getElementById('usuario-logueado-info');
  if (elInfo && elInfo.textContent && elInfo.textContent.trim()) {
    const txt = elInfo.textContent.trim();
    if (!nombre) nombre = txt;
    if (!rol) {
      const matchRol = txt.match(/\(([^)]+)\)|\b(admin|administrador|vendedor|gerente|supervisor)\b/i);
      if (matchRol) rol = (matchRol[1] || matchRol[2] || '').trim();
    }
  }

  return {
    nombre: nombre || 'Usuario del sistema',
    rol: rol || 'vendedor'
  };
}

function _usuarioActualPf() {
  return _extraerInfoUsuarioPf().nombre;
}

function _esAdministradorPf() {
  if (typeof window.esAdmin === 'boolean') return window.esAdmin;
  if (typeof window.esAdministrador === 'boolean') return window.esAdministrador;
  if (typeof window.puedeFacturarPedidos === 'boolean') return window.puedeFacturarPedidos;

  const { rol, nombre } = _extraerInfoUsuarioPf();
  const r = String(rol || '').trim().toLowerCase();
  const n = String(nombre || '').trim().toLowerCase();

  const rolesAdmin = [
    'admin',
    'administrador',
    'administrator',
    'superadmin',
    'super_admin',
    'gerencia',
    'gerente',
    'facturacion',
    'facturación'
  ];

  if (rolesAdmin.some(item => r === item || r.includes(item))) {
    return true;
  }

  if (n.includes('admin') || n.includes('gerencia')) {
    return true;
  }

  return false;
}

function _fechaHoraPf(isoOrDate) {
  if (!isoOrDate) return '—';
  const f = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(f.getTime())) return String(isoOrDate);
  return f.toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function _fechaLocalIsoPf(dateObj = new Date()) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function _extraerFechaIsoDeRegistroPf(obj, campos = []) {
  const listaCampos = campos.length
    ? campos
    : ['fecha_creacion', 'fecha_emision', 'created_at', 'fecha'];
  let raw = null;
  for (const c of listaCampos) {
    if (obj && obj[c]) {
      raw = obj[c];
      break;
    }
  }
  if (!raw) return '';
  if (typeof raw === 'string') {
    const matchYmd = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (matchYmd && matchYmd[1]) {
      if (!raw.includes('T') && !raw.includes(' ')) return matchYmd[1];
    }
  }
  const f = new Date(raw);
  if (Number.isNaN(f.getTime())) return '';
  return _fechaLocalIsoPf(f);
}

function _extraerFechaIsoPedidoPf(ped) {
  return _extraerFechaIsoDeRegistroPf(ped, ['fecha_creacion', 'created_at', 'fecha']);
}

function _extraerFechaIsoFacturaPf(fac) {
  return _extraerFechaIsoDeRegistroPf(fac, ['fecha_emision', 'fecha_creacion', 'created_at', 'fecha']);
}

function _obtenerTasaActivaPf() {
  if (typeof window.tasaActiva === 'number' && window.tasaActiva > 0) return window.tasaActiva;
  if (typeof window.tasaDia === 'number' && window.tasaDia > 0) return window.tasaDia;

  const txtHeader = document.getElementById('tasa-activa-header')?.textContent || '';
  const match = txtHeader.match(/([\d.,]+)\s*$/);
  if (match && match[1]) {
    const val = _parsearNumeroPf(match[1], 0);
    if (val > 0) return val;
  }
  return 1;
}

function _etiquetaEscalaPf(tipo) {
  const t = String(tipo || 'normal').trim().toLowerCase();
  if (t === 'mayorista') return 'Mayorista';
  if (t === 'distribuidor') return 'Distribuidor';
  return 'Normal';
}

function _unidadesPorEmpaqueProductoPf(prod) {
  if (!prod || typeof prod !== 'object') return 1;
  const campos = [
    'unidades_por_empaque',
    'unidades_por_caja',
    'unidades_empaque',
    'unidades_bulto',
    'unidades_por_bulto',
    'factor_empaque',
    'cantidad_por_empaque',
    'cant_por_bulto',
    'unidades_fardo',
    'piezas_por_caja'
  ];
  for (const c of campos) {
    const val = prod[c];
    if (val !== undefined && val !== null && val !== '') {
      const n = Math.round(_parsearNumeroPf(val, 0));
      if (n > 1) return n;
    }
  }
  return 1;
}

function _presentacionProductoPf(prod) {
  const raw = String(prod?.presentacion || prod?.empaque || prod?.tipo_empaque || '').trim();
  return raw || 'Bulto / Fardo';
}

function _buscarPrimerPrecioPositivoPf(obj, campos) {
  if (!obj || typeof obj !== 'object') return null;
  for (const campo of campos) {
    if (obj[campo] !== undefined && obj[campo] !== null && String(obj[campo]).trim() !== '') {
      const v = _parsearNumeroPf(obj[campo], 0);
      if (v > 0) return { campo, valor: v };
    }
  }
  return null;
}

function _precioBultoPorEscalaPf(prod, tipoCliente) {
  if (!prod || typeof prod !== 'object') return 0;
  const tipo = String(tipoCliente || 'normal').trim().toLowerCase();
  const factor = _unidadesPorEmpaqueProductoPf(prod);

  const camposPorEscala = {
    distribuidor: [
      'precio_venta_distribuidora',
      'precio_distribuidor',
      'precio_distribuidor_usd',
      'precio_dist_usd',
      'precio_distribuidora_usd'
    ],
    mayorista: [
      'precio_venta_mayorista',
      'precio_mayorista',
      'precio_mayorista_usd',
      'precio_may_usd'
    ],
    normal: [
      'precio_venta_normal',
      'precio_normal',
      'precio_usd',
      'precio_normal_usd',
      'precio_venta_usd',
      'precio_bulto',
      'precio_fardo',
      'precio_caja',
      'precio'
    ]
  };

  const escalasOrdenadas =
    tipo === 'distribuidor'
      ? [camposPorEscala.distribuidor, camposPorEscala.mayorista, camposPorEscala.normal]
      : tipo === 'mayorista'
        ? [camposPorEscala.mayorista, camposPorEscala.normal]
        : [camposPorEscala.normal];

  for (const lista of escalasOrdenadas) {
    const hallado = _buscarPrimerPrecioPositivoPf(prod, lista);
    if (hallado) return hallado.valor;
  }

  const camposUnitarios = ['precio_unidad', 'precio_unitario', 'precio_detal', 'precio_unitario_usd'];
  const halladoUnit = _buscarPrimerPrecioPositivoPf(prod, camposUnitarios);
  if (halladoUnit) {
    return factor > 1 ? Number((halladoUnit.valor * factor).toFixed(4)) : halladoUnit.valor;
  }

  const camposCosto = ['precio_compra', 'costo_usd', 'costo', 'precio_costo'];
  const halladoCosto = _buscarPrimerPrecioPositivoPf(prod, camposCosto);
  if (halladoCosto) return halladoCosto.valor;

  return 0;
}

function _precioPorModoVentaPf(prod, tipoCliente, modoVenta) {
  const precioBulto = _precioBultoPorEscalaPf(prod, tipoCliente);
  const factor = _unidadesPorEmpaqueProductoPf(prod);
  const modo = modoVenta === 'unidad' ? 'unidad' : 'bulto';

  if (modo === 'unidad' && factor > 1) {
    return Number((precioBulto / factor).toFixed(4));
  }
  return Number(precioBulto.toFixed(4));
}

function _nombreProductoPf(prod) {
  return String(prod?.nombre || prod?.descripcion || prod?.titulo || prod?.codigo_sku || prod?.sku || 'Producto').trim();
}

function _skuProductoPf(prod) {
  return String(prod?.codigo_sku || prod?.sku || prod?.codigo || prod?.id || '').trim();
}

function _rifClientePf(cli) {
  return cli?.rif_cedula || cli?.rif || cli?.cedula || null;
}

function _normalizarTextoCatPf(str) {
  return String(str ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function _categoriaProductoPf(prod) {
  if (!prod || typeof prod !== 'object') return 'Sin Categoría';

  const catId = prod.categoria_id ?? prod.id_categoria ?? prod.category_id;
  if (catId !== undefined && catId !== null && String(catId).trim() !== '') {
    const desdeMapa = _pfMapaCategorias[String(catId)];
    if (_normalizarTextoCatPf(desdeMapa)) {
      return _normalizarTextoCatPf(desdeMapa);
    }
  }

  if (prod.categoria && typeof prod.categoria === 'object') {
    const subNom = prod.categoria.nombre || prod.categoria.titulo || prod.categoria.descripcion;
    if (_normalizarTextoCatPf(subNom)) return _normalizarTextoCatPf(subNom);
  }

  const candidatos = [
    prod.categoria_nombre,
    prod.nombre_categoria,
    prod.categoria,
    prod.linea,
    prod.familia,
    prod.grupo,
    prod.marca,
    prod.subcategoria,
    prod.tipo
  ];

  for (const val of candidatos) {
    if (typeof val === 'string') {
      const limpio = _normalizarTextoCatPf(val);
      if (limpio && limpio.toLowerCase() !== 'sin categoria' && limpio.toLowerCase() !== 'sin categoría') {
        return limpio;
      }
    }
  }

  return 'Sin Categoría';
}

function _campoStockProductoPf(prod) {
  if (!prod || typeof prod !== 'object') return 'stock';
  const campos = [
    'stock',
    'existencia',
    'cantidad',
    'stock_actual',
    'unidades_disponibles',
    'disponible',
    'almacen',
    'stock_almacen',
    'existencias',
    'stock_inicial'
  ];
  for (const c of campos) {
    if (prod[c] !== undefined && prod[c] !== null && prod[c] !== '' && !Number.isNaN(_parsearNumeroPf(prod[c], NaN))) {
      return c;
    }
  }
  return 'stock';
}

function _stockProductoPf(prod) {
  const campo = _campoStockProductoPf(prod);
  return _parsearNumeroPf(prod?.[campo], 0);
}

function _loteFefoProductoPf(prod) {
  return String(prod?.lote_fefo || prod?.fefo || prod?.lote || _stockProductoPf(prod) || '—').trim();
}

function _siglaProductoPf(prod) {
  const sku = _skuProductoPf(prod).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (sku.length >= 2) return sku.slice(0, 3);
  const nom = _nombreProductoPf(prod).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (nom.slice(0, 2) || 'PR');
}

function _esFlagVerdaderoPf(val) {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return s === 'true' || s === '1' || s === 'si' || s === 'sí' || s === 'yes';
  }
  return false;
}

function _casilleroIdDeObjetoPf(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const raw = obj.casillero_id ?? obj.id_casillero ?? null;
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  return raw;
}

function _casillerosPorUnidadDeObjetoPf(obj) {
  if (!obj || typeof obj !== 'object') return 0;

  const camposFactor = [
    'casilleros_por_unidad',
    'casillero_por_unidad',
    'envases_por_unidad',
    'vacios_por_unidad',
    'factor_casillero',
    'cant_casilleros',
    'cantidad_casilleros',
    'casilleros',
    'envases',
    'vacios'
  ];

  for (const campo of camposFactor) {
    const raw = obj[campo];
    if (raw !== undefined && raw !== null && raw !== '') {
      const num = _parsearNumeroPf(raw, 0);
      if (num > 0) return num;
    }
  }

  const casId = _casilleroIdDeObjetoPf(obj);
  if (casId !== null) {
    const infoCas = _pfMapaCasilleros[String(casId)];
    const factorTabla = _parsearNumeroPf(infoCas?.casilleros_por_unidad ?? infoCas?.factor ?? 1, 1);
    return factorTabla > 0 ? factorTabla : 1;
  }

  const camposFlag = [
    'lleva_casillero',
    'lleva_casilleros',
    'usa_casillero',
    'usa_casilleros',
    'tiene_casillero',
    'tiene_casilleros',
    'con_casillero',
    'con_casilleros',
    'retornable',
    'es_retornable'
  ];

  for (const flag of camposFlag) {
    if (_esFlagVerdaderoPf(obj[flag])) {
      return 1;
    }
  }

  return 0;
}

function _unidadesRealesItemPf(it) {
  const cant = Math.max(0, _parsearNumeroPf(it?.cantidad, 0));
  if (cant <= 0) return 0;
  if (it?.unidades_totales !== undefined && it?.unidades_totales !== null && it?.unidades_totales !== '') {
    return Math.max(0, _parsearNumeroPf(it.unidades_totales, 0));
  }
  const modo = it?.modo_venta === 'unidad' ? 'unidad' : 'bulto';
  const prod = (_pfCatalogoProductos || []).find(p => String(p.id) === String(it?.producto_id));
  const factor = Math.max(1, _parsearNumeroPf(it?.unidades_por_empaque || _unidadesPorEmpaqueProductoPf(prod) || 1, 1));
  return modo === 'bulto' ? cant * factor : cant;
}

function _calcularCasillerosItemPf(it) {
  const unidades = _unidadesRealesItemPf(it);
  if (unidades <= 0) return 0;

  const prod = (_pfCatalogoProductos || []).find(p => String(p.id) === String(it?.producto_id));

  if (
    it?.casilleros_total !== undefined &&
    it?.casilleros_total !== null &&
    it?.casilleros_total !== ''
  ) {
    return Math.max(0, Math.round(_parsearNumeroPf(it.casilleros_total, 0)));
  }

  const factorItem = _casillerosPorUnidadDeObjetoPf(it);
  if (factorItem > 0) {
    return Math.max(0, Math.round(unidades * factorItem));
  }

  const factorProd = _casillerosPorUnidadDeObjetoPf(prod);
  if (factorProd > 0) {
    return Math.max(0, Math.round(unidades * factorProd));
  }

  return 0;
}

function _obtenerCasillerosPendientesClientePf(ped) {
  if (
    ped &&
    ped.casilleros_pendientes_previos !== undefined &&
    ped.casilleros_pendientes_previos !== null &&
    ped.casilleros_pendientes_previos !== ''
  ) {
    return Math.max(0, parseInt(ped.casilleros_pendientes_previos, 10) || 0);
  }

  const cli =
    (_pfCatalogoClientes || []).find(c => String(c.id) === String(ped?.cliente_id)) ||
    (_pfClienteActual && String(_pfClienteActual.id) === String(ped?.cliente_id) ? _pfClienteActual : null);

  if (!cli) return 0;

  const camposCliente = [
    'casilleros_pendientes',
    'envases_en_calle',
    'casilleros_en_calle',
    'vacios_pendientes',
    'vacios_en_calle',
    'vacios',
    'casilleros',
    'casillero',
    'envases',
    'saldo_casilleros',
    'saldo_vacios'
  ];

  for (const campo of camposCliente) {
    const val = cli[campo];
    if (val !== undefined && val !== null && val !== '') {
      const n = parseInt(_parsearNumeroPf(val, 0), 10);
      if (!Number.isNaN(n)) return Math.max(0, n);
    }
  }

  return 0;
}

function _calcularCasillerosEnDespachoPf(items) {
  const lista = Array.isArray(items) ? items : [];
  let total = 0;
  for (const it of lista) {
    total += _calcularCasillerosItemPf(it);
  }
  return Math.max(0, Math.round(total));
}

function _formatearNotaCasillerosPf(pendientePrevio, enDespacho) {
  const pend = Math.max(0, parseInt(pendientePrevio, 10) || 0);
  const desp = Math.max(0, parseInt(enDespacho, 10) || 0);
  const totalPend = pend + desp;
  return `Casillero pendiente: ${pend} · Casillero en este despacho: ${desp} = Total casillero pendiente: ${totalPend}`;
}

function _badgeEstadoPedidoPf(estado) {
  const e = String(estado || 'pendiente_facturacion').toLowerCase();
  if (e === 'aprobado_facturado' || e === 'facturado' || e === 'aprobado') {
    return '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Aprobado / Facturado</span>';
  }
  if (e === 'rechazado' || e === 'anulado') {
    return '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Rechazado</span>';
  }
  return '<span class="pf-badge-pendiente">Pendiente Facturación</span>';
}

function _badgeEstadoFacturaPf(estado) {
  const e = String(estado || 'emitida').toLowerCase();
  if (e === 'anulada') {
    return '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Anulada</span>';
  }
  if (e === 'pagada') {
    return '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Pagada</span>';
  }
  return '<span class="pf-badge-emitida">Emitida / Por Cobrar</span>';
}

function obtenerPlantillaPedidosFacturacion() {
  const hoyIso = _fechaLocalIsoPf(new Date());
  const infoUsr = _extraerInfoUsuarioPf();
  const esAdmin = _esAdministradorPf();
  const subActual = esAdmin ? _pfSubpestanaActiva : 'pedidos';

  return `
    <style>
      .pf-shell, .pf-shell * { box-sizing:border-box; }
      .pf-shell { border:1px solid #e5e7eb; box-shadow:none; padding:16px 18px; margin-bottom:0; background:#ffffff; border-radius:10px; max-width:100%; overflow-x:hidden; }
      .pf-subbar-card {
        background:#f8fafc;
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:10px 14px;
        margin-bottom:14px;
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:10px;
        flex-wrap:wrap;
      }
      .pf-subnav { display:inline-flex; gap:8px; flex-wrap:wrap; align-items:center; }
      .pf-subbtn {
        appearance:none;
        border:1px solid transparent;
        background:#475569;
        color:#ffffff;
        font-size:13px;
        font-weight:700;
        padding:8px 16px;
        border-radius:8px;
        cursor:pointer;
        transition:background 0.15s ease;
      }
      .pf-subbtn:hover { background:#334155; }
      .pf-subbtn.activo { background:#2563eb; color:#ffffff; }
      .pf-subbtn.activo:hover { background:#1d4ed8; }

      .pf-pos-header {
        display:flex;
        justify-content:space-between;
        align-items:flex-start;
        gap:12px;
        flex-wrap:wrap;
        margin-bottom:14px;
      }
      .pf-pos-grid {
        display:grid;
        grid-template-columns:minmax(310px, 1.05fr) minmax(340px, 1fr);
        gap:16px;
        align-items:start;
      }
      @media (max-width: 960px) {
        .pf-pos-grid { grid-template-columns:1fr; }
      }
      .pf-panel {
        background:#ffffff;
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:14px;
        max-width:100%;
      }
      .pf-deuda-card {
        background:#fff1f2;
        border:1px solid #fecdd3;
        border-radius:10px;
        padding:12px 14px;
        margin-top:12px;
      }
      .pf-deuda-top {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:8px;
        flex-wrap:wrap;
      }
      .pf-vigente-pill {
        display:inline-block;
        background:#dcfce7;
        color:#166534;
        border:1px solid #86efac;
        border-radius:8px;
        padding:4px 9px;
        font-size:11.5px;
        font-weight:700;
        margin-top:8px;
      }
      .pf-cat-pills {
        display:flex;
        gap:6px;
        flex-wrap:wrap;
        margin-top:14px;
        margin-bottom:10px;
      }
      .pf-cat-btn {
        appearance:none;
        border:1px solid #e2e8f0;
        background:#f1f5f9;
        color:#334155;
        font-size:12px;
        font-weight:700;
        padding:6px 12px;
        border-radius:999px;
        cursor:pointer;
      }
      .pf-cat-btn.activo {
        background:#d946ef;
        border-color:#d946ef;
        color:#ffffff;
      }
      .pf-sec-label {
        font-size:11px;
        font-weight:800;
        letter-spacing:0.04em;
        color:#64748b;
        text-transform:uppercase;
        margin:12px 0 8px;
      }
      .pf-prod-grid {
        display:grid;
        grid-template-columns:repeat(auto-fill, minmax(150px, 1fr));
        gap:10px;
      }
      .pf-prod-card {
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:8px;
        background:#ffffff;
        cursor:pointer;
        transition:border-color 0.14s ease, box-shadow 0.14s ease, transform 0.12s ease;
        display:flex;
        flex-direction:column;
        justify-content:space-between;
      }
      .pf-prod-card:hover {
        border-color:#93c5fd;
        box-shadow:0 4px 10px rgba(37,99,235,0.08);
      }
      .pf-prod-card.seleccionado {
        border:2px solid #2563eb;
        box-shadow:0 6px 14px rgba(37,99,235,0.14);
      }
      .pf-prod-meta {
        display:flex;
        justify-content:space-between;
        font-size:10.5px;
        color:#64748b;
        margin-bottom:5px;
      }
      .pf-prod-banner {
        height:44px;
        border-radius:7px;
        background:linear-gradient(135deg, #ede9fe 0%, #e0e7ff 100%);
        color:#4338ca;
        font-weight:800;
        font-size:14px;
        display:flex;
        align-items:center;
        justify-content:center;
        margin-bottom:7px;
      }
      .pf-prod-nombre {
        font-size:12px;
        font-weight:700;
        color:#0f172a;
        line-height:1.25;
        margin-bottom:6px;
      }
      .pf-prod-precio {
        font-size:13px;
        font-weight:800;
        color:#2563eb;
        text-align:center;
        padding-top:4px;
        border-top:1px solid #f1f5f9;
      }
      .pf-sel-box {
        background:#f8fafc;
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:12px;
        margin-bottom:10px;
      }
      .pf-modo-group {
        display:inline-flex;
        border:1px solid #cbd5e1;
        border-radius:8px;
        overflow:hidden;
        background:#ffffff;
      }
      .pf-modo-btn {
        appearance:none;
        border:none;
        background:#ffffff;
        color:#334155;
        font-size:11.5px;
        font-weight:700;
        padding:5px 10px;
        cursor:pointer;
      }
      .pf-modo-btn.activo {
        background:#2563eb;
        color:#ffffff;
      }
      .pf-total-panel {
        background:#f8fafc;
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:12px 14px;
        margin-top:12px;
      }
      .pf-btn-emitir {
        appearance:none;
        border:none;
        border-radius:8px;
        background:#15803d;
        color:#ffffff;
        font-size:14px;
        font-weight:700;
        padding:11px 16px;
        width:100%;
        cursor:pointer;
        margin-top:10px;
      }
      .pf-btn-emitir:hover { background:#166534; }

      .pf-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px; margin-bottom:12px; }
      .pf-kpi { background:#f8fafc; border:1px solid #e2e8f0; border-radius:9px; padding:10px 12px; min-width:0; }
      .pf-kpi-lbl { font-size:11px; color:#64748b; display:block; }
      .pf-kpi-val { font-size:16px; font-weight:800; color:#0f172a; margin-top:2px; display:block; word-break:break-word; }
      .pf-filtros { display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:12px; }
      .pf-filtros label { font-size:11px; margin-bottom:2px; color:#475569; display:block; }
      .pf-filtros input, .pf-filtros select { padding:5px 8px; font-size:12px; height:31px; width:100%; }
      .pf-btn-fila { display:flex; gap:6px; align-items:center; }
      .pf-table-wrap { overflow-x:auto; -webkit-overflow-scrolling:touch; border-radius:8px; max-width:100%; }
      .pf-table { font-size:12px; width:100%; min-width:620px; border-collapse:collapse; }
      .pf-table th { font-size:11.5px; padding:7px 8px; white-space:nowrap; text-align:left; border-bottom:1px solid #e2e8f0; }
      .pf-table td { padding:6px 8px; line-height:1.28; vertical-align:middle; border-bottom:1px solid #f1f5f9; }
      .pf-mini { font-size:10.5px; color:#64748b; display:block; margin-top:2px; }
      .pf-btn-sm { padding:4px 8px !important; font-size:11px !important; line-height:1.2 !important; white-space:nowrap !important; }
      .pf-actions { display:inline-flex; gap:4px; flex-wrap:nowrap; white-space:nowrap; }
      .pf-actions .btn-accion-admin {
        display:inline-flex !important; align-items:center !important; justify-content:center !important;
        padding:4px 7px !important; font-size:10.5px !important; height:24px !important; width:auto !important; min-width:unset !important;
      }
      .pf-badge-pendiente { display:inline-block; background:#fef3c7; color:#92400e; border:1px solid #fcd34d; border-radius:999px; font-weight:700; padding:2px 7px; font-size:10.5px; }
      .pf-badge-emitida { display:inline-block; background:#e0f2fe; color:#0369a1; border:1px solid #7dd3fc; border-radius:999px; font-weight:700; padding:2px 7px; font-size:10.5px; }
      .pf-totales-box { background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-top:10px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; }
      .pf-modal-overlay { display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto; }
      .pf-modal-card { width:100%; max-width:860px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25); }

      .pf-mobile-cards { display:none; }
      .pf-m-card {
        background:#ffffff;
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:11px 12px;
        margin-bottom:10px;
      }
      .pf-m-top {
        display:flex;
        justify-content:space-between;
        align-items:flex-start;
        gap:8px;
        margin-bottom:8px;
      }
      .pf-m-grid {
        display:grid;
        grid-template-columns:repeat(2, minmax(0, 1fr));
        gap:6px 10px;
        font-size:12px;
        margin-bottom:10px;
      }
      .pf-m-lbl { display:block; font-size:10.5px; color:#64748b; }
      .pf-m-val { font-weight:700; color:#0f172a; word-break:break-word; }
      .pf-m-btn { width:100%; height:36px; font-size:12.5px; font-weight:700; border-radius:8px; }

      @media (max-width: 768px) {
        .pf-shell { padding:10px; border-radius:8px; }
        .pf-subbar-card { padding:9px 10px; flex-direction:column; align-items:stretch; gap:8px; }
        .pf-subnav { width:100%; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); }
        .pf-subbtn { width:100%; text-align:center; padding:9px 10px; font-size:12.5px; }
        .pf-panel { padding:10px; }
        .pf-kpis { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; }
        .pf-kpi { padding:8px 9px; }
        .pf-kpi-val { font-size:14px; }
        .pf-filtros { flex-direction:column; align-items:stretch; padding:9px; gap:8px; }
        .pf-filtros > div { flex:1 1 100% !important; min-width:0 !important; width:100%; }
        .pf-filtros input, .pf-filtros select { height:36px; font-size:13px; }
        .pf-btn-fila { width:100%; }
        .pf-btn-fila button { flex:1 1 0; height:36px !important; font-size:12px !important; }

        .pf-fac-desktop-only { display:none !important; }
        .pf-mobile-cards { display:block !important; }

        .pf-table { min-width:540px; font-size:11.5px; }
        .pf-table th, .pf-table td { padding:6px; }
        .pf-actions .btn-accion-admin { height:30px !important; padding:4px 9px !important; font-size:11px !important; }
        .pf-totales-box { flex-direction:column; align-items:flex-start; gap:6px; }
        .pf-modal-overlay { padding:8px; align-items:flex-start; }
        .pf-modal-card { max-height:94vh; padding:11px; }
      }
    </style>

    <div class="card pf-shell">
      <div class="pf-subbar-card">
        <div class="pf-subnav" role="tablist" aria-label="Submódulos de Pedidos y Facturación">
          <button type="button" id="pf-tab-pedidos" class="pf-subbtn ${subActual === 'pedidos' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('pedidos')">
            Pedidos
          </button>
          ${esAdmin ? `
            <button type="button" id="pf-tab-facturacion" class="pf-subbtn ${subActual === 'facturacion' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('facturacion')">
              Facturación
            </button>
          ` : ''}
        </div>

        <div style="font-size:11.5px; color:#475569; line-height:1.4; word-break:break-word;">
          <strong>Usuario:</strong> ${_escaparPf(infoUsr.nombre)} ·
          <strong>Rol:</strong> ${_escaparPf(esAdmin ? 'Administrador' : (infoUsr.rol || 'Vendedor'))} ·
          <strong>Tasa:</strong> ${_bsPf(_obtenerTasaActivaPf(), 4)}
        </div>
      </div>

      <div id="pf-msg" class="ok-msg"></div>

      <!-- SUBMENÚ 1: PEDIDOS -->
      <div id="pf-vista-pedidos" style="display:${subActual === 'pedidos' ? 'block' : 'none'};">
        <div class="pf-pos-header">
          <div>
            <h4 style="margin:0; font-size:17px; color:#0f172a;">Carga Interactiva de Pedido · Vendedor a Facturación</h4>
            <small style="color:#64748b; font-size:12px;">
              Usuario tomando pedido: <strong>${_escaparPf(infoUsr.nombre)}</strong> ·
              ${esAdmin
                ? 'Modo Administrador: puedes cargar pedidos o revisar y aprobar en Facturación.'
                : 'Los pedidos enviados pasan a revisión y aprobación de Administración.'}
            </small>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-primary-admin" style="padding:7px 12px;" onclick="irACrearClienteDesdePedidoPf()">
              + Agregar Nuevo Cliente
            </button>
            ${esAdmin ? `
              <button type="button" class="btn-accion-admin" style="background:#c2410c; color:#ffffff; padding:7px 12px;" onclick="cambiarSubpestanaPedidosFacturacion('facturacion')">
                Ir a Facturación
              </button>
            ` : ''}
          </div>
        </div>

        <div class="pf-pos-grid">
          <div class="pf-panel">
            <div>
              <label for="pf-pos-cliente">Cliente</label>
              <select id="pf-pos-cliente" onchange="seleccionarClientePosPf()">
                <option value="">Selecciona un cliente...</option>
              </select>
            </div>

            <div>
              <label for="pf-pos-condicion">Condición</label>
              <select id="pf-pos-condicion" onchange="renderizarResumenClientePosPf()">
                <option value="Crédito">Crédito</option>
                <option value="Contado">Contado</option>
              </select>
            </div>

            <div id="pf-pos-tarjeta-cliente" class="pf-deuda-card">
              Selecciona un cliente para consultar su deuda pendiente, crédito y envases en calle.
            </div>

            <div id="pf-pos-categorias" class="pf-cat-pills"></div>

            <div style="display:flex; gap:8px; align-items:center;">
              <input id="pf-pos-buscar" type="text" placeholder="Buscar productos por nombre o SKU..." oninput="renderizarCatalogoProductosPosPf()" />
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:34px;" onclick="limpiarBusquedaPosPf()">
                Limpiar
              </button>
            </div>

            <div class="pf-sec-label">RECIENTES</div>
            <div id="pf-pos-recientes" class="pf-prod-grid"></div>

            <div id="pf-pos-titulo-todos" class="pf-sec-label">PRODUCTOS</div>
            <div id="pf-pos-todos" class="pf-prod-grid"></div>
          </div>

          <div class="pf-panel">
            <div id="pf-pos-sel-box" class="pf-sel-box">
              <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
              <div style="font-size:13px; color:#64748b; margin-top:6px;">Toca un cuadrito de producto para cargarlo aquí.</div>
            </div>

            <div id="pf-pos-envase-hint" style="font-size:11.5px; color:#64748b; margin-bottom:8px;"></div>

            <div class="pf-table-wrap">
              <table class="pf-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>FEFO</th>
                    <th>CANT.</th>
                    <th>PRECIO</th>
                    <th>SUBTOTAL</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody id="pf-pos-items-tbody">
                  <tr><td colspan="6">Aún no hay productos añadidos al pedido.</td></tr>
                </tbody>
              </table>
            </div>

            <div id="pf-pos-resumen-casilleros" style="margin-top:8px; padding:8px 10px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; font-size:12px; font-weight:700; color:#1e3a8a;">
              Casillero pendiente: 0 · Casillero en este despacho: 0 = Total casillero pendiente: 0
            </div>

            <div style="margin-top:10px;">
              <label for="pf-pos-obs">Observaciones del Vendedor</label>
              <input id="pf-pos-obs" type="text" placeholder="Ej: Revisar envases en calle, entregar temprano..." />
            </div>

            <div class="pf-total-panel">
              <div style="font-size:11.5px; font-weight:800; color:#64748b; text-transform:uppercase;">TOTAL PEDIDO</div>
              <div id="pf-pos-total-display" style="font-size:20px; font-weight:800; color:#0f172a; margin-top:4px;">
                $ 0.00 · Bs. 0,0000
              </div>
            </div>

            <button type="button" class="pf-btn-emitir" onclick="enviarPedidoPosAFacturacion()">
              Enviar Pedido a Facturación
            </button>
          </div>
        </div>

        <div style="margin-top:22px; padding-top:16px; border-top:1px solid #e2e8f0;">
          <div class="pf-kpis">
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Pedidos Mostrados</span>
              <span id="pf-kpi-ped-total" class="pf-kpi-val">0</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Pendientes por Facturar</span>
              <span id="pf-kpi-ped-pend" class="pf-kpi-val" style="color:#b45309;">0</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Monto Pendiente (USD)</span>
              <span id="pf-kpi-ped-monto" class="pf-kpi-val">$0.00</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Aprobados a Factura</span>
              <span id="pf-kpi-ped-aprob" class="pf-kpi-val" style="color:#15803d;">0</span>
            </div>
          </div>

          <div style="font-weight:700; color:#0f172a; font-size:13px; margin-bottom:6px;">
            Historial de Pedidos <span id="pf-ped-rango-label" style="font-weight:500; color:#64748b; font-size:12px;">(Solo hoy: ${_escaparPf(hoyIso)})</span>
          </div>

          <div class="pf-filtros">
            <div style="flex:1 1 170px; min-width:135px;">
              <label for="pf-filtro-ped-texto">Buscar N° Pedido / Cliente / Vendedor</label>
              <input id="pf-filtro-ped-texto" type="text" placeholder="Ej: PED-0001, Bodegón, vendedor..." oninput="renderizarTablaPedidosPf()" />
            </div>
            <div style="flex:0 0 155px; min-width:130px;">
              <label for="pf-filtro-ped-estado">Estado del Pedido</label>
              <select id="pf-filtro-ped-estado" onchange="renderizarTablaPedidosPf()">
                <option value="">Todos</option>
                <option value="pendiente_facturacion">Pendiente Facturación</option>
                <option value="aprobado_facturado">Aprobado / Facturado</option>
                <option value="rechazado">Rechazado</option>
              </select>
            </div>
            <div style="flex:0 0 145px; min-width:125px;">
              <label for="pf-filtro-ped-desde">Desde</label>
              <input id="pf-filtro-ped-desde" type="date" value="${_escaparPf(hoyIso)}" onchange="renderizarTablaPedidosPf()" />
            </div>
            <div style="flex:0 0 145px; min-width:125px;">
              <label for="pf-filtro-ped-hasta">Hasta</label>
              <input id="pf-filtro-ped-hasta" type="date" value="${_escaparPf(hoyIso)}" onchange="renderizarTablaPedidosPf()" />
            </div>
            <div class="pf-btn-fila">
              <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" style="height:31px;" onclick="filtrarPedidosSoloHoyPf()">
                Solo Hoy
              </button>
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:31px;" onclick="limpiarFiltrosPedidosPf()">
                Todos
              </button>
            </div>
          </div>

          <div class="pf-table-wrap">
            <table class="pf-table">
              <thead>
                <tr>
                  <th>N° Pedido / Fecha</th>
                  <th>Cliente / Lista</th>
                  <th>Vendedor</th>
                  <th>Ítems</th>
                  <th style="text-align:right;">Total USD</th>
                  <th style="text-align:right;">Total Bs.</th>
                  <th>Estado</th>
                  ${esAdmin ? '<th>Acciones</th>' : ''}
                </tr>
              </thead>
              <tbody id="pf-tabla-pedidos">
                <tr><td colspan="${esAdmin ? 8 : 7}">Cargando pedidos desde SQL...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- SUBMENÚ 2: FACTURACIÓN (SOLO ADMINISTRADORES) -->
      <div id="pf-vista-facturacion" style="display:${esAdmin && subActual === 'facturacion' ? 'block' : 'none'};">
        ${esAdmin ? `
          <div class="pf-kpis">
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Por Evaluar / Aprobar</span>
              <span id="pf-kpi-fac-cola" class="pf-kpi-val" style="color:#b45309;">0</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Facturas Mostradas</span>
              <span id="pf-kpi-fac-emitidas" class="pf-kpi-val" style="color:#0369a1;">0</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Total Facturado (USD)</span>
              <span id="pf-kpi-fac-usd" class="pf-kpi-val" style="color:#15803d;">$0.00</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Total Facturado (Bs.)</span>
              <span id="pf-kpi-fac-bs" class="pf-kpi-val">Bs. 0,00</span>
            </div>
          </div>

          <div style="font-weight:700; margin-bottom:6px; color:#0f172a; font-size:13px;">
            Pedidos Enviados por Vendedores (Evaluar, Modificar o Aprobar en Administración)
          </div>
          <div class="pf-table-wrap pf-fac-desktop-only" style="margin-bottom:16px;">
            <table class="pf-table">
              <thead>
                <tr>
                  <th>N° Pedido / Fecha</th>
                  <th>Cliente / Lista</th>
                  <th>Vendedor</th>
                  <th>Ítems</th>
                  <th style="text-align:right;">Total USD</th>
                  <th style="text-align:right;">Total Bs.</th>
                  <th>Acciones de Evaluación</th>
                </tr>
              </thead>
              <tbody id="pf-tabla-cola-facturacion">
                <tr><td colspan="7">Cargando cola de facturación...</td></tr>
              </tbody>
            </table>
          </div>
          <div id="pf-cola-facturacion-mobile" class="pf-mobile-cards" style="margin-bottom:14px;"></div>

          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
            <div style="font-weight:700; color:#0f172a; font-size:13px;">
              Historial de Facturas Generadas en SQL <span id="pf-fac-rango-label" style="font-weight:500; color:#64748b; font-size:12px;">(Solo hoy: ${_escaparPf(hoyIso)})</span>
            </div>
          </div>

          <div class="pf-filtros">
            <div style="flex:1 1 170px; min-width:135px;">
              <label for="pf-filtro-fac-texto">Buscar N° Factura / Cliente</label>
              <input id="pf-filtro-fac-texto" type="text" placeholder="Ej: FAC-0001, cliente..." oninput="renderizarTablaFacturasPf()" />
            </div>
            <div style="flex:0 0 150px; min-width:130px;">
              <label for="pf-filtro-fac-desde">Desde</label>
              <input id="pf-filtro-fac-desde" type="date" value="${_escaparPf(hoyIso)}" onchange="renderizarTablaFacturasPf()" />
            </div>
            <div style="flex:0 0 150px; min-width:130px;">
              <label for="pf-filtro-fac-hasta">Hasta</label>
              <input id="pf-filtro-fac-hasta" type="date" value="${_escaparPf(hoyIso)}" onchange="renderizarTablaFacturasPf()" />
            </div>
            <div class="pf-btn-fila">
              <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" style="height:31px;" onclick="filtrarFacturasSoloHoyPf()">
                Solo Hoy
              </button>
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:31px;" onclick="limpiarFiltrosFacturasPf()">
                Todas
              </button>
            </div>
          </div>

          <div class="pf-table-wrap pf-fac-desktop-only">
            <table class="pf-table">
              <thead>
                <tr>
                  <th>N° Factura / Fecha</th>
                  <th>Pedido Ref.</th>
                  <th>Cliente</th>
                  <th>Aprobado por</th>
                  <th style="text-align:right;">Total USD</th>
                  <th style="text-align:right;">Total Bs.</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody id="pf-tabla-facturas">
                <tr><td colspan="8">Cargando facturas emitidas...</td></tr>
              </tbody>
            </table>
          </div>
          <div id="pf-facturas-mobile" class="pf-mobile-cards"></div>
        ` : ''}
      </div>
    </div>

    <!-- MODAL EVALUACIÓN / MODIFICACIÓN / APROBACIÓN EN FACTURACIÓN -->
    <div id="pf-modal-evaluar-overlay" class="pf-modal-overlay">
      <div class="card pf-modal-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 id="pf-titulo-evaluar" style="margin:0; font-size:17px;">Evaluar Pedido en Facturación</h4>
            <p id="pf-subtitulo-evaluar" style="margin:3px 0 0; font-size:12px; color:#64748b;"></p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalEvaluarPedidoPf()">Cerrar</button>
        </div>

        <div id="pf-eval-info-cliente" style="margin-top:10px; font-size:12px; color:#334155;"></div>

        <div class="pf-table-wrap" style="margin-top:10px;">
          <table class="pf-table">
            <thead>
              <tr>
                <th>SKU / Producto</th>
                <th style="text-align:right;">Cant.</th>
                <th style="text-align:right;">Und. Reales</th>
                <th style="text-align:right;">Precio USD</th>
                <th style="text-align:right;">Subtotal USD</th>
                <th style="text-align:right;">Casilleros</th>
              </tr>
            </thead>
            <tbody id="pf-eval-items-tbody"></tbody>
          </table>
        </div>

        <div class="pf-totales-box">
          <div id="pf-eval-casilleros-nota" style="font-size:12px; font-weight:700; color:#1e3a8a;"></div>
          <div id="pf-eval-totales-monto" style="font-size:15px; font-weight:800; color:#0f172a;"></div>
        </div>

        <div style="margin-top:12px; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" style="height:34px;" onclick="rechazarPedidoEvaluacionPf()">Rechazar Pedido</button>
          <button type="button" class="btn-accion-admin btn-activar-usr pf-btn-sm" style="height:34px;" onclick="aprobarYFacturarPedidoPf()">Aprobar y Emitir Factura</button>
        </div>
      </div>
    </div>

    <!-- MODAL DETALLE DE FACTURA -->
    <div id="pf-modal-factura-overlay" class="pf-modal-overlay">
      <div class="card pf-modal-card" style="max-width:780px; max-height:90vh;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 id="pf-titulo-factura-det" style="margin:0; font-size:17px;">Detalle de Factura</h4>
            <p id="pf-subtitulo-factura-det" style="margin:3px 0 0; font-size:12px; color:#64748b;"></p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalDetalleFacturaPf()">Cerrar</button>
        </div>
        <div id="pf-cuerpo-factura-det" style="margin-top:12px; font-size:12.5px;"></div>
      </div>
    </div>
  `;
}

function cambiarSubpestanaPedidosFacturacion(sub) {
  const esAdmin = _esAdministradorPf();
  if (sub === 'facturacion' && !esAdmin) {
    _pfSubpestanaActiva = 'pedidos';
    alert('Solo los usuarios administradores pueden acceder a Facturación.');
    return;
  }

  _pfSubpestanaActiva = sub === 'facturacion' ? 'facturacion' : 'pedidos';
  const tabPed = document.getElementById('pf-tab-pedidos');
  const tabFac = document.getElementById('pf-tab-facturacion');
  const visPed = document.getElementById('pf-vista-pedidos');
  const visFac = document.getElementById('pf-vista-facturacion');

  if (tabPed) tabPed.classList.toggle('activo', _pfSubpestanaActiva === 'pedidos');
  if (tabFac) {
    tabFac.style.display = esAdmin ? '' : 'none';
    tabFac.classList.toggle('activo', _pfSubpestanaActiva === 'facturacion');
  }
  if (visPed) visPed.style.display = _pfSubpestanaActiva === 'pedidos' ? 'block' : 'none';
  if (visFac) visFac.style.display = (esAdmin && _pfSubpestanaActiva === 'facturacion') ? 'block' : 'none';

  const hoy = _fechaLocalIsoPf(new Date());
  if (_pfSubpestanaActiva === 'facturacion' && esAdmin) {
    const inpDesde = document.getElementById('pf-filtro-fac-desde');
    const inpHasta = document.getElementById('pf-filtro-fac-hasta');
    if (inpDesde && !inpDesde.value) inpDesde.value = hoy;
    if (inpHasta && !inpHasta.value) inpHasta.value = hoy;
    renderizarColaFacturacionPf();
    renderizarTablaFacturasPf();
  } else {
    const inpDesdePed = document.getElementById('pf-filtro-ped-desde');
    const inpHastaPed = document.getElementById('pf-filtro-ped-hasta');
    if (inpDesdePed && !inpDesdePed.value) inpDesdePed.value = hoy;
    if (inpHastaPed && !inpHastaPed.value) inpHastaPed.value = hoy;
    renderizarTablaPedidosPf();
  }
}

function irACrearClienteDesdePedidoPf() {
  if (typeof window.cambiarPestana === 'function') {
    window.cambiarPestana('clientes');
  } else if (typeof window.mostrarSeccion === 'function') {
    window.mostrarSeccion('sec-clientes');
  }
}

function _recalcularPreciosItemsPedidoActualPf() {
  const tipoCli = _pfClienteActual?.tipo_cliente || _pfClienteActual?.lista_precio || 'normal';
  for (const it of _pfItemsPedido) {
    const prod = _pfCatalogoProductos.find(p => String(p.id) === String(it.producto_id));
    if (!prod) continue;
    const modo = it.modo_venta === 'unidad' ? 'unidad' : 'bulto';
    const factor = _unidadesPorEmpaqueProductoPf(prod);
    const precioUnit = _precioPorModoVentaPf(prod, tipoCli, modo);
    const cant = _parsearNumeroPf(it.cantidad, 0);
    it.unidades_por_empaque = factor;
    it.unidades_totales = modo === 'bulto' ? cant * factor : cant;
    it.precio_unitario_usd = precioUnit;
    it.subtotal_usd = Number((cant * precioUnit).toFixed(4));
  }
}

function seleccionarClientePosPf() {
  const sel = document.getElementById('pf-pos-cliente');
  const idVal = sel?.value || '';
  _pfClienteActual = _pfCatalogoClientes.find(c => String(c.id) === String(idVal)) || null;
  _recalcularPreciosItemsPedidoActualPf();
  renderizarResumenClientePosPf();
  renderizarCatalogoProductosPosPf();
  renderizarCajaSeleccionadoPosPf();
  renderizarItemsPedidoPosPf();
}

function renderizarResumenClientePosPf() {
  const card = document.getElementById('pf-pos-tarjeta-cliente');
  if (!card) return;
  if (!_pfClienteActual) {
    card.innerHTML = 'Selecciona un cliente para consultar su deuda pendiente, crédito y envases en calle.';
    return;
  }

  const escala = _etiquetaEscalaPf(_pfClienteActual.tipo_cliente || _pfClienteActual.lista_precio || 'normal');
  const deudaUsd = _parsearNumeroPf(_pfClienteActual.saldo_pendiente_usd ?? _pfClienteActual.deuda_usd, 0);
  const envasesCalle = _obtenerCasillerosPendientesClientePf({ cliente_id: _pfClienteActual.id });
  const cond = document.getElementById('pf-pos-condicion')?.value || 'Crédito';

  card.innerHTML = `
    <div class="pf-deuda-top">
      <div>
        <strong>${_escaparPf(_pfClienteActual.nombre || _pfClienteActual.razon_social || 'Cliente')}</strong>
        <span class="pf-mini">RIF: ${_escaparPf(_rifClientePf(_pfClienteActual) || '—')} · Lista: <strong>${_escaparPf(escala)}</strong></span>
      </div>
      <div style="text-align:right;">
        <div style="font-size:13px; font-weight:800; color:#be123c;">Deuda: ${_usdPf(deudaUsd)}</div>
        <div class="pf-mini">Casilleros en calle: <strong>${envasesCalle}</strong></div>
      </div>
    </div>
    <div class="pf-vigente-pill">Condición seleccionada: ${_escaparPf(cond)}</div>
  `;
}

function limpiarBusquedaPosPf() {
  const inp = document.getElementById('pf-pos-buscar');
  if (inp) inp.value = '';
  _pfCategoriaFiltro = 'Todo';
  renderizarCatalogoProductosPosPf();
}

window.__pfSetCategoriaIdx = function (idx) {
  const lista = Array.isArray(window.__pfCategoriasLista) ? window.__pfCategoriasLista : ['Todo'];
  _pfCategoriaFiltro = lista[idx] || 'Todo';
  renderizarCatalogoProductosPosPf();
};

function renderizarCatalogoProductosPosPf() {
  const catWrap = document.getElementById('pf-pos-categorias');
  const recWrap = document.getElementById('pf-pos-recientes');
  const todWrap = document.getElementById('pf-pos-todos');
  if (!recWrap || !todWrap) return;

  const categoriasSet = new Set(['Todo']);
  for (const p of _pfCatalogoProductos) {
    categoriasSet.add(_categoriaProductoPf(p));
  }
  const cats = Array.from(categoriasSet);
  window.__pfCategoriasLista = cats;

  if (catWrap) {
    catWrap.innerHTML = cats.map((c, idx) => `
      <button type="button" class="pf-cat-btn ${_pfCategoriaFiltro === c ? 'activo' : ''}" onclick="window.__pfSetCategoriaIdx(${idx})">
        ${_escaparPf(c)}
      </button>
    `).join('');
  }

  const q = (document.getElementById('pf-pos-buscar')?.value || '').trim().toLowerCase();
  const tipoCli = _pfClienteActual?.tipo_cliente || _pfClienteActual?.lista_precio || 'normal';

  const filtrados = _pfCatalogoProductos.filter(p => {
    if (p.activo === false) return false;
    const catOk = _pfCategoriaFiltro === 'Todo' || _categoriaProductoPf(p) === _pfCategoriaFiltro;
    if (!catOk) return false;
    if (!q) return true;
    return _nombreProductoPf(p).toLowerCase().includes(q) || _skuProductoPf(p).toLowerCase().includes(q);
  });

  const pintarTarjeta = (p) => {
    const sel = _pfProductoSeleccionado && String(_pfProductoSeleccionado.id) === String(p.id);
    const precio = _precioBultoPorEscalaPf(p, tipoCli);
    const stock = _stockProductoPf(p);
    const factor = _unidadesPorEmpaqueProductoPf(p);
    const idJs = _escaparJsStrPf(p.id);
    return `
      <div class="pf-prod-card ${sel ? 'seleccionado' : ''}" onclick="seleccionarProductoPosPf('${idJs}')">
        <div class="pf-prod-meta">
          <span>${_escaparPf(_skuProductoPf(p))}</span>
          <span>Stock: ${stock}${factor > 1 ? ` (${factor}/bto)` : ''}</span>
        </div>
        <div class="pf-prod-banner">${_escaparPf(_siglaProductoPf(p))}</div>
        <div class="pf-prod-nombre">${_escaparPf(_nombreProductoPf(p))}</div>
        <div class="pf-prod-precio">${_usdPf(precio)}${factor > 1 ? ' / bto' : ''}</div>
      </div>
    `;
  };

  recWrap.innerHTML = filtrados.slice(0, 4).map(pintarTarjeta).join('') || '<span class="pf-mini">Sin productos recientes.</span>';
  todWrap.innerHTML = filtrados.map(pintarTarjeta).join('') || '<span class="pf-mini">No hay productos que coincidan.</span>';
}

function seleccionarProductoPosPf(productoId) {
  const prod = _pfCatalogoProductos.find(p => String(p.id) === String(productoId));
  if (!prod) return;
  _pfProductoSeleccionado = prod;
  const factor = _unidadesPorEmpaqueProductoPf(prod);
  if (factor <= 1) {
    _pfModoVentaSeleccionado = 'unidad';
  }
  renderizarCatalogoProductosPosPf();
  renderizarCajaSeleccionadoPosPf();
}

function cambiarModoVentaSeleccionadoPf(modo) {
  if (!_pfProductoSeleccionado) return;
  const factor = _unidadesPorEmpaqueProductoPf(_pfProductoSeleccionado);
  _pfModoVentaSeleccionado = (modo === 'unidad' && factor > 1) ? 'unidad' : 'bulto';
  renderizarCajaSeleccionadoPosPf();
}

function renderizarCajaSeleccionadoPosPf() {
  const box = document.getElementById('pf-pos-sel-box');
  if (!box) return;
  if (!_pfProductoSeleccionado) {
    box.innerHTML = `
      <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
      <div style="font-size:13px; color:#64748b; margin-top:6px;">Toca un cuadrito de producto para cargarlo aquí.</div>
    `;
    return;
  }

  const tipoCli = _pfClienteActual?.tipo_cliente || _pfClienteActual?.lista_precio || 'normal';
  const factor = _unidadesPorEmpaqueProductoPf(_pfProductoSeleccionado);
  const pres = _presentacionProductoPf(_pfProductoSeleccionado);
  const modo = factor > 1 ? (_pfModoVentaSeleccionado === 'unidad' ? 'unidad' : 'bulto') : 'unidad';
  const precio = _precioPorModoVentaPf(_pfProductoSeleccionado, tipoCli, modo);
  const precioBulto = _precioBultoPorEscalaPf(_pfProductoSeleccionado, tipoCli);
  const stock = _stockProductoPf(_pfProductoSeleccionado);
  const bultosAprox = factor > 1 ? (stock / factor).toFixed(1) : stock;

  const selectorModoHtml = factor > 1 ? `
    <div style="display:flex; align-items:center; gap:8px; margin-top:8px; flex-wrap:wrap;">
      <span style="font-size:11.5px; font-weight:700; color:#334155;">Vender por:</span>
      <div class="pf-modo-group">
        <button type="button" class="pf-modo-btn ${modo === 'bulto' ? 'activo' : ''}" onclick="cambiarModoVentaSeleccionadoPf('bulto')">
          ${_escaparPf(pres)} (${factor} und.)
        </button>
        <button type="button" class="pf-modo-btn ${modo === 'unidad' ? 'activo' : ''}" onclick="cambiarModoVentaSeleccionadoPf('unidad')">
          Unidad suelta (÷${factor})
        </button>
      </div>
    </div>
  ` : '';

  const detalleCalculoHtml = factor > 1
    ? `Bulto (${factor} und.): ${_usdPf(precioBulto)} · Unitario (÷${factor}): ${_usdPf(precioBulto / factor)} · Disp: ${stock} und. (~${bultosAprox} bultos)`
    : `Stock: ${stock} und. · Precio: ${_usdPf(precio)}`;

  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
      <div>
        <div style="font-size:11px; font-weight:800; color:#2563eb; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
        <div style="font-size:14px; font-weight:700; color:#0f172a; margin-top:2px;">${_escaparPf(_nombreProductoPf(_pfProductoSeleccionado))}</div>
        <div class="pf-mini">SKU: ${_escaparPf(_skuProductoPf(_pfProductoSeleccionado))} · ${detalleCalculoHtml}</div>
        ${selectorModoHtml}
      </div>
      <div style="display:flex; align-items:center; gap:6px; margin-top:4px;">
        <input id="pf-pos-cant-input" type="number" min="1" step="1" value="1" style="width:72px; padding:5px 8px; font-size:13px;" />
        <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" style="height:32px;" onclick="agregarProductoSeleccionadoAlPedidoPf()">
          + Agregar
        </button>
      </div>
    </div>
  `;
}

function agregarProductoSeleccionadoAlPedidoPf() {
  if (!_pfProductoSeleccionado) return;
  const cant = Math.max(1, parseInt(document.getElementById('pf-pos-cant-input')?.value, 10) || 1);
  const tipoCli = _pfClienteActual?.tipo_cliente || _pfClienteActual?.lista_precio || 'normal';
  const factor = _unidadesPorEmpaqueProductoPf(_pfProductoSeleccionado);
  const modo = factor > 1 ? (_pfModoVentaSeleccionado === 'unidad' ? 'unidad' : 'bulto') : 'unidad';
  const precioUnit = _precioPorModoVentaPf(_pfProductoSeleccionado, tipoCli, modo);
  const unidadesTotales = modo === 'bulto' ? cant * factor : cant;
  const pid = _pfProductoSeleccionado.id;

  const existente = _pfItemsPedido.find(
    i => String(i.producto_id) === String(pid) && (i.modo_venta || 'bulto') === modo
  );

  if (existente) {
    existente.cantidad = _parsearNumeroPf(existente.cantidad, 0) + cant;
    existente.unidades_por_empaque = factor;
    existente.unidades_totales = _parsearNumeroPf(existente.unidades_totales, 0) + unidadesTotales;
    existente.precio_unitario_usd = precioUnit;
    existente.subtotal_usd = Number((existente.cantidad * precioUnit).toFixed(4));
  } else {
    _pfItemsPedido.push({
      producto_id: pid,
      sku: _skuProductoPf(_pfProductoSeleccionado),
      nombre: _nombreProductoPf(_pfProductoSeleccionado),
      fefo: _loteFefoProductoPf(_pfProductoSeleccionado),
      modo_venta: modo,
      unidades_por_empaque: factor,
      unidades_totales: unidadesTotales,
      cantidad: cant,
      precio_unitario_usd: precioUnit,
      subtotal_usd: Number((cant * precioUnit).toFixed(4))
    });
  }

  renderizarItemsPedidoPosPf();
}

function quitarItemPedidoPosPf(index) {
  _pfItemsPedido.splice(index, 1);
  renderizarItemsPedidoPosPf();
}

function renderizarItemsPedidoPosPf() {
  const tbody = document.getElementById('pf-pos-items-tbody');
  const totalEl = document.getElementById('pf-pos-total-display');
  const casEl = document.getElementById('pf-pos-resumen-casilleros');
  if (!tbody) return;

  if (_pfItemsPedido.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6">Aún no hay productos añadidos al pedido.</td></tr>';
  } else {
    tbody.innerHTML = _pfItemsPedido.map((it, idx) => {
      const cant = _parsearNumeroPf(it.cantidad, 0);
      const precio = _parsearNumeroPf(it.precio_unitario_usd, 0);
      const sub = Number((cant * precio).toFixed(4));
      const factor = Math.max(1, _parsearNumeroPf(it.unidades_por_empaque, 1));
      const modo = it.modo_venta === 'unidad' ? 'unidad' : 'bulto';
      const undReales = _unidadesRealesItemPf(it);
      const etqTipo = factor > 1
        ? (modo === 'bulto' ? `${cant} bto (${undReales} und.)` : `${cant} und. sueltas`)
        : `${cant} und.`;

      return `
        <tr>
          <td><strong>${_escaparPf(it.sku)}</strong><span class="pf-mini">${_escaparPf(it.nombre || '')}</span></td>
          <td>${_escaparPf(it.fefo || '—')}</td>
          <td><strong>${_escaparPf(etqTipo)}</strong></td>
          <td>${_usdPf(precio)}<span class="pf-mini">${factor > 1 ? (modo === 'bulto' ? 'por bulto' : 'por unidad') : 'por unidad'}</span></td>
          <td><strong>${_usdPf(sub)}</strong></td>
          <td><button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="quitarItemPedidoPosPf(${idx})">✕</button></td>
        </tr>
      `;
    }).join('');
  }

  const totalUsd = _pfItemsPedido.reduce((acc, it) => acc + _parsearNumeroPf(it.cantidad, 0) * _parsearNumeroPf(it.precio_unitario_usd, 0), 0);
  const tasa = _obtenerTasaActivaPf();
  const totalBs = totalUsd * tasa;
  if (totalEl) totalEl.textContent = `${_usdPf(totalUsd)} · ${_bsPf(totalBs, 4)}`;

  const pendPrev = _obtenerCasillerosPendientesClientePf({ cliente_id: _pfClienteActual?.id });
  const despAct = _calcularCasillerosEnDespachoPf(_pfItemsPedido);
  if (casEl) casEl.textContent = _formatearNotaCasillerosPf(pendPrev, despAct);
}

async function enviarPedidoPosAFacturacion() {
  if (!_pfClienteActual) {
    alert('Selecciona un cliente antes de enviar el pedido.');
    return;
  }
  if (!Array.isArray(_pfItemsPedido) || _pfItemsPedido.length === 0) {
    alert('Agrega al menos un producto al pedido.');
    return;
  }

  const clienteDb = _clienteDbPf();
  if (!clienteDb) {
    alert('No se encontró la conexión activa de base de datos.');
    return;
  }

  const totalUsd = Number(
    _pfItemsPedido.reduce((acc, it) => acc + _parsearNumeroPf(it.cantidad, 0) * _parsearNumeroPf(it.precio_unitario_usd, 0), 0).toFixed(4)
  );
  const tasa = _obtenerTasaActivaPf();
  const totalBs = Number((totalUsd * tasa).toFixed(4));
  const usuario = _usuarioActualPf();
  const condicion = document.getElementById('pf-pos-condicion')?.value || 'Crédito';
  const obsRaw = (document.getElementById('pf-pos-obs')?.value || '').trim();
  const listaPrecio = _pfClienteActual.tipo_cliente || _pfClienteActual.lista_precio || 'normal';
  const obsFinal = [
    `Lista: ${_etiquetaEscalaPf(listaPrecio)}`,
    `Condición: ${condicion}`,
    obsRaw
  ].filter(Boolean).join(' · ');

  const numeroPedido = `PED-${String((_pfPedidosCache.length || 0) + 1).padStart(4, '0')}`;

  const { error } = await clienteDb.from('pedidos').insert({
    numero_pedido: numeroPedido,
    cliente_id: _pfClienteActual.id,
    cliente_nombre: _pfClienteActual.nombre || _pfClienteActual.razon_social || 'Cliente',
    vendedor: usuario,
    creado_por: usuario,
    items: _pfItemsPedido,
    total_usd: totalUsd,
    total_bs: totalBs,
    observaciones: obsFinal || null,
    estado: 'pendiente_facturacion'
  });

  if (error) {
    alert('Error guardando pedido en SQL: ' + error.message);
    return;
  }

  _pfItemsPedido = [];
  const obsEl = document.getElementById('pf-pos-obs');
  if (obsEl) obsEl.value = '';
  renderizarItemsPedidoPosPf();

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Pedido ${numeroPedido} enviado a Administración para verificación y facturación.`;

  await cargarPedidosFacturacion();
}

function filtrarPedidosSoloHoyPf() {
  const hoy = _fechaLocalIsoPf(new Date());
  const inpDesde = document.getElementById('pf-filtro-ped-desde');
  const inpHasta = document.getElementById('pf-filtro-ped-hasta');
  if (inpDesde) inpDesde.value = hoy;
  if (inpHasta) inpHasta.value = hoy;
  renderizarTablaPedidosPf();
}

function limpiarFiltrosPedidosPf() {
  const txt = document.getElementById('pf-filtro-ped-texto');
  const est = document.getElementById('pf-filtro-ped-estado');
  const inpDesde = document.getElementById('pf-filtro-ped-desde');
  const inpHasta = document.getElementById('pf-filtro-ped-hasta');
  if (txt) txt.value = '';
  if (est) est.value = '';
  if (inpDesde) inpDesde.value = '';
  if (inpHasta) inpHasta.value = '';
  renderizarTablaPedidosPf();
}

function _itemsDesdePedidoPf(ped) {
  if (Array.isArray(ped?.items)) return ped.items;
  if (typeof ped?.items === 'string') {
    try {
      const parsed = JSON.parse(ped.items);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }
  return [];
}

function renderizarTablaPedidosPf() {
  const tbody = document.getElementById('pf-tabla-pedidos');
  if (!tbody) return;

  const esAdmin = _esAdministradorPf();
  const usuario = _usuarioActualPf().trim().toLowerCase();
  const cols = esAdmin ? 8 : 7;

  const hoy = _fechaLocalIsoPf(new Date());
  const inpDesde = document.getElementById('pf-filtro-ped-desde');
  const inpHasta = document.getElementById('pf-filtro-ped-hasta');

  let desde = inpDesde ? inpDesde.value : hoy;
  let hasta = inpHasta ? inpHasta.value : hoy;

  if (!inpDesde && !inpHasta) {
    desde = hoy;
    hasta = hoy;
  }

  const q = (document.getElementById('pf-filtro-ped-texto')?.value || '').trim().toLowerCase();
  const est = (document.getElementById('pf-filtro-ped-estado')?.value || '').trim().toLowerCase();

  const lblRango = document.getElementById('pf-ped-rango-label');
  if (lblRango) {
    if (desde && hasta && desde === hasta && desde === hoy) {
      lblRango.textContent = `(Solo hoy: ${hoy})`;
    } else if (desde || hasta) {
      lblRango.textContent = `(Desde: ${desde || 'inicio'} · Hasta: ${hasta || 'hoy'})`;
    } else {
      lblRango.textContent = '(Todas las fechas)';
    }
  }

  const filtrados = _pfPedidosCache.filter(p => {
    if (!esAdmin) {
      const venPed = String(p.vendedor || p.creado_por || '').trim().toLowerCase();
      if (venPed && usuario && venPed !== usuario) return false;
    }

    const fechaIso = _extraerFechaIsoPedidoPf(p);
    if (desde && (!fechaIso || fechaIso < desde)) return false;
    if (hasta && (!fechaIso || fechaIso > hasta)) return false;

    const e = String(p.estado || 'pendiente_facturacion').toLowerCase();
    if (est && e !== est) return false;
    if (!q) return true;
    const nro = String(p.numero_pedido || p.id || '').toLowerCase();
    const cli = String(p.cliente_nombre || '').toLowerCase();
    const ven = String(p.vendedor || p.creado_por || '').toLowerCase();
    return nro.includes(q) || cli.includes(q) || ven.includes(q);
  });

  let pendCnt = 0;
  let pendMonto = 0;
  let aprobCnt = 0;

  for (const p of filtrados) {
    const e = String(p.estado || 'pendiente_facturacion').toLowerCase();
    const m = _parsearNumeroPf(p.total_usd, 0);
    if (e === 'pendiente_facturacion' || e === 'pendiente') {
      pendCnt++;
      pendMonto += m;
    } else if (e === 'aprobado_facturado' || e === 'facturado' || e === 'aprobado') {
      aprobCnt++;
    }
  }

  const elTot = document.getElementById('pf-kpi-ped-total');
  const elPend = document.getElementById('pf-kpi-ped-pend');
  const elMonto = document.getElementById('pf-kpi-ped-monto');
  const elAprob = document.getElementById('pf-kpi-ped-aprob');
  if (elTot) elTot.textContent = String(filtrados.length);
  if (elPend) elPend.textContent = String(pendCnt);
  if (elMonto) elMonto.textContent = _usdPf(pendMonto);
  if (elAprob) elAprob.textContent = String(aprobCnt);

  if (filtrados.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${cols}">No hay pedidos para el rango de fecha seleccionado.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtrados.map(p => {
    const idJs = _escaparJsStrPf(p.id);
    const items = _itemsDesdePedidoPf(p);
    const undTot = items.reduce((a, b) => a + _unidadesRealesItemPf(b), 0);
    const fechaTxt = _fechaHoraPf(p.fecha_creacion || p.created_at || p.fecha);
    const nro = p.numero_pedido || `PED-${p.id}`;
    const vend = p.vendedor || p.creado_por || '—';
    const lista = _etiquetaEscalaPf(p.lista_precio || 'normal');
    const totalUsd = _parsearNumeroPf(p.total_usd, 0);
    const totalBs = _parsearNumeroPf(p.total_bs, 0);

    return `
      <tr>
        <td><strong>${_escaparPf(nro)}</strong><span class="pf-mini">${_escaparPf(fechaTxt)}</span></td>
        <td><strong>${_escaparPf(p.cliente_nombre || 'Cliente')}</strong><span class="pf-mini">Lista: ${_escaparPf(lista)}</span></td>
        <td>${_escaparPf(vend)}</td>
        <td><strong>${undTot} und.</strong><span class="pf-mini">${items.length} renglón(es)</span></td>
        <td style="text-align:right;"><strong>${_usdPf(totalUsd)}</strong></td>
        <td style="text-align:right;">${_bsPf(totalBs, 2)}</td>
        <td>${_badgeEstadoPedidoPf(p.estado)}</td>
        ${esAdmin ? `
          <td>
            <div class="pf-actions">
              <button type="button" class="btn-accion-admin btn-editar-usr" onclick="abrirModalEvaluarPedidoPf('${idJs}')">Revisar</button>
              <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarPedidoPf('${idJs}')">Borrar</button>
            </div>
          </td>
        ` : ''}
      </tr>
    `;
  }).join('');
}

async function eliminarPedidoPf(pedidoId) {
  if (!_esAdministradorPf()) {
    alert('Solo los usuarios administradores pueden eliminar pedidos.');
    return;
  }
  if (!confirm('¿Eliminar este pedido de SQL?')) return;
  const clienteDb = _clienteDbPf();
  if (!clienteDb) return;
  const { error } = await clienteDb.from('pedidos').delete().eq('id', pedidoId);
  if (error) {
    alert('Error eliminando pedido: ' + error.message);
    return;
  }
  await cargarPedidosFacturacion();
}

function renderizarColaFacturacionPf() {
  if (!_esAdministradorPf()) return;
  const tbody = document.getElementById('pf-tabla-cola-facturacion');
  const mobileWrap = document.getElementById('pf-cola-facturacion-mobile');
  const elCola = document.getElementById('pf-kpi-fac-cola');
  if (!tbody) return;

  const cola = _pfPedidosCache.filter(p => {
    const e = String(p.estado || 'pendiente_facturacion').toLowerCase();
    return e === 'pendiente_facturacion' || e === 'pendiente';
  });

  if (elCola) elCola.textContent = String(cola.length);

  if (cola.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">No hay pedidos pendientes por evaluar en facturación.</td></tr>';
    if (mobileWrap) {
      mobileWrap.innerHTML = '<div class="pf-m-card"><span class="pf-mini">No hay pedidos pendientes por evaluar en facturación.</span></div>';
    }
    return;
  }

  tbody.innerHTML = cola.map(p => {
    const idJs = _escaparJsStrPf(p.id);
    const items = _itemsDesdePedidoPf(p);
    const undTot = items.reduce((a, b) => a + _unidadesRealesItemPf(b), 0);
    const fechaTxt = _fechaHoraPf(p.fecha_creacion || p.created_at || p.fecha);
    const nro = p.numero_pedido || `PED-${p.id}`;
    const vend = p.vendedor || p.creado_por || '—';
    const lista = _etiquetaEscalaPf(p.lista_precio || 'normal');
    const totalUsd = _parsearNumeroPf(p.total_usd, 0);
    const totalBs = _parsearNumeroPf(p.total_bs, 0);

    return `
      <tr>
        <td><strong>${_escaparPf(nro)}</strong><span class="pf-mini">${_escaparPf(fechaTxt)}</span></td>
        <td><strong>${_escaparPf(p.cliente_nombre || 'Cliente')}</strong><span class="pf-mini">Lista: ${_escaparPf(lista)}</span></td>
        <td>${_escaparPf(vend)}</td>
        <td><strong>${undTot} und.</strong><span class="pf-mini">${items.length} renglón(es)</span></td>
        <td style="text-align:right;"><strong>${_usdPf(totalUsd)}</strong></td>
        <td style="text-align:right;">${_bsPf(totalBs, 2)}</td>
        <td>
          <div class="pf-actions">
            <button type="button" class="btn-accion-admin btn-activar-usr" onclick="abrirModalEvaluarPedidoPf('${idJs}')">Evaluar / Facturar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  if (mobileWrap) {
    mobileWrap.innerHTML = cola.map(p => {
      const idJs = _escaparJsStrPf(p.id);
      const items = _itemsDesdePedidoPf(p);
      const undTot = items.reduce((a, b) => a + _unidadesRealesItemPf(b), 0);
      const fechaTxt = _fechaHoraPf(p.fecha_creacion || p.created_at || p.fecha);
      const nro = p.numero_pedido || `PED-${p.id}`;
      const vend = p.vendedor || p.creado_por || '—';
      const lista = _etiquetaEscalaPf(p.lista_precio || 'normal');
      const totalUsd = _parsearNumeroPf(p.total_usd, 0);
      const totalBs = _parsearNumeroPf(p.total_bs, 0);

      return `
        <div class="pf-m-card">
          <div class="pf-m-top">
            <div>
              <div style="font-size:13.5px; font-weight:800; color:#0f172a;">${_escaparPf(nro)} · ${_escaparPf(p.cliente_nombre || 'Cliente')}</div>
              <span class="pf-mini">${_escaparPf(fechaTxt)}</span>
            </div>
            <span class="pf-badge-pendiente">Pendiente</span>
          </div>
          <div class="pf-m-grid">
            <div><span class="pf-m-lbl">Vendedor</span><span class="pf-m-val">${_escaparPf(vend)}</span></div>
            <div><span class="pf-m-lbl">Lista</span><span class="pf-m-val">${_escaparPf(lista)}</span></div>
            <div><span class="pf-m-lbl">Ítems</span><span class="pf-m-val">${undTot} und. (${items.length})</span></div>
            <div><span class="pf-m-lbl">Total</span><span class="pf-m-val" style="color:#15803d;">${_usdPf(totalUsd)} <span class="pf-mini" style="display:inline;">(${_bsPf(totalBs, 2)})</span></span></div>
          </div>
          <button type="button" class="btn-accion-admin btn-activar-usr pf-m-btn" onclick="abrirModalEvaluarPedidoPf('${idJs}')">
            Evaluar / Facturar
          </button>
        </div>
      `;
    }).join('');
  }
}

function filtrarFacturasSoloHoyPf() {
  if (!_esAdministradorPf()) return;
  const hoy = _fechaLocalIsoPf(new Date());
  const inpDesde = document.getElementById('pf-filtro-fac-desde');
  const inpHasta = document.getElementById('pf-filtro-fac-hasta');
  if (inpDesde) inpDesde.value = hoy;
  if (inpHasta) inpHasta.value = hoy;
  renderizarTablaFacturasPf();
}

function limpiarFiltrosFacturasPf() {
  if (!_esAdministradorPf()) return;
  const txt = document.getElementById('pf-filtro-fac-texto');
  const inpDesde = document.getElementById('pf-filtro-fac-desde');
  const inpHasta = document.getElementById('pf-filtro-fac-hasta');
  if (txt) txt.value = '';
  if (inpDesde) inpDesde.value = '';
  if (inpHasta) inpHasta.value = '';
  renderizarTablaFacturasPf();
}

function renderizarTablaFacturasPf() {
  if (!_esAdministradorPf()) return;
  const tbody = document.getElementById('pf-tabla-facturas');
  const mobileWrap = document.getElementById('pf-facturas-mobile');
  if (!tbody) return;

  const hoy = _fechaLocalIsoPf(new Date());
  const inpDesde = document.getElementById('pf-filtro-fac-desde');
  const inpHasta = document.getElementById('pf-filtro-fac-hasta');

  let desde = inpDesde ? inpDesde.value : hoy;
  let hasta = inpHasta ? inpHasta.value : hoy;

  if (!inpDesde && !inpHasta) {
    desde = hoy;
    hasta = hoy;
  }

  const q = (document.getElementById('pf-filtro-fac-texto')?.value || '').trim().toLowerCase();

  const lblRango = document.getElementById('pf-fac-rango-label');
  if (lblRango) {
    if (desde && hasta && desde === hasta && desde === hoy) {
      lblRango.textContent = `(Solo hoy: ${hoy})`;
    } else if (desde || hasta) {
      lblRango.textContent = `(Desde: ${desde || 'inicio'} · Hasta: ${hasta || 'hoy'})`;
    } else {
      lblRango.textContent = '(Todas las fechas)';
    }
  }

  const filtradas = _pfFacturasCache.filter(fac => {
    const fechaIso = _extraerFechaIsoFacturaPf(fac);
    if (desde && (!fechaIso || fechaIso < desde)) return false;
    if (hasta && (!fechaIso || fechaIso > hasta)) return false;

    if (!q) return true;
    const nroFac = String(fac.numero_factura || fac.id || '').toLowerCase();
    const pedRef = String(fac.numero_pedido || fac.pedido_id || '').toLowerCase();
    const cli = String(fac.cliente_nombre || '').toLowerCase();
    const apr = String(fac.aprobado_por || fac.creado_por || '').toLowerCase();
    return nroFac.includes(q) || pedRef.includes(q) || cli.includes(q) || apr.includes(q);
  });

  let emitidasCnt = 0;
  let totalUsd = 0;
  let totalBs = 0;

  for (const f of filtradas) {
    const est = String(f.estado || 'emitida').toLowerCase();
    if (est !== 'anulada') {
      emitidasCnt++;
      totalUsd += _parsearNumeroPf(f.total_usd, 0);
      totalBs += _parsearNumeroPf(f.total_bs, 0);
    }
  }

  const elEmit = document.getElementById('pf-kpi-fac-emitidas');
  const elUsd = document.getElementById('pf-kpi-fac-usd');
  const elBs = document.getElementById('pf-kpi-fac-bs');
  if (elEmit) elEmit.textContent = String(emitidasCnt);
  if (elUsd) elUsd.textContent = _usdPf(totalUsd);
  if (elBs) elBs.textContent = _bsPf(totalBs, 2);

  if (filtradas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay facturas para el rango de fecha seleccionado.</td></tr>';
    if (mobileWrap) {
      mobileWrap.innerHTML = '<div class="pf-m-card"><span class="pf-mini">No hay facturas para el rango de fecha seleccionado.</span></div>';
    }
    return;
  }

  tbody.innerHTML = filtradas.map(fac => {
    const idJs = _escaparJsStrPf(fac.id);
    const nroFac = fac.numero_factura || `FAC-${fac.id}`;
    const fechaTxt = _fechaHoraPf(fac.fecha_emision || fac.fecha_creacion || fac.created_at);
    const pedRef = fac.numero_pedido || (fac.pedido_id ? `PED-${fac.pedido_id}` : '—');
    const aprobadoPor = fac.aprobado_por || fac.creado_por || '—';

    return `
      <tr>
        <td><strong>${_escaparPf(nroFac)}</strong><span class="pf-mini">${_escaparPf(fechaTxt)}</span></td>
        <td>${_escaparPf(pedRef)}</td>
        <td><strong>${_escaparPf(fac.cliente_nombre || 'Cliente')}</strong></td>
        <td>${_escaparPf(aprobadoPor)}</td>
        <td style="text-align:right;"><strong>${_usdPf(_parsearNumeroPf(fac.total_usd, 0))}</strong></td>
        <td style="text-align:right;">${_bsPf(_parsearNumeroPf(fac.total_bs, 0), 2)}</td>
        <td>${_badgeEstadoFacturaPf(fac.estado)}</td>
        <td>
          <button type="button" class="btn-accion-admin btn-editar-usr pf-btn-sm" onclick="verDetalleFacturaPf('${idJs}')">Ver</button>
        </td>
      </tr>
    `;
  }).join('');

  if (mobileWrap) {
    mobileWrap.innerHTML = filtradas.map(fac => {
      const idJs = _escaparJsStrPf(fac.id);
      const nroFac = fac.numero_factura || `FAC-${fac.id}`;
      const fechaTxt = _fechaHoraPf(fac.fecha_emision || fac.fecha_creacion || fac.created_at);
      const pedRef = fac.numero_pedido || (fac.pedido_id ? `PED-${fac.pedido_id}` : '—');
      const aprobadoPor = fac.aprobado_por || fac.creado_por || '—';
      const totalUsd = _parsearNumeroPf(fac.total_usd, 0);
      const totalBs = _parsearNumeroPf(fac.total_bs, 0);

      return `
        <div class="pf-m-card">
          <div class="pf-m-top">
            <div>
              <div style="font-size:13.5px; font-weight:800; color:#0f172a;">${_escaparPf(nroFac)} · ${_escaparPf(fac.cliente_nombre || 'Cliente')}</div>
              <span class="pf-mini">${_escaparPf(fechaTxt)} · Ref: ${_escaparPf(pedRef)}</span>
            </div>
            ${_badgeEstadoFacturaPf(fac.estado)}
          </div>
          <div class="pf-m-grid">
            <div><span class="pf-m-lbl">Aprobado por</span><span class="pf-m-val">${_escaparPf(aprobadoPor)}</span></div>
            <div><span class="pf-m-lbl">Total</span><span class="pf-m-val" style="color:#15803d;">${_usdPf(totalUsd)} <span class="pf-mini" style="display:inline;">(${_bsPf(totalBs, 2)})</span></span></div>
          </div>
          <button type="button" class="btn-accion-admin btn-editar-usr pf-m-btn" onclick="verDetalleFacturaPf('${idJs}')">
            Ver Detalle
          </button>
        </div>
      `;
    }).join('');
  }
}

function abrirModalEvaluarPedidoPf(pedidoId) {
  if (!_esAdministradorPf()) {
    alert('Solo los usuarios administradores pueden verificar y aprobar pedidos.');
    return;
  }

  const ped = _pfPedidosCache.find(p => String(p.id) === String(pedidoId));
  if (!ped) return;

  _pfPedidoEditandoFacturacion = ped;
  _pfItemsEdicionFacturacion = _itemsDesdePedidoPf(ped).map(it => ({ ...it }));

  const overlay = document.getElementById('pf-modal-evaluar-overlay');
  if (!overlay) return;

  document.getElementById('pf-titulo-evaluar').textContent =
    `Evaluar Pedido: ${ped.numero_pedido || `PED-${ped.id}`}`;
  document.getElementById('pf-subtitulo-evaluar').textContent =
    `Vendedor: ${ped.vendedor || ped.creado_por || '—'} · Condición: ${ped.condicion_pago || 'Crédito'}`;

  document.getElementById('pf-eval-info-cliente').innerHTML = `
    <strong>Cliente:</strong> ${_escaparPf(ped.cliente_nombre || 'Cliente')} ·
    <strong>Lista:</strong> ${_escaparPf(_etiquetaEscalaPf(ped.lista_precio || 'normal'))}
    ${ped.observaciones ? `<br><strong>Observaciones:</strong> ${_escaparPf(ped.observaciones)}` : ''}
  `;

  const tbody = document.getElementById('pf-eval-items-tbody');
  tbody.innerHTML = _pfItemsEdicionFacturacion.map(it => {
    const cant = _parsearNumeroPf(it.cantidad, 0);
    const undReales = _unidadesRealesItemPf(it);
    const pUnit = _parsearNumeroPf(it.precio_unitario_usd, 0);
    const sub = Number((cant * pUnit).toFixed(4));
    const cas = _calcularCasillerosItemPf(it);
    const modoLbl = it.modo_venta === 'unidad' ? 'Unidad' : 'Bulto';
    return `
      <tr>
        <td><strong>${_escaparPf(it.sku || '')}</strong> · ${_escaparPf(it.nombre || '')}<span class="pf-mini">Modalidad: ${modoLbl}</span></td>
        <td style="text-align:right;">${cant}</td>
        <td style="text-align:right;">${undReales} und.</td>
        <td style="text-align:right;">${_usdPf(pUnit)}</td>
        <td style="text-align:right;"><strong>${_usdPf(sub)}</strong></td>
        <td style="text-align:right;">${cas}</td>
      </tr>
    `;
  }).join('');

  const totalUsd = _pfItemsEdicionFacturacion.reduce((a, it) => a + _parsearNumeroPf(it.cantidad, 0) * _parsearNumeroPf(it.precio_unitario_usd, 0), 0);
  const tasa = _obtenerTasaActivaPf();
  const totalBs = totalUsd * tasa;

  const pendPrev = _obtenerCasillerosPendientesClientePf(ped);
  const despAct = _calcularCasillerosEnDespachoPf(_pfItemsEdicionFacturacion);

  document.getElementById('pf-eval-casilleros-nota').textContent = _formatearNotaCasillerosPf(pendPrev, despAct);
  document.getElementById('pf-eval-totales-monto').textContent = `${_usdPf(totalUsd)} · ${_bsPf(totalBs, 4)}`;

  overlay.style.display = 'flex';
}

function cerrarModalEvaluarPedidoPf() {
  const overlay = document.getElementById('pf-modal-evaluar-overlay');
  if (overlay) overlay.style.display = 'none';
  _pfPedidoEditandoFacturacion = null;
  _pfItemsEdicionFacturacion = [];
}

async function rechazarPedidoEvaluacionPf() {
  if (!_esAdministradorPf()) {
    alert('Solo los usuarios administradores pueden rechazar pedidos.');
    return;
  }
  if (!_pfPedidoEditandoFacturacion) return;
  if (!confirm('¿Rechazar este pedido?')) return;
  const clienteDb = _clienteDbPf();
  if (!clienteDb) return;

  const { error } = await clienteDb
    .from('pedidos')
    .update({ estado: 'rechazado' })
    .eq('id', _pfPedidoEditandoFacturacion.id);

  if (error) {
    alert('Error rechazando pedido: ' + error.message);
    return;
  }

  cerrarModalEvaluarPedidoPf();
  await cargarPedidosFacturacion();
}

async function _descontarStockProductosFacturaPf(items) {
  const clienteDb = _clienteDbPf();
  if (!clienteDb) return;

  for (const it of items) {
    if (!it?.producto_id) continue;
    const undDescontar = Math.abs(_unidadesRealesItemPf(it));
    if (undDescontar <= 0) continue;

    const prod = _pfCatalogoProductos.find(p => String(p.id) === String(it.producto_id));
    if (!prod) continue;

    const campoStock = _campoStockProductoPf(prod);
    const stockActual = _stockProductoPf(prod);
    const nuevoStock = Math.max(0, stockActual - undDescontar);

    await clienteDb
      .from('productos')
      .update({ [campoStock]: nuevoStock })
      .eq('id', prod.id);
  }
}

async function aprobarYFacturarPedidoPf() {
  if (!_esAdministradorPf()) {
    alert('Solo los usuarios administradores pueden aprobar y facturar pedidos.');
    return;
  }
  if (!_pfPedidoEditandoFacturacion) return;
  const clienteDb = _clienteDbPf();
  if (!clienteDb) {
    alert('No se encontró la conexión activa de base de datos.');
    return;
  }

  const ped = _pfPedidoEditandoFacturacion;
  const items = _pfItemsEdicionFacturacion;
  const totalUsd = Number(
    items.reduce((a, it) => a + _parsearNumeroPf(it.cantidad, 0) * _parsearNumeroPf(it.precio_unitario_usd, 0), 0).toFixed(4)
  );
  const tasa = _obtenerTasaActivaPf();
  const totalBs = Number((totalUsd * tasa).toFixed(4));
  const usuario = _usuarioActualPf();
  const numeroFactura = `FAC-${String((_pfFacturasCache.length || 0) + 1).padStart(4, '0')}`;

  const pendPrev = _obtenerCasillerosPendientesClientePf(ped);
  const despAct = _calcularCasillerosEnDespachoPf(items);
  const totalCasPend = pendPrev + despAct;

  const { error: errFac } = await clienteDb.from('facturas').insert({
    numero_factura: numeroFactura,
    pedido_id: ped.id,
    numero_pedido: ped.numero_pedido || null,
    cliente_id: ped.cliente_id ?? null,
    cliente_nombre: ped.cliente_nombre || 'Cliente',
    condicion_pago: ped.condicion_pago || 'Crédito',
    items,
    total_usd: totalUsd,
    total_bs: totalBs,
    saldo_pendiente_usd: totalUsd,
    casilleros_pendientes_previos: pendPrev,
    casilleros_despacho: despAct,
    total_casilleros_pendientes: totalCasPend,
    nota_casilleros: _formatearNotaCasillerosPf(pendPrev, despAct),
    aprobado_por: usuario,
    creado_por: usuario,
    estado: 'emitida',
    fecha_emision: new Date().toISOString()
  });

  if (errFac) {
    alert('Error emitiendo factura en SQL: ' + errFac.message);
    return;
  }

  await _descontarStockProductosFacturaPf(items);

  await clienteDb
    .from('pedidos')
    .update({ estado: 'aprobado_facturado' })
    .eq('id', ped.id);

  cerrarModalEvaluarPedidoPf();
  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Factura ${numeroFactura} emitida correctamente.`;

  await cargarPedidosFacturacion();
}

function verDetalleFacturaPf(facturaId) {
  if (!_esAdministradorPf()) return;
  const fac = _pfFacturasCache.find(f => String(f.id) === String(facturaId));
  if (!fac) return;

  const overlay = document.getElementById('pf-modal-factura-overlay');
  const cuerpo = document.getElementById('pf-cuerpo-factura-det');
  if (!overlay || !cuerpo) return;

  document.getElementById('pf-titulo-factura-det').textContent =
    `Factura: ${fac.numero_factura || `FAC-${fac.id}`}`;
  document.getElementById('pf-subtitulo-factura-det').textContent =
    `Cliente: ${fac.cliente_nombre || 'Cliente'} · Fecha: ${_fechaHoraPf(fac.fecha_emision || fac.created_at)}`;

  const items = Array.isArray(fac.items)
    ? fac.items
    : (typeof fac.items === 'string' ? (() => { try { return JSON.parse(fac.items); } catch (_) { return []; } })() : []);

  cuerpo.innerHTML = `
    <div class="pf-table-wrap">
      <table class="pf-table">
        <thead>
          <tr>
            <th>SKU / Producto</th>
            <th style="text-align:right;">Cant.</th>
            <th style="text-align:right;">Und. Reales</th>
            <th style="text-align:right;">Unit. USD</th>
            <th style="text-align:right;">Subtotal USD</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(it => {
            const c = _parsearNumeroPf(it.cantidad, 0);
            const undR = _unidadesRealesItemPf(it);
            const u = _parsearNumeroPf(it.precio_unitario_usd, 0);
            const s = _parsearNumeroPf(it.subtotal_usd ?? c * u, 0);
            const modoLbl = it.modo_venta === 'unidad' ? 'Unidad' : 'Bulto';
            return `
              <tr>
                <td><strong>${_escaparPf(it.sku || '')}</strong> · ${_escaparPf(it.nombre || '')} <span class="pf-mini">(${modoLbl})</span></td>
                <td style="text-align:right;">${c}</td>
                <td style="text-align:right;">${undR} und.</td>
                <td style="text-align:right;">${_usdPf(u)}</td>
                <td style="text-align:right;"><strong>${_usdPf(s)}</strong></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
    <div class="pf-totales-box">
      <span><strong>Aprobado por:</strong> ${_escaparPf(fac.aprobado_por || fac.creado_por || '—')}</span>
      <span><strong>Total:</strong> ${_usdPf(_parsearNumeroPf(fac.total_usd, 0))} · ${_bsPf(_parsearNumeroPf(fac.total_bs, 0), 2)}</span>
    </div>
  `;

  overlay.style.display = 'flex';
}

function cerrarModalDetalleFacturaPf() {
  const overlay = document.getElementById('pf-modal-factura-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function _leerTablaSeguraPf(tabla) {
  try {
    const clienteDb = _clienteDbPf();
    if (!clienteDb) return [];
    const { data, error } = await clienteDb.from(tabla).select('*');
    if (error) return [];
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return [];
  }
}

async function cargarPedidosFacturacion() {
  try {
    const esAdmin = _esAdministradorPf();
    if (!esAdmin && _pfSubpestanaActiva === 'facturacion') {
      _pfSubpestanaActiva = 'pedidos';
    }

    const host =
      document.getElementById('contenedor-pedidos') ||
      document.getElementById('contenedor-pedidos-facturacion');
    if (host && typeof obtenerPlantillaPedidosFacturacion === 'function') {
      host.innerHTML = obtenerPlantillaPedidosFacturacion();
    }

    const [clientes, productos, categorias, pedidos, facturas] = await Promise.all([
      _leerTablaSeguraPf('clientes'),
      _leerTablaSeguraPf('productos'),
      _leerTablaSeguraPf('categorias_producto'),
      _leerTablaSeguraPf('pedidos'),
      esAdmin ? _leerTablaSeguraPf('facturas') : Promise.resolve([])
    ]);

    _pfCatalogoClientes = clientes;
    _pfCatalogoProductos = productos;
    _pfMapaCategorias = {};
    for (const c of categorias) {
      if (c?.id != null) _pfMapaCategorias[String(c.id)] = c.nombre || c.categoria || '';
    }
    _pfMapaCasilleros = {};

    _pfPedidosCache = [...pedidos].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    _pfFacturasCache = esAdmin ? [...facturas].sort((a, b) => Number(b.id || 0) - Number(a.id || 0)) : [];

    const selCli = document.getElementById('pf-pos-cliente');
    if (selCli) {
      const prev = selCli.value;
      selCli.innerHTML = '<option value="">Selecciona un cliente...</option>' +
        _pfCatalogoClientes.map(c => `<option value="${_escaparPf(c.id)}">${_escaparPf(c.nombre || c.razon_social || `Cliente ${c.id}`)}</option>`).join('');
      if (prev) selCli.value = prev;
    }

    renderizarResumenClientePosPf();
    renderizarCatalogoProductosPosPf();
    renderizarCajaSeleccionadoPosPf();
    renderizarItemsPedidoPosPf();
    renderizarTablaPedidosPf();

    if (esAdmin) {
      renderizarColaFacturacionPf();
      renderizarTablaFacturasPf();
    }
  } catch (err) {
    console.error('Error en cargarPedidosFacturacion:', err);
  }
}

Object.assign(window, {
  obtenerPlantillaPedidosFacturacion,
  cambiarSubpestanaPedidosFacturacion,
  irACrearClienteDesdePedidoPf,
  seleccionarClientePosPf,
  renderizarResumenClientePosPf,
  limpiarBusquedaPosPf,
  renderizarCatalogoProductosPosPf,
  seleccionarProductoPosPf,
  cambiarModoVentaSeleccionadoPf,
  agregarProductoSeleccionadoAlPedidoPf,
  quitarItemPedidoPosPf,
  enviarPedidoPosAFacturacion,
  filtrarPedidosSoloHoyPf,
  limpiarFiltrosPedidosPf,
  eliminarPedidoPf,
  renderizarColaFacturacionPf,
  filtrarFacturasSoloHoyPf,
  limpiarFiltrosFacturasPf,
  renderizarTablaFacturasPf,
  abrirModalEvaluarPedidoPf,
  cerrarModalEvaluarPedidoPf,
  rechazarPedidoEvaluacionPf,
  aprobarYFacturarPedidoPf,
  verDetalleFacturaPf,
  cerrarModalDetalleFacturaPf,
  cargarPedidosFacturacion,
  cargarModuloPedidosFacturacion: cargarPedidosFacturacion
});
