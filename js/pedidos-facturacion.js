// js/pedidos-facturacion.js

let _pfSubpestanaActiva = 'pedidos';
let _pfCatalogoClientes = [];
let _pfCatalogoProductos = [];
let _pfCatalogoCasilleros = [];
let _pfMapaCategorias = {};
let _pfPedidosCache = [];
let _pfFacturasCache = [];

let _pfClienteActual = null;
let _pfProductoSeleccionado = null;
let _pfCategoriaFiltro = 'Todo';
let _pfItemsPedido = [];

let _pfPedidoEditandoFacturacion = null;
let _pfItemsEdicionFacturacion = [];

function _escaparPf(valor) {
  if (typeof _escapar === 'function') return _escapar(valor);
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _usdPf(num) {
  const v = Number(num || 0);
  if (typeof _formatoUSD === 'function') return _formatoUSD(v);
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _bsPf(num, decimales = 2) {
  const v = Number(num || 0);
  if (decimales === 4) {
    return 'Bs. ' + v.toLocaleString('es-VE', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  }
  if (typeof _formatoBs === 'function') return _formatoBs(v);
  return 'Bs. ' + v.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _usuarioActualPf() {
  const candidatos = [
    window.usuarioActual,
    window.sesionActual?.usuario,
    window.sesionActual,
    window.usuarioLogueado,
    window.currentUser
  ];

  for (const c of candidatos) {
    if (!c) continue;
    if (typeof c === 'string' && c.trim()) return c.trim();
    if (typeof c === 'object') {
      const n = c.nombre || c.usuario || c.username || c.email || c.correo;
      if (n && String(n).trim()) return String(n).trim();
    }
  }

  try {
    const raw =
      localStorage.getItem('usuario_activo') ||
      localStorage.getItem('sesion_usuario') ||
      sessionStorage.getItem('usuario_activo') ||
      sessionStorage.getItem('sesion_usuario');
    if (raw) {
      if (raw.trim().startsWith('{')) {
        const p = JSON.parse(raw);
        const n = p?.nombre || p?.usuario || p?.username || p?.email;
        if (n && String(n).trim()) return String(n).trim();
      } else if (raw.trim()) {
        return raw.trim();
      }
    }
  } catch (_) {}

  const el = document.getElementById('usuario-logueado-info');
  if (el && el.textContent && el.textContent.trim()) return el.textContent.trim();
  return 'Usuario del sistema';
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

function _obtenerTasaActivaPf() {
  if (typeof window.tasaActiva === 'number' && window.tasaActiva > 0) return window.tasaActiva;
  if (typeof window.tasaDia === 'number' && window.tasaDia > 0) return window.tasaDia;

  const txtHeader = document.getElementById('tasa-activa-header')?.textContent || '';
  const match = txtHeader.match(/([\d.,]+)\s*$/);
  if (match && match[1]) {
    const limpio = match[1].replace(/\./g, '').replace(',', '.');
    const val = parseFloat(limpio);
    if (!Number.isNaN(val) && val > 0) return val;
  }
  return 1;
}

function _etiquetaEscalaPf(tipo) {
  const t = String(tipo || 'normal').trim().toLowerCase();
  if (t === 'mayorista') return 'Mayorista';
  if (t === 'distribuidor') return 'Distribuidor';
  return 'Normal';
}

function _precioProductoPorEscalaPf(prod, tipoCliente) {
  const tipo = String(tipoCliente || 'normal').trim().toLowerCase();
  const base = Number(
    prod?.precio_usd ??
    prod?.precio_normal_usd ??
    prod?.precio_venta_usd ??
    prod?.precio ??
    0
  );

  if (tipo === 'distribuidor') {
    const pDist = Number(prod?.precio_distribuidor_usd ?? prod?.precio_dist_usd ?? 0);
    return pDist > 0 ? pDist : base;
  }
  if (tipo === 'mayorista') {
    const pMay = Number(prod?.precio_mayorista_usd ?? prod?.precio_may_usd ?? 0);
    return pMay > 0 ? pMay : base;
  }
  return base;
}

function _nombreProductoPf(prod) {
  return String(prod?.nombre || prod?.descripcion || prod?.titulo || prod?.sku || 'Producto').trim();
}

function _skuProductoPf(prod) {
  return String(prod?.sku || prod?.codigo_sku || prod?.codigo || prod?.id || '').trim();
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
    'existencias'
  ];
  for (const c of campos) {
    if (prod[c] !== undefined && prod[c] !== null && prod[c] !== '' && !Number.isNaN(Number(prod[c]))) {
      return c;
    }
  }
  return 'stock';
}

function _stockProductoPf(prod) {
  const campo = _campoStockProductoPf(prod);
  return Number(prod?.[campo] ?? 0);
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

function _casillerosPorUnidadDeObjetoPf(obj) {
  if (!obj || typeof obj !== 'object') return 0;

  const camposFactor = [
    'casilleros_por_unidad',
    'casillero_por_unidad',
    'envases_por_unidad',
    'vacios_por_unidad',
    'factor_casillero',
    'casilleros',
    'envases',
    'vacios'
  ];

  for (const campo of camposFactor) {
    const raw = obj[campo];
    if (raw !== undefined && raw !== null && raw !== '' && !Number.isNaN(Number(raw))) {
      const num = Number(raw);
      if (num > 0) return num;
    }
  }

  if (_esFlagVerdaderoPf(obj.envase_retornable) || Boolean(String(obj.tipo_envase_retornable || '').trim())) {
    const undCaja = Number(obj.unidades_por_caja || 1);
    const esCaja = obj.es_caja === true || String(obj.tipo_empaque || '').toLowerCase() === 'caja';
    return esCaja ? 1 : (undCaja > 1 ? (1 / undCaja) : 1);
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

function _calcularCasillerosItemPf(it) {
  const cant = Math.max(0, Number(it?.cantidad || 0));
  if (cant <= 0) return 0;

  const prod = (_pfCatalogoProductos || []).find(p => String(p.id) === String(it?.producto_id));

  if (it?.casilleros_total !== undefined && it?.casilleros_total !== null && it?.casilleros_total !== '' && !Number.isNaN(Number(it.casilleros_total))) {
    const guardado = Number(it.casilleros_total);
    if (guardado > 0) return Math.ceil(guardado);
  }

  const factorItem = _casillerosPorUnidadDeObjetoPf(it);
  if (factorItem > 0) {
    return Math.ceil(cant * factorItem);
  }

  const factorProd = _casillerosPorUnidadDeObjetoPf(prod);
  if (factorProd > 0) {
    return Math.ceil(cant * factorProd);
  }

  return 0;
}

function _obtenerCasillerosPendientesClientePf(ped) {
  if (ped && ped.casilleros_pendientes_previos !== undefined && ped.casilleros_pendientes_previos !== null && ped.casilleros_pendientes_previos !== '') {
    return Math.max(0, parseInt(ped.casilleros_pendientes_previos, 10) || 0);
  }
  const cli =
    (_pfCatalogoClientes || []).find(c => String(c.id) === String(ped?.cliente_id)) ||
    (_pfClienteActual && String(_pfClienteActual.id) === String(ped?.cliente_id) ? _pfClienteActual : null);

  const camposCliente = [
    'envases_en_calle',
    'casilleros_pendientes',
    'casilleros_en_calle',
    'vacios_pendientes',
    'vacios_en_calle',
    'vacios',
    'casilleros',
    'envases',
    'saldo_casilleros',
    'saldo_vacios'
  ];

  for (const campo of camposCliente) {
    const val = cli?.[campo];
    if (val !== undefined && val !== null && val !== '' && !Number.isNaN(Number(val))) {
      return Math.max(0, parseInt(val, 10) || 0);
    }
  }

  return 0;
}

