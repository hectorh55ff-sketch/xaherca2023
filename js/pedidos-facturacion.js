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
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalEvaluarPedidoPf()">Cerrar</button>
        </div>

        <div id="pf-cuerpo-evaluar" style="margin-top:12px;"></div>
      </div>
    </div>
  `;
}

function _asegurarMontajePedidosFacturacion() {
  const host = document.getElementById('contenedor-pedidos');
  if (!host) return false;
  if (!document.getElementById('pf-pos-cliente') || !host.contains(document.getElementById('pf-pos-cliente'))) {
    host.innerHTML = obtenerPlantillaPedidosFacturacion();
  }
  return true;
}

function cambiarSubpestanaPedidosFacturacion(sub) {
  _pfSubpestanaActiva = sub === 'facturacion' ? 'facturacion' : 'pedidos';
  _asegurarMontajePedidosFacturacion();

  const btnPed = document.getElementById('pf-tab-pedidos');
  const btnFac = document.getElementById('pf-tab-facturacion');
  const visPed = document.getElementById('pf-vista-pedidos');
  const visFac = document.getElementById('pf-vista-facturacion');

  if (btnPed) btnPed.classList.toggle('activo', _pfSubpestanaActiva === 'pedidos');
  if (btnFac) btnFac.classList.toggle('activo', _pfSubpestanaActiva === 'facturacion');
  if (visPed) visPed.style.display = _pfSubpestanaActiva === 'pedidos' ? 'block' : 'none';
  if (visFac) visFac.style.display = _pfSubpestanaActiva === 'facturacion' ? 'block' : 'none';

  if (_pfSubpestanaActiva === 'facturacion') {
    renderizarColaFacturacionPf();
    renderizarFacturasEmitidasPf();
  } else {
    renderizarTablaPedidosPf();
  }
}

async function irACrearClienteDesdePedidoPf() {
  if (typeof mostrarSeccion === 'function') {
    mostrarSeccion('sec-clientes');
    setTimeout(() => {
      if (typeof abrirModalCliente === 'function') abrirModalCliente();
    }, 120);
  }
}

async function _cargarCatalogosYRegistrosPf() {
  _pfMapaCategorias = {};
  _pfMapaCasilleros = {};

  try {
    const { data: catData, error: catErr } = await db
      .from('categorias')
      .select('*')
      .order('id', { ascending: true });

    if (!catErr && Array.isArray(catData)) {
      for (const cat of catData) {
        if (cat.activo === false) continue;
        const nombreCat = _normalizarTextoCatPf(
          cat.nombre || cat.titulo || cat.descripcion || cat.categoria || ''
        );
        if (cat.id !== undefined && cat.id !== null && nombreCat) {
          _pfMapaCategorias[String(cat.id)] = nombreCat;
        }
      }
    }
  } catch (_) {}

  for (const tablaCas of ['casilleros_catalogo', 'casilleros']) {
    try {
      const { data: casData, error: casErr } = await db
        .from(tablaCas)
        .select('*')
        .order('id', { ascending: true });

      if (!casErr && Array.isArray(casData)) {
        for (const cas of casData) {
          if (cas.id !== undefined && cas.id !== null) {
            _pfMapaCasilleros[String(cas.id)] = cas;
          }
        }
        break;
      }
    } catch (_) {}
  }

  try {
    const { data: cliData } = await db.from('clientes').select('*').order('id', { ascending: true });
    _pfCatalogoClientes = (cliData || []).filter(c => c.activo !== false);
  } catch (_) {
    _pfCatalogoClientes = [];
  }

  try {
    const { data: prodData } = await db.from('productos').select('*').order('id', { ascending: true });
    _pfCatalogoProductos = (prodData || []).filter(p => p.activo !== false);
  } catch (_) {
    _pfCatalogoProductos = [];
  }

  try {
    const { data: pedData, error: pedErr } = await db
      .from('pedidos')
      .select('*')
      .order('id', { ascending: false });
    _pfPedidosCache = pedErr ? [] : (pedData || []);
  } catch (_) {
    _pfPedidosCache = [];
  }

  try {
    const { data: facData, error: facErr } = await db
      .from('facturas')
      .select('*')
      .order('id', { ascending: false });
    _pfFacturasCache = facErr ? [] : (facData || []);
  } catch (_) {
    _pfFacturasCache = [];
  }
}

async function _ajustarStockProductoEnSqlPf(productoId, deltaUnidades) {
  const delta = Number(deltaUnidades || 0);
  if (!productoId || delta === 0) return { ok: true };

  let prod = _pfCatalogoProductos.find(p => String(p.id) === String(productoId));

  try {
    const { data: fresco } = await db
      .from('productos')
      .select('*')
      .eq('id', productoId)
      .maybeSingle();
    if (fresco) prod = fresco;
  } catch (_) {}

  if (!prod) return { ok: false, error: 'Producto no encontrado' };

  const campo = _campoStockProductoPf(prod);
  const actual = Number(prod[campo] ?? 0);
  const nuevoStock = Math.max(0, Number((actual + delta).toFixed(4)));

  const { error } = await db
    .from('productos')
    .update({ [campo]: nuevoStock })
    .eq('id', prod.id);

  if (error) {
    console.error('Error actualizando stock del SKU en productos:', error);
  }

  for (const tablaAlm of ['almacen', 'inventario']) {
    try {
      const skuVal = _skuProductoPf(prod);
      const { data: filasAlm } = await db
        .from(tablaAlm)
        .select('*')
        .or(`producto_id.eq.${prod.id},codigo_sku.eq.${skuVal},sku.eq.${skuVal}`);
      if (Array.isArray(filasAlm) && filasAlm.length > 0) {
        const fila = filasAlm[0];
        const campoAlm = ['stock', 'existencia', 'cantidad', 'stock_actual', 'disponible'].find(
          k => fila[k] !== undefined && fila[k] !== null && !Number.isNaN(Number(fila[k]))
        );
        if (campoAlm) {
          const nuevoAlm = Math.max(0, Number((Number(fila[campoAlm] || 0) + delta).toFixed(4)));
          await db.from(tablaAlm).update({ [campoAlm]: nuevoAlm }).eq('id', fila.id);
        }
      }
    } catch (_) {}
  }

  const idxCache = _pfCatalogoProductos.findIndex(p => String(p.id) === String(prod.id));
  if (idxCache >= 0) {
    _pfCatalogoProductos[idxCache] = { ..._pfCatalogoProductos[idxCache], [campo]: nuevoStock };
  }
  if (_pfProductoSeleccionado && String(_pfProductoSeleccionado.id) === String(prod.id)) {
    _pfProductoSeleccionado = { ..._pfProductoSeleccionado, [campo]: nuevoStock };
  }

  return { ok: true, nuevoStock };
}

async function _aplicarMovimientoStockItemsPf(items, signo = -1) {
  const lista = Array.isArray(items) ? items : [];
  for (const it of lista) {
    if (!it?.producto_id) continue;
    const cant = Number(it.cantidad || 0);
    if (cant > 0) {
      await _ajustarStockProductoEnSqlPf(it.producto_id, signo * cant);
    }
  }
}

async function _conciliarStockModificacionPedidoPf(itemsAnteriores, itemsNuevos) {
  const mapaAnt = new Map();
  for (const it of (itemsAnteriores || [])) {
    if (!it?.producto_id) continue;
    const k = String(it.producto_id);
    mapaAnt.set(k, (mapaAnt.get(k) || 0) + Number(it.cantidad || 0));
  }

  const mapaNue = new Map();
  for (const it of (itemsNuevos || [])) {
    if (!it?.producto_id) continue;
    const k = String(it.producto_id);
    mapaNue.set(k, (mapaNue.get(k) || 0) + Number(it.cantidad || 0));
  }

  const todosIds = new Set([...mapaAnt.keys(), ...mapaNue.keys()]);
  for (const prodId of todosIds) {
    const cantAnt = mapaAnt.get(prodId) || 0;
    const cantNue = mapaNue.get(prodId) || 0;
    const diff = cantNue - cantAnt;
    if (diff !== 0) {
      await _ajustarStockProductoEnSqlPf(prodId, -diff);
    }
  }
}

function _poblarSelectClientesPosPf() {
  const sel = document.getElementById('pf-pos-cliente');
  if (!sel) return;

  const prevId = _pfClienteActual?.id ?? sel.value;

  sel.innerHTML = '<option value="">Selecciona un cliente...</option>' +
    _pfCatalogoClientes.map(c => {
      const nom = c.nombre || c.razon_social || `Cliente ${c.id}`;
      const rif = _rifClientePf(c) || '';
      const escala = _etiquetaEscalaPf(c.tipo_cliente);
      return `<option value="${_escaparPf(c.id)}">${_escaparPf(nom)}${rif ? ` (${_escaparPf(rif)}` : ''}${escala ? ` · ${_escaparPf(escala)}` : ''}${rif ? ')' : ''}</option>`;
    }).join('');

  if (prevId && _pfCatalogoClientes.some(c => String(c.id) === String(prevId))) {
    sel.value = String(prevId);
    _pfClienteActual = _pfCatalogoClientes.find(c => String(c.id) === String(prevId)) || null;
  } else if (_pfCatalogoClientes.length > 0 && !_pfClienteActual) {
    sel.value = String(_pfCatalogoClientes[0].id);
    _pfClienteActual = _pfCatalogoClientes[0];
  }

  renderizarResumenClientePosPf();
}

function seleccionarClientePosPf() {
  const sel = document.getElementById('pf-pos-cliente');
  const idVal = sel?.value || '';
  _pfClienteActual = _pfCatalogoClientes.find(c => String(c.id) === String(idVal)) || null;

  const escala = _pfClienteActual?.tipo_cliente || 'normal';
  _pfItemsPedido = _pfItemsPedido.map(it => {
    const prod = _pfCatalogoProductos.find(p => String(p.id) === String(it.producto_id));
    const precio = prod ? _precioProductoPorEscalaPf(prod, escala) : it.precio_unitario_usd;
    const casId = _casilleroIdDeObjetoPf(prod) ?? _casilleroIdDeObjetoPf(it);
    const factorCas = _casillerosPorUnidadDeObjetoPf(prod) || _casillerosPorUnidadDeObjetoPf(it);
    const cant = Number(it.cantidad || 1);
    return {
      ...it,
      casillero_id: casId,
      casilleros_por_unidad: factorCas,
      casilleros_total: Math.round(cant * factorCas),
      precio_unitario_usd: Number(precio.toFixed(2)),
      subtotal_usd: Number((cant * precio).toFixed(2))
    };
  });

  if (_pfProductoSeleccionado) {
    seleccionarProductoPosPf(_pfProductoSeleccionado.id);
  }

  renderizarResumenClientePosPf();
  renderizarCatalogoProductosPosPf();
  renderizarItemsPedidoPosPf();
}

function renderizarResumenClientePosPf() {
  const box = document.getElementById('pf-pos-tarjeta-cliente');
  if (!box) return;

  if (!_pfClienteActual) {
    box.innerHTML = 'Selecciona un cliente para consultar su deuda pendiente, crédito y envases en calle.';
    return;
  }

  const c = _pfClienteActual;
  const tasa = _obtenerTasaActivaPf();
  const deudaUsd = Number(c.saldo_pendiente_usd ?? c.saldo_usd ?? 0);
  const deudaBs = deudaUsd * tasa;
  const diasCred = Number(c.dias_credito ?? 0);
  const escalaTxt = _etiquetaEscalaPf(c.tipo_cliente);
  const rutaTxt = c.zona || c.ruta || 'Sin ruta';
  const vacios = _obtenerCasillerosPendientesClientePf({ cliente_id: c.id });
  const idEsc = String(c.id).replace(/'/g, "\\'");

  box.innerHTML = `
    <div class="pf-deuda-top">
      <div>
        <strong style="color:#881337; font-size:13px;">
          Tiene deuda pendiente: ${_usdPf(deudaUsd)}
        </strong>
        <span style="font-size:11.5px; color:#9f1239;">(${_bsPf(deudaBs, 4)})</span>
      </div>
      <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="background:#ffffff; border-color:#cbd5e1;" onclick="abrirHistorialClientePosPf('${idEsc}')">
        Historial de Facturas y Pagos
      </button>
    </div>

    <div class="pf-vigente-pill">
      ${diasCred > 0 ? `Vigente · Plazo crédito: ${diasCred} día(s)` : 'Contado / Sin plazo de crédito'}
    </div>

    <div style="font-size:11.5px; color:#334155; margin-top:8px; line-height:1.4;">
      <strong>Escala:</strong> ${_escaparPf(escalaTxt)} ·
      <strong>Ruta:</strong> ${_escaparPf(rutaTxt)} ·
      <strong>Vacíos en calle:</strong> <strong>${vacios}</strong>
    </div>
  `;
}

async function abrirHistorialClientePosPf(clienteId) {
  if (typeof verDetalleCliente === 'function') {
    await verDetalleCliente(clienteId);
  }
}

function renderizarCategoriasPosPf() {
  const cont = document.getElementById('pf-pos-categorias');
  if (!cont) return;

  const mapaUnico = new Map();
  mapaUnico.set('todo', 'Todo');

  let tieneSinCategoria = false;

  for (const p of _pfCatalogoProductos) {
    const cat = _categoriaProductoPf(p);
    if (cat === 'Sin Categoría') {
      tieneSinCategoria = true;
    } else {
      const clave = cat.toLowerCase();
      if (!mapaUnico.has(clave)) {
        mapaUnico.set(clave, cat);
      }
    }
  }

  if (tieneSinCategoria || mapaUnico.size === 1) {
    mapaUnico.set('sin categoría', 'Sin Categoría');
  }

  const categorias = Array.from(mapaUnico.values());
  if (!_pfCategoriaFiltro || !categorias.some(c => c.toLowerCase() === _pfCategoriaFiltro.toLowerCase())) {
    _pfCategoriaFiltro = 'Todo';
  }

  cont.innerHTML = categorias.map(cat => {
    const activo = cat.toLowerCase() === _pfCategoriaFiltro.toLowerCase();
    const catEsc = String(cat).replace(/'/g, "\\'");
    return `
      <button type="button" class="pf-cat-btn ${activo ? 'activo' : ''}" onclick="filtrarCategoriaPosPf('${catEsc}')">
        ${_escaparPf(cat)}
      </button>
    `;
  }).join('');
}

function filtrarCategoriaPosPf(cat) {
  _pfCategoriaFiltro = cat || 'Todo';
  renderizarCategoriasPosPf();
  renderizarCatalogoProductosPosPf();
}

function limpiarBusquedaPosPf() {
  const inp = document.getElementById('pf-pos-buscar');
  if (inp) inp.value = '';
  _pfCategoriaFiltro = 'Todo';
  renderizarCategoriasPosPf();
  renderizarCatalogoProductosPosPf();
}

function _tarjetaProductoPosHtml(prod) {
  const idEsc = String(prod.id).replace(/'/g, "\\'");
  const stock = _stockProductoPf(prod);
  const sku = _skuProductoPf(prod);
  const sigla = _siglaProductoPf(prod);
  const nombre = _nombreProductoPf(prod);
  const precio = _precioProductoPorEscalaPf(prod, _pfClienteActual?.tipo_cliente || 'normal');
  const factorCas = _casillerosPorUnidadDeObjetoPf(prod);
  const sel = _pfProductoSeleccionado && String(_pfProductoSeleccionado.id) === String(prod.id);

  return `
    <div class="pf-prod-card ${sel ? 'seleccionado' : ''}" onclick="seleccionarProductoPosPf('${idEsc}')">
      <div class="pf-prod-meta">
        <span>${stock} Und.</span>
        <span>${_escaparPf(sku)}</span>
      </div>
      <div class="pf-prod-banner">${_escaparPf(sigla)}</div>
      <div class="pf-prod-nombre">${_escaparPf(nombre)}${factorCas > 0 ? ` <span style="color:#0369a1; font-size:10.5px;">(+${factorCas} cas.)</span>` : ''}</div>
      <div class="pf-prod-precio">${_usdPf(precio)}</div>
    </div>
  `;
}

function renderizarCatalogoProductosPosPf() {
  const contRec = document.getElementById('pf-pos-recientes');
  const contTod = document.getElementById('pf-pos-todos');
  const lblTod = document.getElementById('pf-pos-titulo-todos');
  if (!contRec || !contTod) return;

  const q = (document.getElementById('pf-pos-buscar')?.value || '').trim().toLowerCase();

  const filtrados = _pfCatalogoProductos.filter(p => {
    const cat = _categoriaProductoPf(p);
    if (_pfCategoriaFiltro.toLowerCase() !== 'todo' && cat.toLowerCase() !== _pfCategoriaFiltro.toLowerCase()) {
      return false;
    }
    if (q) {
      const nom = _nombreProductoPf(p).toLowerCase();
      const sku = _skuProductoPf(p).toLowerCase();
      if (!nom.includes(q) && !sku.includes(q)) return false;
    }
    return true;
  });

  const recientes = filtrados.slice(0, 6);
  contRec.innerHTML = recientes.length > 0
    ? recientes.map(_tarjetaProductoPosHtml).join('')
    : '<div style="font-size:12px; color:#64748b;">Sin productos recientes.</div>';

  if (lblTod) lblTod.textContent = `PRODUCTOS (${filtrados.length})`;
  contTod.innerHTML = filtrados.length > 0
    ? filtrados.map(_tarjetaProductoPosHtml).join('')
    : '<div style="font-size:12px; color:#64748b;">No hay productos que coincidan con el filtro.</div>';
}

function seleccionarProductoPosPf(prodId) {
  const prod = _pfCatalogoProductos.find(p => String(p.id) === String(prodId));
  if (!prod) return;

  _pfProductoSeleccionado = prod;
  renderizarCatalogoProductosPosPf();

  const box = document.getElementById('pf-pos-sel-box');
  const hint = document.getElementById('pf-pos-envase-hint');
  if (!box) return;

  const escalaTxt = _etiquetaEscalaPf(_pfClienteActual?.tipo_cliente || 'normal');
  const precio = _precioProductoPorEscalaPf(prod, _pfClienteActual?.tipo_cliente || 'normal');
  const stock = _stockProductoPf(prod);
  const sku = _skuProductoPf(prod);
  const nombre = _nombreProductoPf(prod);
  const factorCas = _casillerosPorUnidadDeObjetoPf(prod);
  const vaciosCli = _obtenerCasillerosPendientesClientePf({ cliente_id: _pfClienteActual?.id });

  box.innerHTML = `
    <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
    <div style="font-size:14px; font-weight:800; color:#0f172a; margin-top:4px;">
      ${_escaparPf(sku)} — ${_escaparPf(nombre)}
    </div>
    <div style="font-size:12px; color:#475569; margin-top:2px;">
      Precio (${_escaparPf(escalaTxt)}): <strong>${_usdPf(precio)}</strong> · Stock: <strong>${stock} und.</strong>${factorCas > 0 ? ` · Casilleros/und: <strong>${factorCas}</strong>` : ''}
    </div>

    <label for="pf-pos-cant-agregar" style="margin-top:10px;">Cantidad a Agregar</label>
    <input id="pf-pos-cant-agregar" type="number" step="1" min="1" value="1" />

    <button type="button" class="btn-accion-admin btn-primary-admin" style="width:100%; margin-top:10px; padding:9px 14px; font-size:13px;" onclick="anadirProductoSeleccionadoPosPf()">
      + Añadir al Pedido
    </button>
  `;

  if (hint) {
    hint.innerHTML = `Producto seleccionado: <strong>${_escaparPf(sku)}</strong> · Vacíos en calle del cliente: <strong>${vaciosCli}</strong>`;
  }
}

function anadirProductoSeleccionadoPosPf() {
  if (!_pfProductoSeleccionado) {
    alert('Primero selecciona un producto.');
    return;
  }

  const cant = Math.max(1, parseInt(document.getElementById('pf-pos-cant-agregar')?.value, 10) || 1);
  const prod = _pfProductoSeleccionado;
  const precio = _precioProductoPorEscalaPf(prod, _pfClienteActual?.tipo_cliente || 'normal');
  const sku = _skuProductoPf(prod);
  const nombre = _nombreProductoPf(prod);
  const fefo = _loteFefoProductoPf(prod);
  const casId = _casilleroIdDeObjetoPf(prod);
  const factorCas = _casillerosPorUnidadDeObjetoPf(prod);

  const idx = _pfItemsPedido.findIndex(x => String(x.producto_id) === String(prod.id));
  if (idx >= 0) {
    const nuevaCant = Number(_pfItemsPedido[idx].cantidad || 0) + cant;
    _pfItemsPedido[idx].cantidad = nuevaCant;
    _pfItemsPedido[idx].casillero_id = casId;
    _pfItemsPedido[idx].casilleros_por_unidad = factorCas;
    _pfItemsPedido[idx].casilleros_total = Math.round(nuevaCant * factorCas);
    _pfItemsPedido[idx].precio_unitario_usd = Number(precio.toFixed(2));
    _pfItemsPedido[idx].subtotal_usd = Number((nuevaCant * precio).toFixed(2));
  } else {
    _pfItemsPedido.push({
      producto_id: prod.id,
      sku,
      fefo,
      nombre,
      cantidad: cant,
      casillero_id: casId,
      casilleros_por_unidad: factorCas,
      casilleros_total: Math.round(cant * factorCas),
      precio_unitario_usd: Number(precio.toFixed(2)),
      subtotal_usd: Number((cant * precio).toFixed(2))
    });
  }

  renderizarItemsPedidoPosPf();
}

function actualizarCantidadItemPosPf(idx, nuevaCantRaw) {
  const it = _pfItemsPedido[idx];
  if (!it) return;
  const cant = Math.max(1, parseInt(nuevaCantRaw, 10) || 1);
  const prod = _pfCatalogoProductos.find(p => String(p.id) === String(it.producto_id));
  const casId = _casilleroIdDeObjetoPf(prod) ?? _casilleroIdDeObjetoPf(it);
  const factorCas = _casillerosPorUnidadDeObjetoPf(prod) || _casillerosPorUnidadDeObjetoPf(it);
  it.cantidad = cant;
  it.casillero_id = casId;
  it.casilleros_por_unidad = factorCas;
  it.casilleros_total = Math.round(cant * factorCas);
  it.subtotal_usd = Number((cant * Number(it.precio_unitario_usd || 0)).toFixed(2));
  renderizarItemsPedidoPosPf();
}

function quitarItemPedidoPosPf(idx) {
  _pfItemsPedido.splice(idx, 1);
  renderizarItemsPedidoPosPf();
}

function renderizarItemsPedidoPosPf() {
  const tbody = document.getElementById('pf-pos-items-tbody');
  const totEl = document.getElementById('pf-pos-total-display');
  const casEl = document.getElementById('pf-pos-resumen-casilleros');
  const tasa = _obtenerTasaActivaPf();

  const pendPrev = _obtenerCasillerosPendientesClientePf({ cliente_id: _pfClienteActual?.id });
  const enDesp = _calcularCasillerosEnDespachoPf(_pfItemsPedido);
  if (casEl) {
    casEl.textContent = _formatearNotaCasillerosPf(pendPrev, enDesp);
  }

  if (!tbody) return;

  if (_pfItemsPedido.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6">Aún no hay productos añadidos al pedido.</td></tr>';
    if (totEl) totEl.textContent = `${_usdPf(0)} · ${_bsPf(0, 4)}`;
    return;
  }

  let totalUsd = 0;

  tbody.innerHTML = _pfItemsPedido.map((it, i) => {
    const subUsd = Number(it.subtotal_usd || 0);
    const subBs = subUsd * tasa;
    const casIt = _calcularCasillerosItemPf(it);
    totalUsd += subUsd;

    return `
      <tr>
        <td>
          <strong>${_escaparPf(it.sku)}</strong>
          ${casIt > 0 ? `<span class="pf-mini" style="color:#0369a1; font-weight:700;">+${casIt} casillero(s)</span>` : ''}
        </td>
        <td>${_escaparPf(it.fefo || '—')}</td>
        <td>
          <input type="number" min="1" step="1" value="${Number(it.cantidad || 1)}" style="width:62px; padding:4px 6px; font-size:12px;" onchange="actualizarCantidadItemPosPf(${i}, this.value)" />
        </td>
        <td>${_usdPf(it.precio_unitario_usd)}</td>
        <td>
          <strong>${_usdPf(subUsd)}</strong>
          <span class="pf-mini">(${_bsPf(subBs, 4)})</span>
        </td>
        <td>
          <button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="quitarItemPedidoPosPf(${i})">Quitar</button>
        </td>
      </tr>
    `;
  }).join('');

  const totalBs = totalUsd * tasa;
  if (totEl) {
    totEl.textContent = `${_usdPf(totalUsd)} · ${_bsPf(totalBs, 4)}`;
  }
}

function _construirTextoCorreoPf({ tipo, numero, clienteNombre, vendedor, aprobadoPor, items, totalUsd, totalBs, notaCasilleros, observaciones }) {
  const lineasItems = (Array.isArray(items) ? items : [])
    .map(it => `- ${it.sku ? `[${it.sku}] ` : ''}${it.nombre || 'Producto'} | Cant: ${Number(it.cantidad || 0)} | P.Unit: ${_usdPf(it.precio_unitario_usd)} | Subt: ${_usdPf(it.subtotal_usd)}`)
    .join('\n');

  return [
    tipo === 'factura' ? `FACTURA EMITIDA: ${numero}` : `NUEVO PEDIDO REGISTRADO: ${numero}`,
    `Cliente: ${clienteNombre || 'Cliente'}`,
    vendedor ? `Vendedor: ${vendedor}` : '',
    aprobadoPor ? `Aprobado por: ${aprobadoPor}` : '',
    '',
    'Detalle de ítems:',
    lineasItems || '- Sin ítems',
    '',
    `Total: ${_usdPf(totalUsd)} · ${_bsPf(totalBs, 4)}`,
    notaCasilleros ? `${notaCasilleros}` : '',
    observaciones ? `Observaciones: ${observaciones}` : ''
  ].filter(Boolean).join('\n');
}

async function _enviarCorreoDocumentoPf(payloadCorreo) {
  const destino = String(payloadCorreo?.para || '').trim();
  if (!destino || !destino.includes('@')) {
    return { enviado: false, motivo: 'El cliente no tiene correo registrado.' };
  }

  if (typeof window.enviarCorreoSistemaPf === 'function') {
    try {
      await window.enviarCorreoSistemaPf(payloadCorreo);
      return { enviado: true };
    } catch (err) {
      return { enviado: false, motivo: err?.message || 'Error en función de correo' };
    }
  }

  if (!window.PF_EMAIL_ENDPOINT) {
    return { enviado: false, motivo: 'Endpoint de correo no configurado (PF_EMAIL_ENDPOINT).' };
  }

  try {
    const resp = await fetch(window.PF_EMAIL_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadCorreo)
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return { enviado: false, motivo: txt || `HTTP ${resp.status}` };
    }
    return { enviado: true };
  } catch (err) {
    return { enviado: false, motivo: err?.message || 'Error de red al enviar correo' };
  }
}

async function enviarPedidoPosAFacturacion() {
  if (!_pfClienteActual) {
    alert('Selecciona un cliente para cargar el pedido.');
    return;
  }
  if (_pfItemsPedido.length === 0) {
    alert('Añade al menos un producto al pedido.');
    return;
  }

  const vendedor = _usuarioActualPf();
  const tasa = _obtenerTasaActivaPf();
  const condicion = document.getElementById('pf-pos-condicion')?.value || 'Crédito';
  const obsRaw = (document.getElementById('pf-pos-obs')?.value || '').trim();
  const obsFinal = [`Condición: ${condicion}`, obsRaw].filter(Boolean).join(' · ') || null;

  const subtotal = Number(_pfItemsPedido.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totalBs = Number((subtotal * tasa).toFixed(2));
  const correlativo = String((_pfPedidosCache?.length || 0) + 1).padStart(4, '0');
  const numeroPedido = `PED-${correlativo}`;
  const ahoraIso = new Date().toISOString();

  const itemsSnapshot = _pfItemsPedido.map(it => {
    const prod = _pfCatalogoProductos.find(p => String(p.id) === String(it.producto_id));
    const casId = _casilleroIdDeObjetoPf(prod) ?? _casilleroIdDeObjetoPf(it);
    const factorCas = _casillerosPorUnidadDeObjetoPf(prod) || _casillerosPorUnidadDeObjetoPf(it);
    const cant = Number(it.cantidad || 1);
    return {
      ...it,
      casillero_id: casId,
      casilleros_por_unidad: factorCas,
      casilleros_total: Math.round(cant * factorCas)
    };
  });

  const casPendPrevio = _obtenerCasillerosPendientesClientePf({ cliente_id: _pfClienteActual.id });
  const casDespacho = _calcularCasillerosEnDespachoPf(itemsSnapshot);
  const totalCasPend = casPendPrevio + casDespacho;
  const notaCasilleros = _formatearNotaCasillerosPf(casPendPrevio, casDespacho);
  const nombreCli = _pfClienteActual.nombre || _pfClienteActual.razon_social || 'Cliente';

  const payload = {
    numero_pedido: numeroPedido,
    cliente_id: String(_pfClienteActual.id),
    cliente_rif: _rifClientePf(_pfClienteActual),
    cliente_nombre: nombreCli,
    tipo_cliente: String(_pfClienteActual.tipo_cliente || 'normal').toLowerCase(),
    vendedor,
    fecha_pedido: ahoraIso,
    tasa_cambio: tasa,
    subtotal_usd: subtotal,
    descuento_usd: 0,
    total_usd: subtotal,
    total_bs: totalBs,
    casilleros_pendientes_previos: casPendPrevio,
    casilleros_despacho: casDespacho,
    total_casilleros_pendientes: totalCasPend,
    nota_casilleros: notaCasilleros,
    observaciones: obsFinal,
    items: itemsSnapshot,
    estado: 'pendiente_facturacion',
    creado_por: vendedor,
    fecha_creacion: ahoraIso
  };

  let resInsert = await db.from('pedidos').insert(payload);
  if (resInsert.error) {
    const payloadBase = { ...payload };
    delete payloadBase.casilleros_pendientes_previos;
    delete payloadBase.casilleros_despacho;
    delete payloadBase.total_casilleros_pendientes;
    delete payloadBase.nota_casilleros;
    resInsert = await db.from('pedidos').insert(payloadBase);
  }

  if (resInsert.error) {
    console.error('Error guardando pedido:', resInsert.error);
    alert('Error al enviar pedido a facturación: ' + resInsert.error.message);
    return;
  }

  await _aplicarMovimientoStockItemsPf(itemsSnapshot, -1);

  const correoCli = _correoClientePf(_pfClienteActual);
  await _enviarCorreoDocumentoPf({
    tipo: 'pedido',
    para: correoCli,
    asunto: `Confirmación de Pedido ${numeroPedido} · ${nombreCli}`,
    numero: numeroPedido,
    clienteNombre: nombreCli,
    vendedor,
    items: itemsSnapshot,
    totalUsd: subtotal,
    totalBs,
    notaCasilleros,
    observaciones: obsFinal,
    texto: _construirTextoCorreoPf({
      tipo: 'pedido',
      numero: numeroPedido,
      clienteNombre: nombreCli,
      vendedor,
      items: itemsSnapshot,
      totalUsd: subtotal,
      totalBs,
      notaCasilleros,
      observaciones: obsFinal
    })
  });

  _pfItemsPedido = [];
  if (document.getElementById('pf-pos-obs')) document.getElementById('pf-pos-obs').value = '';
  renderizarItemsPedidoPosPf();

  const msg = document.getElementById('pf-msg');
  if (msg) {
    msg.textContent = `Pedido ${numeroPedido} registrado, stock del SKU descontado y enviado a Facturación.`;
  }

  await cargarModuloPedidosFacturacion();
}

function _actualizarKpisPf() {
  const pedidos = _pfPedidosCache || [];
  const facturas = _pfFacturasCache || [];

  const pendientes = pedidos.filter(p => String(p.estado || 'pendiente_facturacion').toLowerCase() === 'pendiente_facturacion');
  const aprobados = pedidos.filter(p => ['aprobado_facturado', 'facturado', 'aprobado'].includes(String(p.estado || '').toLowerCase()));

  let montoPendUsd = 0;
  for (const p of pendientes) {
    montoPendUsd += Number(p.total_usd ?? p.subtotal_usd ?? 0);
  }

  const facValidas = facturas.filter(f => String(f.estado || 'emitida').toLowerCase() !== 'anulada');
  let totalFacUsd = 0;
  let totalFacBs = 0;
  for (const f of facValidas) {
    totalFacUsd += Number(f.total_usd ?? 0);
    totalFacBs += Number(f.total_bs ?? 0);
  }

  const elPedTot = document.getElementById('pf-kpi-ped-total');
  const elPedPend = document.getElementById('pf-kpi-ped-pend');
  const elPedMnt = document.getElementById('pf-kpi-ped-monto');
  const elPedApr = document.getElementById('pf-kpi-ped-aprob');

  if (elPedTot) elPedTot.textContent = String(pedidos.length);
  if (elPedPend) elPedPend.textContent = String(pendientes.length);
  if (elPedMnt) elPedMnt.textContent = _usdPf(montoPendUsd);
  if (elPedApr) elPedApr.textContent = String(aprobados.length);

  const elFacCola = document.getElementById('pf-kpi-fac-cola');
  const elFacEmi = document.getElementById('pf-kpi-fac-emitidas');
  const elFacUsd = document.getElementById('pf-kpi-fac-usd');
  const elFacBs = document.getElementById('pf-kpi-fac-bs');

  if (elFacCola) elFacCola.textContent = String(pendientes.length);
  if (elFacEmi) elFacEmi.textContent = String(facValidas.length);
  if (elFacUsd) elFacUsd.textContent = _usdPf(totalFacUsd);
  if (elFacBs) elFacBs.textContent = _bsPf(totalFacBs);
}

function renderizarTablaPedidosPf() {
  const tbody = document.getElementById('pf-tabla-pedidos');
  if (!tbody) return;

  const txt = (document.getElementById('pf-filtro-ped-texto')?.value || '').trim().toLowerCase();
  const estFiltro = (document.getElementById('pf-filtro-ped-estado')?.value || '').trim().toLowerCase();
  const tasa = _obtenerTasaActivaPf();

  const lista = (_pfPedidosCache || []).filter(p => {
    const estado = String(p.estado || 'pendiente_facturacion').toLowerCase();
    if (estFiltro && estado !== estFiltro) return false;
    if (txt) {
      const num = String(p.numero_pedido || p.id || '').toLowerCase();
      const cli = String(p.cliente_nombre || '').toLowerCase();
      const vend = String(p.vendedor || p.creado_por || '').toLowerCase();
      if (!num.includes(txt) && !cli.includes(txt) && !vend.includes(txt)) return false;
    }
    return true;
  });

  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay pedidos registrados todavía.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(p => {
    const idEsc = String(p.id).replace(/'/g, "\\'");
    const items = Array.isArray(p.items) ? p.items : [];
    const cantItems = items.reduce((acc, it) => acc + Number(it.cantidad || 0), 0);
    const totalUsd = Number(p.total_usd ?? p.subtotal_usd ?? 0);
    const totalBs = Number(p.total_bs ?? (totalUsd * Number(p.tasa_cambio || tasa)));
    const nroPed = p.numero_pedido || `PED-${p.id}`;
    const fechaTxt = _fechaHoraPf(p.fecha_pedido || p.fecha_creacion);

    return `
      <tr>
        <td>
          <strong>${_escaparPf(nroPed)}</strong>
          <span class="pf-mini">${_escaparPf(fechaTxt)}</span>
        </td>
        <td>
          <strong>${_escaparPf(p.cliente_nombre || 'Cliente')}</strong>
          <span class="pf-mini">${_escaparPf([p.cliente_rif, p.tipo_cliente ? `Lista: ${p.tipo_cliente}` : ''].filter(Boolean).join(' · ') || '—')}</span>
        </td>
        <td>${_escaparPf(p.vendedor || p.creado_por || '—')}</td>
        <td><strong>${cantItems}</strong> <span class="pf-mini">${items.length} renglón(es)</span></td>
        <td style="text-align:right; font-weight:700;">${_usdPf(totalUsd)}</td>
        <td style="text-align:right; color:#475569;">${_bsPf(totalBs)}</td>
        <td>${_badgeEstadoPedidoPf(p.estado)}</td>
        <td>
          <div class="pf-actions">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="abrirEvaluacionPedidoFacturacion('${idEsc}')">Revisar</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarPedidoPf('${idEsc}')">Borrar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function limpiarFiltrosPedidosPf() {
  const fTxt = document.getElementById('pf-filtro-ped-texto');
  const fEst = document.getElementById('pf-filtro-ped-estado');
  if (fTxt) fTxt.value = '';
  if (fEst) fEst.value = '';
  renderizarTablaPedidosPf();
}

function renderizarColaFacturacionPf() {
  const tbody = document.getElementById('pf-tabla-cola-facturacion');
  if (!tbody) return;

  const pendientes = (_pfPedidosCache || []).filter(
    p => String(p.estado || 'pendiente_facturacion').toLowerCase() === 'pendiente_facturacion'
  );
  const tasa = _obtenerTasaActivaPf();

  if (pendientes.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">No hay pedidos pendientes por evaluar o aprobar en Facturación.</td></tr>';
    return;
  }

  tbody.innerHTML = pendientes.map(p => {
    const idEsc = String(p.id).replace(/'/g, "\\'");
    const items = Array.isArray(p.items) ? p.items : [];
    const cantItems = items.reduce((acc, it) => acc + Number(it.cantidad || 0), 0);
    const totalUsd = Number(p.total_usd ?? p.subtotal_usd ?? 0);
    const totalBs = Number(p.total_bs ?? (totalUsd * Number(p.tasa_cambio || tasa)));
    const nroPed = p.numero_pedido || `PED-${p.id}`;
    const fechaTxt = _fechaHoraPf(p.fecha_pedido || p.fecha_creacion);

    return `
      <tr>
        <td>
          <strong>${_escaparPf(nroPed)}</strong>
          <span class="pf-mini">${_escaparPf(fechaTxt)}</span>
        </td>
        <td>
          <strong>${_escaparPf(p.cliente_nombre || 'Cliente')}</strong>
          <span class="pf-mini">${_escaparPf([p.cliente_rif, p.tipo_cliente ? `Lista: ${p.tipo_cliente}` : ''].filter(Boolean).join(' · ') || '—')}</span>
        </td>
        <td>${_escaparPf(p.vendedor || p.creado_por || '—')}</td>
        <td><strong>${cantItems}</strong> <span class="pf-mini">${items.length} renglón(es)</span></td>
        <td style="text-align:right; font-weight:700;">${_usdPf(totalUsd)}</td>
        <td style="text-align:right; color:#475569;">${_bsPf(totalBs)}</td>
        <td>
          <div class="pf-actions">
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="abrirEvaluacionPedidoFacturacion('${idEsc}')">Evaluar / Modificar</button>
            <button type="button" class="btn-accion-admin btn-activar-usr" onclick="aprobarYFacturarPedidoDirecto('${idEsc}')">Aprobar y Facturar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderizarFacturasEmitidasPf() {
  const tbody = document.getElementById('pf-tabla-facturas');
  if (!tbody) return;

  const facturas = _pfFacturasCache || [];
  if (facturas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">Aún no hay facturas emitidas en SQL.</td></tr>';
    return;
  }

  tbody.innerHTML = facturas.map(f => {
    const idEsc = String(f.id).replace(/'/g, "\\'");
    const nroFac = f.numero_factura || `FAC-${f.id}`;
    const fechaTxt = _fechaHoraPf(f.fecha_emision || f.fecha_creacion);
    const totalUsd = Number(f.total_usd ?? 0);
    const totalBs = Number(f.total_bs ?? 0);

    return `
      <tr>
        <td>
          <strong>${_escaparPf(nroFac)}</strong>
          <span class="pf-mini">${_escaparPf(fechaTxt)}</span>
        </td>
        <td>${_escaparPf(f.numero_pedido || (f.pedido_id ? `PED-${f.pedido_id}` : '—'))}</td>
        <td>
          <strong>${_escaparPf(f.cliente_nombre || 'Cliente')}</strong>
          <span class="pf-mini">${_escaparPf(f.cliente_rif || '—')}</span>
        </td>
        <td>${_escaparPf(f.aprobado_por || f.creado_por || '—')}</td>
        <td style="text-align:right; font-weight:700;">${_usdPf(totalUsd)}</td>
        <td style="text-align:right; color:#475569;">${_bsPf(totalBs)}</td>
        <td>${_badgeEstadoFacturaPf(f.estado)}</td>
        <td>
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="verDetalleFacturaPf('${idEsc}')">Ver</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function eliminarPedidoPf(pedidoId) {
  if (!pedidoId) return;
  if (!confirm('¿Eliminar este pedido de SQL?')) return;

  const ped = (_pfPedidosCache || []).find(p => String(p.id) === String(pedidoId));
  const estadoPed = String(ped?.estado || '').toLowerCase();

  if (ped && estadoPed !== 'rechazado') {
    await _aplicarMovimientoStockItemsPf(ped.items, +1);
  }

  const { error } = await db.from('pedidos').delete().eq('id', pedidoId);
  if (error) {
    alert('No se pudo eliminar el pedido: ' + error.message);
    return;
  }

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = 'Pedido eliminado y unidades repuestas al SKU.';
  await cargarModuloPedidosFacturacion();
}

function abrirEvaluacionPedidoFacturacion(pedidoId) {
  _asegurarMontajePedidosFacturacion();
  const ped = (_pfPedidosCache || []).find(p => String(p.id) === String(pedidoId));
  if (!ped) {
    alert('No se encontró el pedido.');
    return;
  }

  _pfPedidoEditandoFacturacion = ped;
  _pfItemsEdicionFacturacion = (Array.isArray(ped.items) ? ped.items : []).map(it => {
    const prod = _pfCatalogoProductos.find(p => String(p.id) === String(it.producto_id));
    const casId = _casilleroIdDeObjetoPf(prod) ?? _casilleroIdDeObjetoPf(it);
    const factorCas = _casillerosPorUnidadDeObjetoPf(prod) || _casillerosPorUnidadDeObjetoPf(it);
    const cant = Number(it.cantidad || 1);
    return {
      producto_id: it.producto_id ?? null,
      sku: it.sku || _skuProductoPf(prod) || '',
      fefo: it.fefo || '—',
      nombre: it.nombre || _nombreProductoPf(prod) || 'Producto',
      cantidad: cant,
      casillero_id: casId,
      casilleros_por_unidad: factorCas,
      casilleros_total: Math.round(cant * factorCas),
      precio_unitario_usd: Number(it.precio_unitario_usd || 0),
      subtotal_usd: Number((cant * Number(it.precio_unitario_usd || 0)).toFixed(2))
    };
  });

  document.getElementById('pf-titulo-evaluar').textContent =
    `Evaluación en Facturación · ${ped.numero_pedido || `PED-${ped.id}`}`;
  document.getElementById('pf-subtitulo-evaluar').textContent =
    `Cliente: ${ped.cliente_nombre || '—'} (${ped.cliente_rif || '—'}) · Vendedor: ${ped.vendedor || '—'} · Estado: ${ped.estado || 'pendiente_facturacion'}`;

  const cuerpo = document.getElementById('pf-cuerpo-evaluar');
  const descInicial = Number(ped.descuento_usd || 0);
  const obsInicial = ped.observaciones || '';
  const yaFacturado = ['aprobado_facturado', 'facturado', 'aprobado'].includes(String(ped.estado || '').toLowerCase());

  const casPendInicial = _obtenerCasillerosPendientesClientePf(ped);
  const casDespInicial = _calcularCasillerosEnDespachoPf(_pfItemsEdicionFacturacion);

  cuerpo.innerHTML = `
    <div class="grid" style="margin-bottom:10px;">
      <div>
        <label for="pf-eval-descuento">Ajustar Descuento ($)</label>
        <input id="pf-eval-descuento" type="number" step="0.01" min="0" value="${descInicial}" oninput="recalcularTotalesEvaluacionPf()" />
      </div>
      <div>
        <label for="pf-eval-cas-pend">Casillero Pendiente (Previo)</label>
        <input id="pf-eval-cas-pend" type="number" step="1" min="0" value="${casPendInicial}" oninput="actualizarNotaCasillerosEvaluacionPf()" />
      </div>
      <div>
        <label for="pf-eval-cas-desp">Casillero en este Despacho</label>
        <input id="pf-eval-cas-desp" type="number" step="1" min="0" value="${casDespInicial}" oninput="actualizarNotaCasillerosEvaluacionPf()" />
      </div>
    </div>

    <div style="margin-bottom:10px;">
      <label for="pf-eval-obs">Nota de Administración / Facturación</label>
      <input id="pf-eval-obs" type="text" value="${_escaparPf(obsInicial)}" placeholder="Observaciones de aprobación o modificación..." />
    </div>

    <div style="overflow-x:auto;">
      <table class="pf-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th style="width:110px; text-align:right;">Cantidad</th>
            <th style="width:140px; text-align:right;">Precio Unit. ($)</th>
            <th style="text-align:right;">Subtotal ($)</th>
            <th>Quitar</th>
          </tr>
        </thead>
        <tbody id="pf-eval-tabla-items"></tbody>
      </table>
    </div>

    <div class="pf-totales-box">
      <div style="font-size:12px; color:#475569;">
        <strong>Tasa del pedido:</strong> ${_bsPf(ped.tasa_cambio || _obtenerTasaActivaPf(), 4)}
      </div>
      <div style="text-align:right;">
        <div style="font-size:12px; color:#475569;">
          Subtotal: <strong id="pf-eval-sub-lbl">$0.00</strong> · Desc.: <strong id="pf-eval-desc-lbl">$0.00</strong>
        </div>
        <div style="font-size:15px; font-weight:800; color:#0f172a; margin-top:2px;">
          Total: <span id="pf-eval-usd-lbl">$0.00</span> · <span id="pf-eval-bs-lbl">Bs. 0,0000</span>
        </div>
      </div>
    </div>

    <div id="pf-eval-nota-casilleros" style="margin-top:10px; padding:9px 12px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; font-size:12.5px; font-weight:700; color:#1e3a8a;">
      ${_escaparPf(_formatearNotaCasillerosPf(casPendInicial, casDespInicial))}
    </div>

    <div style="margin-top:14px; display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
      <button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="rechazarPedidoEvaluacionPf()">
        Rechazar Pedido
      </button>

      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn-accion-admin btn-editar-usr pf-btn-sm" onclick="guardarModificacionPedidoPf()">
          Guardar Cambios en Pedido
        </button>
        ${yaFacturado
          ? '<span class="badge-estado-activo" style="padding:5px 10px; font-size:11.5px;">Ya Aprobado y Facturado</span>'
          : '<button type="button" class="btn-accion-admin btn-activar-usr pf-btn-sm" onclick="aprobarYFacturarEvaluacionPf()">Aprobar y Emitir Factura</button>'
        }
      </div>
    </div>
  `;

  renderizarItemsEvaluacionPf();
  document.getElementById('pf-modal-evaluar-overlay').style.display = 'flex';
}

function cerrarModalEvaluarPedidoPf() {
  const overlay = document.getElementById('pf-modal-evaluar-overlay');
  if (overlay) overlay.style.display = 'none';
  _pfPedidoEditandoFacturacion = null;
  _pfItemsEdicionFacturacion = [];
}

function actualizarNotaCasillerosEvaluacionPf() {
  const pend = Math.max(0, parseInt(document.getElementById('pf-eval-cas-pend')?.value, 10) || 0);
  const desp = Math.max(0, parseInt(document.getElementById('pf-eval-cas-desp')?.value, 10) || 0);
  const elNota = document.getElementById('pf-eval-nota-casilleros');
  if (elNota) {
    elNota.textContent = _formatearNotaCasillerosPf(pend, desp);
  }
}

function renderizarItemsEvaluacionPf() {
  const tbody = document.getElementById('pf-eval-tabla-items');
  if (!tbody) return;

  if (_pfItemsEdicionFacturacion.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">Sin ítems en el pedido.</td></tr>';
    recalcularTotalesEvaluacionPf();
    return;
  }

  tbody.innerHTML = _pfItemsEdicionFacturacion.map((it, idx) => {
    const casIt = _calcularCasillerosItemPf(it);
    return `
      <tr>
        <td>
          <strong>${_escaparPf(it.nombre)}</strong>
          <span class="pf-mini">${it.sku ? `SKU: ${_escaparPf(it.sku)}` : ''}${casIt > 0 ? ` · Casilleros: ${casIt}` : ''}</span>
        </td>
        <td style="text-align:right;">
          <input type="number" step="1" min="1" value="${Number(it.cantidad || 1)}" style="width:90px; padding:4px 6px; font-size:12px;" onchange="actualizarItemEvaluacionPf(${idx}, 'cantidad', this.value)" />
        </td>
        <td style="text-align:right;">
          <input type="number" step="0.01" min="0" value="${Number(it.precio_unitario_usd || 0).toFixed(2)}" style="width:110px; padding:4px 6px; font-size:12px;" onchange="actualizarItemEvaluacionPf(${idx}, 'precio', this.value)" />
        </td>
        <td style="text-align:right; font-weight:700;">${_usdPf(it.subtotal_usd)}</td>
        <td>
          <button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="quitarItemEvaluacionPf(${idx})">X</button>
        </td>
      </tr>
    `;
  }).join('');

  recalcularTotalesEvaluacionPf();
}

function actualizarItemEvaluacionPf(idx, campo, valor) {
  const item = _pfItemsEdicionFacturacion[idx];
  if (!item) return;

  if (campo === 'cantidad') {
    item.cantidad = Math.max(1, parseInt(valor, 10) || 1);
    const factorCas = _casillerosPorUnidadDeObjetoPf(item);
    item.casilleros_total = Math.round(item.cantidad * factorCas);
  } else if (campo === 'precio') {
    item.precio_unitario_usd = Math.max(0, parseFloat(valor) || 0);
  }
  item.subtotal_usd = Number((Number(item.cantidad) * Number(item.precio_unitario_usd)).toFixed(2));
  renderizarItemsEvaluacionPf();

  const inpCasDesp = document.getElementById('pf-eval-cas-desp');
  if (inpCasDesp) {
    inpCasDesp.value = String(_calcularCasillerosEnDespachoPf(_pfItemsEdicionFacturacion));
    actualizarNotaCasillerosEvaluacionPf();
  }
}

function quitarItemEvaluacionPf(idx) {
  _pfItemsEdicionFacturacion.splice(idx, 1);
  renderizarItemsEvaluacionPf();

  const inpCasDesp = document.getElementById('pf-eval-cas-desp');
  if (inpCasDesp) {
    inpCasDesp.value = String(_calcularCasillerosEnDespachoPf(_pfItemsEdicionFacturacion));
    actualizarNotaCasillerosEvaluacionPf();
  }
}

function recalcularTotalesEvaluacionPf() {
  const tasa = Number(_pfPedidoEditandoFacturacion?.tasa_cambio || _obtenerTasaActivaPf());
  const desc = Math.max(0, parseFloat(document.getElementById('pf-eval-descuento')?.value) || 0);
  const sub = Number(_pfItemsEdicionFacturacion.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totUsd = Math.max(0, Number((sub - desc).toFixed(2)));
  const totBs = Number((totUsd * tasa).toFixed(2));

  const elSub = document.getElementById('pf-eval-sub-lbl');
  const elDesc = document.getElementById('pf-eval-desc-lbl');
  const elUsd = document.getElementById('pf-eval-usd-lbl');
  const elBs = document.getElementById('pf-eval-bs-lbl');

  if (elSub) elSub.textContent = _usdPf(sub);
  if (elDesc) elDesc.textContent = _usdPf(desc);
  if (elUsd) elUsd.textContent = _usdPf(totUsd);
  if (elBs) elBs.textContent = _bsPf(totBs, 4);
}

async function guardarModificacionPedidoPf() {
  if (!_pfPedidoEditandoFacturacion) return;
  if (_pfItemsEdicionFacturacion.length === 0) {
    alert('El pedido debe tener al menos un ítem.');
    return;
  }

  const ped = _pfPedidoEditandoFacturacion;
  const tasa = Number(ped.tasa_cambio || _obtenerTasaActivaPf());
  const desc = Math.max(0, parseFloat(document.getElementById('pf-eval-descuento')?.value) || 0);
  const obs = (document.getElementById('pf-eval-obs')?.value || '').trim() || null;
  const sub = Number(_pfItemsEdicionFacturacion.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totUsd = Math.max(0, Number((sub - desc).toFixed(2)));
  const totBs = Number((totUsd * tasa).toFixed(2));

  const { error } = await db
    .from('pedidos')
    .update({
      items: _pfItemsEdicionFacturacion,
      descuento_usd: desc,
      subtotal_usd: sub,
      total_usd: totUsd,
      total_bs: totBs,
      observaciones: obs
    })
    .eq('id', ped.id);

  if (error) {
    alert('No se pudieron guardar los cambios del pedido: ' + error.message);
    return;
  }

  if (String(ped.estado || '').toLowerCase() !== 'rechazado') {
    await _conciliarStockModificacionPedidoPf(ped.items, _pfItemsEdicionFacturacion);
  }

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Pedido ${ped.numero_pedido || ped.id} modificado y stock del SKU actualizado.`;

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}

async function rechazarPedidoEvaluacionPf() {
  if (!_pfPedidoEditandoFacturacion) return;
  const ped = _pfPedidoEditandoFacturacion;
  if (!confirm(`¿Marcar el pedido ${ped.numero_pedido || ped.id} como RECHAZADO?`)) return;

  const estadoPrevio = String(ped.estado || '').toLowerCase();
  const obs = (document.getElementById('pf-eval-obs')?.value || '').trim() || 'Rechazado en facturación';

  const { error } = await db
    .from('pedidos')
    .update({
      estado: 'rechazado',
      observaciones: obs,
      aprobado_por: _usuarioActualPf()
    })
    .eq('id', ped.id);

  if (error) {
    alert('Error al rechazar el pedido: ' + error.message);
    return;
  }

  if (estadoPrevio !== 'rechazado') {
    await _aplicarMovimientoStockItemsPf(ped.items, +1);
  }

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Pedido ${ped.numero_pedido || ped.id} rechazado y unidades devueltas al SKU.`;

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}

async function _sincronizarModuloCasillerosPf(clienteId, totalCasPend, casDespacho = 0, referenciaDoc = '', casilleroId = null) {
  const saldoCliente = Math.max(0, parseInt(totalCasPend, 10) || 0);
  const despNum = Math.max(0, parseInt(casDespacho, 10) || 0);

  if (despNum > 0) {
    const cliObj =
      (_pfCatalogoClientes || []).find(c => String(c.id) === String(clienteId)) ||
      (_pfClienteActual && String(_pfClienteActual.id) === String(clienteId) ? _pfClienteActual : null);
    const clienteNombre = cliObj?.nombre || cliObj?.razon_social || `Cliente #${clienteId}`;

    let casCatalogo = null;
    try {
      const { data: filasCat } = await db.from('casilleros_catalogo').select('*').order('id', { ascending: true });
      if (Array.isArray(filasCat) && filasCat.length > 0) {
        casCatalogo =
          (casilleroId !== null && casilleroId !== undefined
            ? filasCat.find(x => String(x.id) === String(casilleroId))
            : null) || filasCat[0];
      }
    } catch (_) {}

    let casTabla = null;
    try {
      const { data: filasCas } = await db.from('casilleros').select('*').order('id', { ascending: true });
      if (Array.isArray(filasCas) && filasCas.length > 0) {
        casTabla =
          (casilleroId !== null && casilleroId !== undefined
            ? filasCas.find(x => String(x.id) === String(casilleroId))
            : null) ||
          (casCatalogo?.codigo
            ? filasCas.find(x => String(x.codigo || '').trim().toLowerCase() === String(casCatalogo.codigo).trim().toLowerCase())
            : null) ||
          filasCas[0];
      }
    } catch (_) {}

    const idMovCasillero = casTabla?.id ?? casCatalogo?.id ?? casilleroId ?? 1;
    const montoUnitBs = Number(casTabla?.monto_bs ?? casCatalogo?.valor_reposicion ?? 0);

    try {
      const { error: errMov } = await db
        .from('casilleros_movimientos_clientes')
        .insert({
          cliente_id: clienteId ?? null,
          cliente_nombre: clienteNombre,
          casillero_id: idMovCasillero,
          tipo_movimiento: 'entrega',
          cantidad: despNum,
          monto_unitario_bs: montoUnitBs,
          fecha_movimiento: new Date().toISOString().slice(0, 10),
          referencia: referenciaDoc || null
        });

      if (errMov) {
        console.error('Error insertando en casilleros_movimientos_clientes:', errMov);
      }
    } catch (err) {
      console.error('Excepción insertando en casilleros_movimientos_clientes:', err);
    }

    if (casTabla) {
      const patchTabla = {};
      if (casTabla.en_clientes !== undefined) {
        patchTabla.en_clientes = Math.max(0, (parseInt(casTabla.en_clientes, 10) || 0) + despNum);
      }
      if (casTabla.stock_almacen !== undefined) {
        patchTabla.stock_almacen = Math.max(0, (parseInt(casTabla.stock_almacen, 10) || 0) - despNum);
      }
      if (Object.keys(patchTabla).length > 0) {
        const { error: errUpdCas } = await db.from('casilleros').update(patchTabla).eq('id', casTabla.id);
        if (errUpdCas) console.error('Error actualizando casilleros:', errUpdCas);
      }
    }

    if (casCatalogo) {
      const patchCat = {};
      if (casCatalogo.en_clientes !== undefined) {
        patchCat.en_clientes = Math.max(0, (parseInt(casCatalogo.en_clientes, 10) || 0) + despNum);
      }
      if (casCatalogo.stock_disponible !== undefined) {
        patchCat.stock_disponible = Math.max(0, (parseInt(casCatalogo.stock_disponible, 10) || 0) - despNum);
      }
      if (Object.keys(patchCat).length > 0) {
        const { data: casAct, error: errUpdCat } = await db
          .from('casilleros_catalogo')
          .update(patchCat)
          .eq('id', casCatalogo.id)
          .select()
          .maybeSingle();

        if (errUpdCat) {
          console.error('Error actualizando casilleros_catalogo al facturar:', errUpdCat);
        } else if (casAct) {
          _pfMapaCasilleros[String(casAct.id)] = { ..._pfMapaCasilleros[String(casAct.id)], ...casAct };
        }
      }
    }
  }

  for (const fnName of [
    'cargarCasilleros',
    'cargarReporteCasillerosSql',
    'cargarModuloCasilleros',
    'renderizarModuloCasilleros',
    'renderizarCasilleros',
    'actualizarModuloCasilleros'
  ]) {
    if (typeof window[fnName] === 'function') {
      try {
        await window[fnName](clienteId, saldoCliente);
      } catch (_) {}
    }
  }
}

async function _actualizarCuentaClienteFacturacionPf(clienteId, totUsd, totalCasPend, casDespacho = 0, referenciaDoc = '', casilleroId = null) {
  if (!clienteId) return;

  let cliActual = null;
  try {
    const { data, error } = await db.from('clientes').select('*').eq('id', clienteId).maybeSingle();
    if (error) console.error('Error consultando cliente en facturación:', error);
    cliActual = data;
  } catch (err) {
    console.error('Excepción consultando cliente:', err);
  }

  if (!cliActual) {
    cliActual = (_pfCatalogoClientes || []).find(c => String(c.id) === String(clienteId)) || null;
  }
  if (!cliActual) return;

  const patchCliente = {};

  if (Number(totUsd || 0) > 0) {
    const campoSaldo = ['saldo_pendiente_usd', 'saldo_usd', 'deuda_usd'].find(k => cliActual[k] !== undefined);
    if (campoSaldo) {
      patchCliente[campoSaldo] = Number((Number(cliActual[campoSaldo] || 0) + Number(totUsd || 0)).toFixed(2));
    }
  }

  const saldoCasObjetivo = Math.max(0, parseInt(totalCasPend, 10) || 0);
  const camposVacios = [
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

  let encontroColumnaVacios = false;
  for (const campoV of camposVacios) {
    if (cliActual[campoV] !== undefined) {
      patchCliente[campoV] = saldoCasObjetivo;
      encontroColumnaVacios = true;
    }
  }

  if (!encontroColumnaVacios) {
    patchCliente.casilleros_pendientes = saldoCasObjetivo;
  }

  if (Object.keys(patchCliente).length > 0) {
    const { data: actData, error } = await db
      .from('clientes')
      .update(patchCliente)
      .eq('id', cliActual.id)
      .select()
      .maybeSingle();

    if (error) {
      console.error('Error actualizando casilleros/saldo en clientes:', error, 'Payload:', patchCliente);
    } else if (actData) {
      const idx = _pfCatalogoClientes.findIndex(c => String(c.id) === String(cliActual.id));
      if (idx >= 0) _pfCatalogoClientes[idx] = { ..._pfCatalogoClientes[idx], ...actData };
      if (_pfClienteActual && String(_pfClienteActual.id) === String(cliActual.id)) {
        _pfClienteActual = { ..._pfClienteActual, ...actData };
      }
    }
  }

  await _sincronizarModuloCasillerosPf(
    cliActual.id,
    saldoCasObjetivo,
    casDespacho,
    referenciaDoc,
    casilleroId
  );
}

async function _emitirFacturaDesdePedidoPf(ped, itemsFinales, descFinal, obsFinal, casillerosOverride = null) {
  const aprobador = _usuarioActualPf();
  const tasa = Number(ped.tasa_cambio || _obtenerTasaActivaPf());
  const sub = Number((itemsFinales || []).reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totUsd = Math.max(0, Number((sub - Number(descFinal || 0)).toFixed(2)));
  const totBs = Number((totUsd * tasa).toFixed(2));
  const ahoraIso = new Date().toISOString();

  await _conciliarStockModificacionPedidoPf(ped.items, itemsFinales);

  const casPendPrevio = casillerosOverride?.pendientes !== undefined
    ? Math.max(0, parseInt(casillerosOverride.pendientes, 10) || 0)
    : _obtenerCasillerosPendientesClientePf(ped);

  const casDespacho = casillerosOverride?.despacho !== undefined
    ? Math.max(0, parseInt(casillerosOverride.despacho, 10) || 0)
    : _calcularCasillerosEnDespachoPf(itemsFinales);

  const totalCasPend = casPendPrevio + casDespacho;
  const notaCasilleros = _formatearNotaCasillerosPf(casPendPrevio, casDespacho);

  const correlativoFac = String((_pfFacturasCache?.length || 0) + 1).padStart(4, '0');
  const numeroFactura = `FAC-${correlativoFac}`;

  const payloadFac = {
    pedido_id: String(ped.id),
    numero_factura: numeroFactura,
    cliente_id: ped.cliente_id ? String(ped.cliente_id) : null,
    cliente_rif: ped.cliente_rif || null,
    cliente_nombre: ped.cliente_nombre || 'Cliente',
    tipo_cliente: ped.tipo_cliente || 'normal',
    vendedor: ped.vendedor || ped.creado_por || null,
    aprobado_por: aprobador,
    fecha_emision: ahoraIso,
    tasa_cambio: tasa,
    subtotal_usd: sub,
    descuento_usd: Number(descFinal || 0),
    total_usd: totUsd,
    total_bs: totBs,
    saldo_pendiente_usd: totUsd,
    casilleros_pendientes_previos: casPendPrevio,
    casilleros_despacho: casDespacho,
    total_casilleros_pendientes: totalCasPend,
    nota_casilleros: notaCasilleros,
    observaciones: obsFinal || ped.observaciones || null,
    items: itemsFinales,
    estado: 'emitida',
    creado_por: aprobador,
    fecha_creacion: ahoraIso
  };

  let { data: facCreada, error: errFac } = await db
    .from('facturas')
    .insert(payloadFac)
    .select()
    .maybeSingle();

  if (errFac) {
    const payloadSinCas = { ...payloadFac };
    delete payloadSinCas.casilleros_pendientes_previos;
    delete payloadSinCas.casilleros_despacho;
    delete payloadSinCas.total_casilleros_pendientes;
    delete payloadSinCas.nota_casilleros;
    payloadSinCas.observaciones = [payloadSinCas.observaciones, notaCasilleros].filter(Boolean).join(' | ');

    const retry = await db.from('facturas').insert(payloadSinCas).select().maybeSingle();
    facCreada = retry.data;
    errFac = retry.error;
  }

  if (errFac) {
    alert('Error al emitir factura en SQL: ' + errFac.message);
    return;
  }

  const updatePedPayload = {
    estado: 'aprobado_facturado',
    items: itemsFinales,
    descuento_usd: Number(descFinal || 0),
    subtotal_usd: sub,
    total_usd: totUsd,
    total_bs: totBs,
    casilleros_pendientes_previos: casPendPrevio,
    casilleros_despacho: casDespacho,
    total_casilleros_pendientes: totalCasPend,
    nota_casilleros: notaCasilleros,
    observaciones: obsFinal || ped.observaciones || null,
    factura_id: facCreada?.id ? String(facCreada.id) : numeroFactura,
    aprobado_por: aprobador,
    fecha_aprobacion: ahoraIso
  };

  let { error: errPed } = await db.from('pedidos').update(updatePedPayload).eq('id', ped.id);
  if (errPed) {
    const pedSinCas = { ...updatePedPayload };
    delete pedSinCas.casilleros_pendientes_previos;
    delete pedSinCas.casilleros_despacho;
    delete pedSinCas.total_casilleros_pendientes;
    delete pedSinCas.nota_casilleros;
    const retryPed = await db.from('pedidos').update(pedSinCas).eq('id', ped.id);
    errPed = retryPed.error;
  }

  if (errPed) {
    alert('Factura emitida, pero hubo un error actualizando el pedido: ' + errPed.message);
    return;
  }

  const primerCasId = (itemsFinales || [])
    .map(it => {
      if (it?.casillero_id !== null && it?.casillero_id !== undefined && it?.casillero_id !== '') {
        return it.casillero_id;
      }
      const prod = (_pfCatalogoProductos || []).find(p => String(p.id) === String(it?.producto_id));
      return _casilleroIdDeObjetoPf(prod);
    })
    .find(id => id !== null && id !== undefined && id !== '') ?? null;

  await _actualizarCuentaClienteFacturacionPf(
    ped.cliente_id,
    totUsd,
    totalCasPend,
    casDespacho,
    numeroFactura,
    primerCasId
  );

  const cliObj = (_pfCatalogoClientes || []).find(c => String(c.id) === String(ped.cliente_id));
  const correoCliFac = _correoClientePf(cliObj);
  await _enviarCorreoDocumentoPf({
    tipo: 'factura',
    para: correoCliFac,
    asunto: `Factura ${numeroFactura} · ${ped.cliente_nombre || 'Cliente'}`,
    numero: numeroFactura,
    pedidoNumero: ped.numero_pedido || `PED-${ped.id}`,
    clienteNombre: ped.cliente_nombre || 'Cliente',
    vendedor: ped.vendedor || ped.creado_por || null,
    aprobadoPor: aprobador,
    items: itemsFinales,
    totalUsd: totUsd,
    totalBs,
    notaCasilleros,
    observaciones: obsFinal || ped.observaciones || null,
    texto: _construirTextoCorreoPf({
      tipo: 'factura',
      numero: numeroFactura,
      clienteNombre: ped.cliente_nombre || 'Cliente',
      vendedor: ped.vendedor || ped.creado_por || null,
      aprobadoPor: aprobador,
      items: itemsFinales,
      totalUsd: totUsd,
      totalBs,
      notaCasilleros,
      observaciones: obsFinal || ped.observaciones || null
    })
  });

  const msg = document.getElementById('pf-msg');
  if (msg) {
    msg.textContent = `Pedido ${ped.numero_pedido || ped.id} aprobado · Factura ${numeroFactura} emitida · ${notaCasilleros}`;
  }

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}

async function aprobarYFacturarEvaluacionPf() {
  if (!_pfPedidoEditandoFacturacion) return;
  if (_pfItemsEdicionFacturacion.length === 0) {
    alert('El pedido debe tener al menos un ítem para facturar.');
    return;
  }

  const desc = Math.max(0, parseFloat(document.getElementById('pf-eval-descuento')?.value) || 0);
  const obs = (document.getElementById('pf-eval-obs')?.value || '').trim() || null;
  const pendientes = Math.max(0, parseInt(document.getElementById('pf-eval-cas-pend')?.value, 10) || 0);
  const despacho = Math.max(0, parseInt(document.getElementById('pf-eval-cas-desp')?.value, 10) || 0);

  await _emitirFacturaDesdePedidoPf(
    _pfPedidoEditandoFacturacion,
    _pfItemsEdicionFacturacion,
    desc,
    obs,
    { pendientes, despacho }
  );
}

async function aprobarYFacturarPedidoDirecto(pedidoId) {
  const ped = (_pfPedidosCache || []).find(p => String(p.id) === String(pedidoId));
  if (!ped) return;

  const items = Array.isArray(ped.items) ? ped.items : [];
  if (items.length === 0) {
    alert('Este pedido no tiene ítems. Ábrelo en "Evaluar / Modificar" para agregar productos.');
    return;
  }

  if (!confirm(`¿Aprobar el pedido ${ped.numero_pedido || ped.id} y emitir factura por ${_usdPf(ped.total_usd)}?`)) {
    return;
  }

  await _emitirFacturaDesdePedidoPf(
    ped,
    items,
    Number(ped.descuento_usd || 0),
    ped.observaciones || null
  );
}

function verDetalleFacturaPf(facturaId) {
  const f = (_pfFacturasCache || []).find(x => String(x.id) === String(facturaId));
  if (!f) return;

  const items = Array.isArray(f.items) ? f.items : [];
  const filas = items.length === 0
    ? '<tr><td colspan="4">Sin detalle de ítems.</td></tr>'
    : items.map(it => `
      <tr>
        <td>${_escaparPf(it.nombre || 'Producto')}</td>
        <td style="text-align:right;">${Number(it.cantidad || 0)}</td>
        <td style="text-align:right;">${_usdPf(it.precio_unitario_usd)}</td>
        <td style="text-align:right; font-weight:700;">${_usdPf(it.subtotal_usd)}</td>
      </tr>
    `).join('');

  const pendPrev = f.casilleros_pendientes_previos !== undefined && f.casilleros_pendientes_previos !== null
    ? f.casilleros_pendientes_previos
    : _obtenerCasillerosPendientesClientePf(f);
  const despAct = f.casilleros_despacho !== undefined && f.casilleros_despacho !== null
    ? f.casilleros_despacho
    : _calcularCasillerosEnDespachoPf(items);
  const notaFinal = f.nota_casilleros || _formatearNotaCasillerosPf(pendPrev, despAct);

  document.getElementById('pf-titulo-evaluar').textContent = `Factura ${f.numero_factura || f.id}`;
  document.getElementById('pf-subtitulo-evaluar').textContent =
    `Cliente: ${f.cliente_nombre || '—'} (${f.cliente_rif || '—'}) · Aprobado por: ${f.aprobado_por || '—'} · Fecha: ${_fechaHoraPf(f.fecha_emision)}`;

  document.getElementById('pf-cuerpo-evaluar').innerHTML = `
    <div style="overflow-x:auto;">
      <table class="pf-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th style="text-align:right;">Cant.</th>
            <th style="text-align:right;">Precio Unit.</th>
            <th style="text-align:right;">Subtotal</th>
          </tr>
        </thead>
        <tbody>${filas}</tbody>
      </table>
    </div>
    <div class="pf-totales-box">
      <div style="font-size:12px; color:#475569;">
        <strong>Vendedor:</strong> ${_escaparPf(f.vendedor || '—')} · <strong>Tasa:</strong> ${_bsPf(f.tasa_cambio, 4)}
      </div>
      <div style="font-size:15px; font-weight:800; color:#0f172a;">
        Total: ${_usdPf(f.total_usd)} · ${_bsPf(f.total_bs, 4)}
      </div>
    </div>
    <div style="margin-top:10px; padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; font-size:12.5px; font-weight:700; color:#0f172a;">
      ${_escaparPf(notaFinal)}
    </div>
  `;

  document.getElementById('pf-modal-evaluar-overlay').style.display = 'flex';
}

async function cargarModuloPedidosFacturacion() {
  _asegurarMontajePedidosFacturacion();
  await _cargarCatalogosYRegistrosPf();

  _poblarSelectClientesPosPf();
  renderizarCategoriasPosPf();
  renderizarCatalogoProductosPosPf();
  if (_pfProductoSeleccionado) {
    seleccionarProductoPosPf(_pfProductoSeleccionado.id);
  }
  renderizarItemsPedidoPosPf();

  _actualizarKpisPf();
  renderizarTablaPedidosPf();
  renderizarColaFacturacionPf();
  renderizarFacturasEmitidasPf();
}
