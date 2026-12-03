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
let _pfCategoriaFiltro = 'Todo';
let _pfItemsPedido = [];

let _pfPedidoEditandoFacturacion = null;
let _pfItemsEdicionFacturacion = [];

window.PF_EMAIL_ENDPOINT = window.PF_EMAIL_ENDPOINT || '';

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
        const n = p?.nombre || p?.usuario || p?.username || p?.email || p?.correo;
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
    prod?.precio_venta_normal ??
    prod?.precio_usd ??
    prod?.precio_normal_usd ??
    prod?.precio_venta_usd ??
    prod?.precio ??
    0
  );

  if (tipo === 'distribuidor') {
    const pDist = Number(prod?.precio_venta_distribuidora ?? prod?.precio_distribuidor_usd ?? prod?.precio_dist_usd ?? 0);
    return pDist > 0 ? pDist : base;
  }
  if (tipo === 'mayorista') {
    const pMay = Number(prod?.precio_venta_mayorista ?? prod?.precio_mayorista_usd ?? prod?.precio_may_usd ?? 0);
    return pMay > 0 ? pMay : base;
  }
  return base;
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

function _correoClientePf(cli) {
  return cli?.correo || cli?.email || cli?.correo_electronico || '';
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
    if (raw !== undefined && raw !== null && raw !== '' && !Number.isNaN(Number(raw))) {
      const num = Number(raw);
      if (num > 0) return num;
    }
  }

  const casId = _casilleroIdDeObjetoPf(obj);
  if (casId !== null) {
    const infoCas = _pfMapaCasilleros[String(casId)];
    const factorTabla = Number(infoCas?.casilleros_por_unidad ?? infoCas?.factor ?? 1);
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

function _calcularCasillerosItemPf(it) {
  const cant = Math.max(0, Number(it?.cantidad || 0));
  if (cant <= 0) return 0;

  const prod = (_pfCatalogoProductos || []).find(p => String(p.id) === String(it?.producto_id));

  if (
    it?.casilleros_total !== undefined &&
    it?.casilleros_total !== null &&
    it?.casilleros_total !== '' &&
    !Number.isNaN(Number(it.casilleros_total))
  ) {
    return Math.max(0, Math.round(Number(it.casilleros_total)));
  }

  const factorItem = _casillerosPorUnidadDeObjetoPf(it);
  if (factorItem > 0) {
    return Math.max(0, Math.round(cant * factorItem));
  }

  const factorProd = _casillerosPorUnidadDeObjetoPf(prod);
  if (factorProd > 0) {
    return Math.max(0, Math.round(cant * factorProd));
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
    if (val !== undefined && val !== null && val !== '' && !Number.isNaN(Number(val))) {
      return Math.max(0, parseInt(val, 10) || 0);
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
  return `
    <style>
      .pf-shell { border:1px solid #e5e7eb; box-shadow:none; padding:16px 18px; margin-bottom:0; background:#ffffff; border-radius:10px; }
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
      .pf-kpi { background:#f8fafc; border:1px solid #e2e8f0; border-radius:9px; padding:10px 12px; }
      .pf-kpi-lbl { font-size:11px; color:#64748b; display:block; }
      .pf-kpi-val { font-size:16px; font-weight:800; color:#0f172a; margin-top:2px; display:block; }
      .pf-filtros { display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:12px; }
      .pf-filtros label { font-size:11px; margin-bottom:2px; color:#475569; }
      .pf-filtros input, .pf-filtros select { padding:5px 8px; font-size:12px; height:31px; }
      .pf-table { font-size:12px; }
      .pf-table th { font-size:11.5px; padding:7px 8px; white-space:nowrap; }
      .pf-table td { padding:6px 8px; line-height:1.28; vertical-align:middle; }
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
    </style>

    <div class="card pf-shell">
      <div class="pf-subbar-card">
        <div class="pf-subnav" role="tablist" aria-label="Submódulos de Pedidos y Facturación">
          <button type="button" id="pf-tab-pedidos" class="pf-subbtn ${_pfSubpestanaActiva === 'pedidos' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('pedidos')">
            Pedidos
          </button>
          <button type="button" id="pf-tab-facturacion" class="pf-subbtn ${_pfSubpestanaActiva === 'facturacion' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('facturacion')">
            Facturación
          </button>
        </div>

        <div style="font-size:12px; color:#475569;">
          <strong>Vendedor / Usuario:</strong> ${_escaparPf(_usuarioActualPf())} ·
          <strong>Tasa:</strong> ${_bsPf(_obtenerTasaActivaPf(), 4)}
        </div>
      </div>

      <div id="pf-msg" class="ok-msg"></div>

      <!-- SUBMENÚ 1: PEDIDOS -->
      <div id="pf-vista-pedidos" style="display:${_pfSubpestanaActiva === 'pedidos' ? 'block' : 'none'};">
        <div class="pf-pos-header">
          <div>
            <h4 style="margin:0; font-size:17px; color:#0f172a;">Carga Interactiva de Pedido · Vendedor a Facturación</h4>
            <small style="color:#64748b; font-size:12px;">
              Usuario tomando pedido: <strong>${_escaparPf(_usuarioActualPf())}</strong> · Toca un producto para seleccionarlo y sumarlo rápido al pedido.
            </small>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-primary-admin" style="padding:7px 12px;" onclick="irACrearClienteDesdePedidoPf()">
              + Agregar Nuevo Cliente
            </button>
            <button type="button" class="btn-accion-admin" style="background:#c2410c; color:#ffffff; padding:7px 12px;" onclick="cambiarSubpestanaPedidosFacturacion('facturacion')">
              Ir a Facturación
            </button>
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

            <div style="overflow-x:auto;">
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
              <span class="pf-kpi-lbl">Pedidos Registrados</span>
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

          <div class="pf-filtros">
            <div style="flex:1 1 180px; min-width:140px;">
              <label for="pf-filtro-ped-texto">Buscar N° Pedido / Cliente / Vendedor</label>
              <input id="pf-filtro-ped-texto" type="text" placeholder="Ej: PED-0001, Bodegón, vendedor..." oninput="renderizarTablaPedidosPf()" />
            </div>
            <div style="flex:0 0 175px; min-width:140px;">
              <label for="pf-filtro-ped-estado">Estado del Pedido</label>
              <select id="pf-filtro-ped-estado" onchange="renderizarTablaPedidosPf()">
                <option value="">Todos</option>
                <option value="pendiente_facturacion">Pendiente Facturación</option>
                <option value="aprobado_facturado">Aprobado / Facturado</option>
                <option value="rechazado">Rechazado</option>
              </select>
            </div>
            <div>
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:31px;" onclick="limpiarFiltrosPedidosPf()">
                Limpiar
              </button>
            </div>
          </div>

          <div style="overflow-x:auto;">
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
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody id="pf-tabla-pedidos">
                <tr><td colspan="8">Cargando pedidos desde SQL...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- SUBMENÚ 2: FACTURACIÓN -->
      <div id="pf-vista-facturacion" style="display:${_pfSubpestanaActiva === 'facturacion' ? 'block' : 'none'};">
        <div class="pf-kpis">
          <div class="pf-kpi">
            <span class="pf-kpi-lbl">Por Evaluar / Aprobar</span>
            <span id="pf-kpi-fac-cola" class="pf-kpi-val" style="color:#b45309;">0</span>
          </div>
          <div class="pf-kpi">
            <span class="pf-kpi-lbl">Facturas Emitidas</span>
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
        <div style="overflow-x:auto; margin-bottom:16px;">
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

        <div style="font-weight:700; margin-bottom:6px; color:#0f172a; font-size:13px;">
          Facturas Generadas en SQL
        </div>
        <div style="overflow-x:auto;">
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
      </div>
    </div>

    <!-- MODAL EVALUACIÓN / MODIFICACIÓN / APROBACIÓN EN FACTURACIÓN -->
    <div id="pf-modal-evaluar-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:860px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 id="pf-titulo-evaluar" style="margin:0; font-size:17px;">Evaluar Pedido en Facturación</h4>
            <p id="pf-subtitulo-evaluar" style="margin:3px 0 0; font-size:12px; color:#64748b;"></p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalEv
