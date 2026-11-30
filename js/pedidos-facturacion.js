// js/pedidos-facturacion.js

let _pfSubpestanaActiva = 'pedidos';
let _pfCatalogoClientes = [];
let _pfCatalogoProductos = [];
let _pfPedidosCache = [];
let _pfFacturasCache = [];
let _pfItemsBorradorPedido = [];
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

function _bsPf(num) {
  const v = Number(num || 0);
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

function _precioProductoPorTipoPf(prod, tipoCliente) {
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
  return String(prod?.sku || prod?.codigo || prod?.id || '').trim();
}

function _envasesPorUnidadProdPf(prod) {
  return Number(prod?.envases_por_unidad ?? prod?.casilleros_por_unidad ?? prod?.unidades_por_casillero ? 0 : 0);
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
      .pf-shell { border:1px solid #e5e7eb; box-shadow:none; padding:14px 16px; margin-bottom:0; }
      .pf-top-bar { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px; }
      .pf-subnav { display:inline-flex; gap:6px; background:#f1f5f9; padding:4px; border-radius:8px; border:1px solid #cbd5e1; }
      .pf-subbtn {
        appearance:none; border:none; background:transparent; color:#334155;
        font-size:12px; font-weight:700; padding:6px 14px; border-radius:6px; cursor:pointer;
      }
      .pf-subbtn.activo { background:#0f172a; color:#ffffff; }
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
      .pf-box-cliente { background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:9px 12px; margin-bottom:12px; font-size:12px; color:#334155; }
      .pf-totales-box { background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-top:10px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; }
    </style>

    <div class="card pf-shell">
      <div class="pf-top-bar">
        <div>
          <h4 style="margin:0; font-size:16px;">Pedidos y Facturación</h4>
          <small style="color:#64748b; font-size:11.5px;">Carga de pedidos por vendedor y revisión / aprobación en facturación hacia SQL</small>
        </div>

        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <div class="pf-subnav" role="tablist" aria-label="Submódulos de Pedidos y Facturación">
            <button type="button" id="pf-tab-pedidos" class="pf-subbtn ${_pfSubpestanaActiva === 'pedidos' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('pedidos')">
              Pedidos
            </button>
            <button type="button" id="pf-tab-facturacion" class="pf-subbtn ${_pfSubpestanaActiva === 'facturacion' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('facturacion')">
              Facturación
            </button>
          </div>

          <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" onclick="abrirModalNuevoPedido()">
            + Nuevo Pedido
          </button>
        </div>
      </div>

      <div id="pf-msg" class="ok-msg"></div>

      <!-- SUBMENÚ 1: PEDIDOS -->
      <div id="pf-vista-pedidos" style="display:${_pfSubpestanaActiva === 'pedidos' ? 'block' : 'none'};">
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
            <input id="pf-filtro-ped-texto" type="text" placeholder="Ej: PED-001, Bodegón, vendedor..." oninput="renderizarTablaPedidosPf()" />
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
          Pedidos Enviados por Vendedores (Pendientes de Evaluación / Aprobación en Administración)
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

    <!-- MODAL CARGA DE PEDIDO (VENDEDOR) -->
    <div id="pf-modal-pedido-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:860px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 style="margin:0; font-size:17px;">Cargar Nuevo Pedido (Vendedor)</h4>
            <p style="margin:3px 0 0; font-size:12px; color:#64748b;">Selecciona el cliente, agrega los productos y envía el pedido a Facturación para revisión y aprobación.</p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalNuevoPedido()">Cerrar</button>
        </div>

        <form onsubmit="guardarPedidoSql(event)" style="margin-top:12px;">
          <div class="grid">
            <div>
              <label for="pf-ped-cliente">Cliente *</label>
              <select id="pf-ped-cliente" required onchange="alCambiarClientePedidoPf()">
                <option value="">Selecciona un cliente...</option>
              </select>
            </div>
            <div>
              <label for="pf-ped-vendedor">Vendedor *</label>
              <input id="pf-ped-vendedor" type="text" required />
            </div>
            <div>
              <label for="pf-ped-descuento">Descuento General ($)</label>
              <input id="pf-ped-descuento" type="number" step="0.01" min="0" value="0" oninput="recalcularTotalesBorradorPedidoPf()" />
            </div>
          </div>

          <div id="pf-info-cliente-sel" class="pf-box-cliente">
            Selecciona un cliente para ver su RIF, lista de precios, días de visita y crédito.
          </div>

          <div class="grid" style="align-items:end; background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #e2e8f0; margin-bottom:10px;">
            <div style="grid-column: span 2;">
              <label for="pf-sel-producto">Producto *</label>
              <select id="pf-sel-producto" onchange="autocompletarPrecioProductoPedidoPf()">
                <option value="">Selecciona un producto...</option>
              </select>
            </div>
            <div>
              <label for="pf-cant-producto">Cantidad *</label>
              <input id="pf-cant-producto" type="number" step="1" min="1" value="1" />
            </div>
            <div>
              <label for="pf-precio-producto">Precio Unit. ($)</label>
              <input id="pf-precio-producto" type="number" step="0.01" min="0" value="0" />
            </div>
            <div>
              <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" style="width:100%; height:34px;" onclick="agregarItemBorradorPedidoPf()">
                + Agregar Ítem
              </button>
            </div>
          </div>

          <div style="overflow-x:auto;">
            <table class="pf-table">
              <thead>
                <tr>
                  <th>SKU / Producto</th>
                  <th style="text-align:right;">Cant.</th>
                  <th style="text-align:right;">Precio Unit.</th>
                  <th style="text-align:right;">Subtotal</th>
                  <th>Quitar</th>
                </tr>
              </thead>
              <tbody id="pf-tabla-items-pedido">
                <tr><td colspan="5">Agrega al menos un producto al pedido.</td></tr>
              </tbody>
            </table>
          </div>

          <div style="margin-top:10px;">
            <label for="pf-ped-obs">Observaciones del Vendedor</label>
            <input id="pf-ped-obs" type="text" placeholder="Ej: Entregar en horario de la mañana, revisar envases..." />
          </div>

          <div class="pf-totales-box">
            <div style="font-size:12px; color:#475569;">
              <strong>Tasa activa:</strong> <span id="pf-ped-tasa-lbl">--</span> ·
              <strong>Ítems:</strong> <span id="pf-ped-items-lbl">0</span>
            </div>
            <div style="text-align:right;">
              <div style="font-size:12px; color:#475569;">
                Subtotal: <strong id="pf-ped-subtotal-lbl">$0.00</strong> · Desc.: <strong id="pf-ped-desc-lbl">$0.00</strong>
              </div>
              <div style="font-size:15px; font-weight:800; color:#0f172a; margin-top:2px;">
                Total USD: <span id="pf-ped-total-usd-lbl">$0.00</span> · <span id="pf-ped-total-bs-lbl">Bs. 0,00</span>
              </div>
            </div>
          </div>

          <div style="margin-top:14px; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalNuevoPedido()">Cancelar</button>
            <button type="submit" class="btn-accion-admin btn-activar-usr pf-btn-sm">Enviar Pedido a Facturación</button>
          </div>
        </form>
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
  if (!document.getElementById('pf-tabla-pedidos') || !host.contains(document.getElementById('pf-tabla-pedidos'))) {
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

async function _cargarCatalogosYRegistrosPf() {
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
    tbody.innerHTML = '<tr><td colspan="8">No hay pedidos registrados. Haz clic en "+ Nuevo Pedido".</td></tr>';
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
    const vendTxt = p.vendedor || p.creado_por || '—';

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
        <td>${_escaparPf(vendTxt)}</td>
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
    tbody.innerHTML = '<tr><td colspan="7">No hay pedidos pendientes por aprobar en Facturación.</td></tr>';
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

async function abrirModalNuevoPedido() {
  _asegurarMontajePedidosFacturacion();
  await _cargarCatalogosYRegistrosPf();

  const selCli = document.getElementById('pf-ped-cliente');
  const selProd = document.getElementById('pf-sel-producto');
  const inpVend = document.getElementById('pf-ped-vendedor');
  const inpDesc = document.getElementById('pf-ped-descuento');
  const inpObs = document.getElementById('pf-ped-obs');

  if (selCli) {
    selCli.innerHTML = '<option value="">Selecciona un cliente...</option>' +
      _pfCatalogoClientes.map(c => {
        const nom = c.nombre || c.razon_social || `Cliente ${c.id}`;
        const rif = c.rif || c.cedula || '';
        const tipo = c.tipo_cliente || 'normal';
        return `<option value="${_escaparPf(c.id)}">${_escaparPf(nom)}${rif ? ` (${_escaparPf(rif)})` : ''} · Lista: ${_escaparPf(tipo)}</option>`;
      }).join('');
  }

  if (selProd) {
    selProd.innerHTML = '<option value="">Selecciona un producto...</option>' +
      _pfCatalogoProductos.map(p => {
        const sku = _skuProductoPf(p);
        const nom = _nombreProductoPf(p);
        const pNorm = _precioProductoPorTipoPf(p, 'normal');
        return `<option value="${_escaparPf(p.id)}">${sku ? `[${_escaparPf(sku)}] ` : ''}${_escaparPf(nom)} — Base: ${_usdPf(pNorm)}</option>`;
      }).join('');
  }

  if (inpVend) inpVend.value = _usuarioActualPf();
  if (inpDesc) inpDesc.value = '0';
  if (inpObs) inpObs.value = '';
  document.getElementById('pf-cant-producto').value = '1';
  document.getElementById('pf-precio-producto').value = '0';

  _pfItemsBorradorPedido = [];
  alCambiarClientePedidoPf();
  renderizarItemsBorradorPedidoPf();

  const overlay = document.getElementById('pf-modal-pedido-overlay');
  if (overlay) overlay.style.display = 'flex';
}

function cerrarModalNuevoPedido() {
  const overlay = document.getElementById('pf-modal-pedido-overlay');
  if (overlay) overlay.style.display = 'none';
}

function _obtenerClienteSeleccionadoPedidoPf() {
  const cliId = document.getElementById('pf-ped-cliente')?.value || '';
  return _pfCatalogoClientes.find(c => String(c.id) === String(cliId)) || null;
}

function alCambiarClientePedidoPf() {
  const cli = _obtenerClienteSeleccionadoPedidoPf();
  const box = document.getElementById('pf-info-cliente-sel');

  if (!cli) {
    if (box) box.textContent = 'Selecciona un cliente para ver su RIF, lista de precios, días de visita y crédito.';
    autocompletarPrecioProductoPedidoPf();
    return;
  }

  const tipo = String(cli.tipo_cliente || 'normal').toLowerCase();
  const saldo = Number(cli.saldo_pendiente_usd ?? cli.saldo_usd ?? 0);
  const limite = Number(cli.limite_credito_usd ?? 0);
  const diasCred = Number(cli.dias_credito ?? 0);
  const diasVisita = Array.isArray(cli.dias_visita) ? cli.dias_visita.join(', ') : (cli.dias_visita || '—');

  if (box) {
    box.innerHTML = `
      <strong>RIF/CI:</strong> ${_escaparPf(cli.rif || cli.cedula || '—')} ·
      <strong>Lista de Precios:</strong> <strong style="color:#0f172a;">${_escaparPf(tipo.toUpperCase())}</strong> ·
      <strong>Crédito:</strong> ${_usdPf(limite)} (${diasCred} días) ·
      <strong>Saldo actual:</strong> <strong style="color:${saldo > 0 ? '#b45309' : '#15803d'};">${_usdPf(saldo)}</strong> ·
      <strong>Visitas:</strong> ${_escaparPf(diasVisita || '—')}
    `;
  }

  // Ajusta precios de ítems ya agregados si el usuario cambia de cliente
  _pfItemsBorradorPedido = _pfItemsBorradorPedido.map(it => {
    const prod = _pfCatalogoProductos.find(p => String(p.id) === String(it.producto_id));
    const nuevoPrecio = prod ? _precioProductoPorTipoPf(prod, tipo) : it.precio_unitario_usd;
    const subtotal = Number((Number(it.cantidad || 0) * nuevoPrecio).toFixed(2));
    return { ...it, precio_unitario_usd: nuevoPrecio, subtotal_usd: subtotal };
  });

  autocompletarPrecioProductoPedidoPf();
  renderizarItemsBorradorPedidoPf();
}

function autocompletarPrecioProductoPedidoPf() {
  const prodId = document.getElementById('pf-sel-producto')?.value || '';
  const inpPrecio = document.getElementById('pf-precio-producto');
  if (!inpPrecio) return;

  if (!prodId) {
    inpPrecio.value = '0';
    return;
  }

  const prod = _pfCatalogoProductos.find(p => String(p.id) === String(prodId));
  const cli = _obtenerClienteSeleccionadoPedidoPf();
  const tipoCliente = cli?.tipo_cliente || 'normal';
  const precio = prod ? _precioProductoPorTipoPf(prod, tipoCliente) : 0;
  inpPrecio.value = Number(precio || 0).toFixed(2);
}

function agregarItemBorradorPedidoPf() {
  const prodId = document.getElementById('pf-sel-producto')?.value || '';
  const cant = parseInt(document.getElementById('pf-cant-producto')?.value, 10) || 0;
  const precio = parseFloat(document.getElementById('pf-precio-producto')?.value) || 0;

  if (!prodId) {
    alert('Selecciona un producto para agregar.');
    return;
  }
  if (cant <= 0) {
    alert('La cantidad debe ser mayor a 0.');
    return;
  }

  const prod = _pfCatalogoProductos.find(p => String(p.id) === String(prodId));
  if (!prod) return;

  const sku = _skuProductoPf(prod);
  const nombre = _nombreProductoPf(prod);
  const idxExistente = _pfItemsBorradorPedido.findIndex(x => String(x.producto_id) === String(prod.id));

  if (idxExistente >= 0) {
    const nuevaCant = Number(_pfItemsBorradorPedido[idxExistente].cantidad || 0) + cant;
    _pfItemsBorradorPedido[idxExistente].cantidad = nuevaCant;
    _pfItemsBorradorPedido[idxExistente].precio_unitario_usd = Number(precio.toFixed(2));
    _pfItemsBorradorPedido[idxExistente].subtotal_usd = Number((nuevaCant * precio).toFixed(2));
  } else {
    _pfItemsBorradorPedido.push({
      producto_id: prod.id,
      sku,
      nombre,
      cantidad: cant,
      precio_unitario_usd: Number(precio.toFixed(2)),
      subtotal_usd: Number((cant * precio).toFixed(2))
    });
  }

  renderizarItemsBorradorPedidoPf();
}

function quitarItemBorradorPedidoPf(index) {
  _pfItemsBorradorPedido.splice(index, 1);
  renderizarItemsBorradorPedidoPf();
}

function recalcularTotalesBorradorPedidoPf() {
  const tasa = _obtenerTasaActivaPf();
  const desc = Math.max(0, parseFloat(document.getElementById('pf-ped-descuento')?.value) || 0);
  const subtotal = _pfItemsBorradorPedido.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0);
  const totalUsd = Math.max(0, Number((subtotal - desc).toFixed(2)));
  const totalBs = Number((totalUsd * tasa).toFixed(2));
  const cantUnd = _pfItemsBorradorPedido.reduce((acc, it) => acc + Number(it.cantidad || 0), 0);

  const elTasa = document.getElementById('pf-ped-tasa-lbl');
  const elItems = document.getElementById('pf-ped-items-lbl');
  const elSub = document.getElementById('pf-ped-subtotal-lbl');
  const elDesc = document.getElementById('pf-ped-desc-lbl');
  const elUsd = document.getElementById('pf-ped-total-usd-lbl');
  const elBs = document.getElementById('pf-ped-total-bs-lbl');

  if (elTasa) elTasa.textContent = _bsPf(tasa);
  if (elItems) elItems.textContent = `${_pfItemsBorradorPedido.length} (${cantUnd} und.)`;
  if (elSub) elSub.textContent = _usdPf(subtotal);
  if (elDesc) elDesc.textContent = _usdPf(desc);
  if (elUsd) elUsd.textContent = _usdPf(totalUsd);
  if (elBs) elBs.textContent = _bsPf(totalBs);
}

function renderizarItemsBorradorPedidoPf() {
  const tbody = document.getElementById('pf-tabla-items-pedido');
  if (!tbody) return;

  if (_pfItemsBorradorPedido.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">Agrega al menos un producto al pedido.</td></tr>';
    recalcularTotalesBorradorPedidoPf();
    return;
  }

  tbody.innerHTML = _pfItemsBorradorPedido.map((it, i) => `
    <tr>
      <td>
        <strong>${_escaparPf(it.nombre)}</strong>
        ${it.sku ? `<span class="pf-mini">SKU: ${_escaparPf(it.sku)}</span>` : ''}
      </td>
      <td style="text-align:right;">${Number(it.cantidad)}</td>
      <td style="text-align:right;">${_usdPf(it.precio_unitario_usd)}</td>
      <td style="text-align:right; font-weight:700;">${_usdPf(it.subtotal_usd)}</td>
      <td>
        <button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="quitarItemBorradorPedidoPf(${i})">X</button>
      </td>
    </tr>
  `).join('');

  recalcularTotalesBorradorPedidoPf();
}

async function guardarPedidoSql(event) {
  event.preventDefault();

  const cli = _obtenerClienteSeleccionadoPedidoPf();
  if (!cli) {
    alert('Selecciona un cliente.');
    return;
  }
  if (_pfItemsBorradorPedido.length === 0) {
    alert('Agrega al menos un producto al pedido.');
    return;
  }

  const vendedor = (document.getElementById('pf-ped-vendedor')?.value || '').trim() || _usuarioActualPf();
  const usuarioAct = _usuarioActualPf();
  const tasa = _obtenerTasaActivaPf();
  const desc = Math.max(0, parseFloat(document.getElementById('pf-ped-descuento')?.value) || 0);
  const subtotal = Number(_pfItemsBorradorPedido.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totalUsd = Math.max(0, Number((subtotal - desc).toFixed(2)));
  const totalBs = Number((totalUsd * tasa).toFixed(2));
  const obs = (document.getElementById('pf-ped-obs')?.value || '').trim() || null;

  const correlativo = String((_pfPedidosCache?.length || 0) + 1).padStart(4, '0');
  const numeroPedido = `PED-${correlativo}`;
  const ahoraIso = new Date().toISOString();

  const payload = {
    numero_pedido: numeroPedido,
    cliente_id: String(cli.id),
    cliente_rif: cli.rif || cli.cedula || null,
    cliente_nombre: cli.nombre || cli.razon_social || 'Cliente',
    tipo_cliente: String(cli.tipo_cliente || 'normal').toLowerCase(),
    vendedor,
    fecha_pedido: ahoraIso,
    tasa_cambio: tasa,
    subtotal_usd: subtotal,
    descuento_usd: desc,
    total_usd: totalUsd,
    total_bs: totalBs,
    observaciones: obs,
    items: _pfItemsBorradorPedido,
    estado: 'pendiente_facturacion',
    creado_por: usuarioAct,
    fecha_creacion: ahoraIso
  };

  const { error } = await db.from('pedidos').insert(payload);
  if (error) {
    console.error('Error guardando pedido en SQL:', error);
    alert('Error al guardar pedido en SQL: ' + error.message);
    return;
  }

  const msg = document.getElementById('pf-msg');
  if (msg) {
    msg.textContent = `Pedido ${numeroPedido} registrado para ${payload.cliente_nombre} y enviado a Facturación.`;
  }

  cerrarModalNuevoPedido();
  await cargarModuloPedidosFacturacion();
}

async function eliminarPedidoPf(pedidoId) {
  if (!pedidoId) return;
  if (!confirm('¿Eliminar este pedido de SQL?')) return;

  const { error } = await db.from('pedidos').delete().eq('id', pedidoId);
  if (error) {
    alert('No se pudo eliminar el pedido: ' + error.message);
    return;
  }

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = 'Pedido eliminado de SQL.';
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
  _pfItemsEdicionFacturacion = (Array.isArray(ped.items) ? ped.items : []).map(it => ({
    producto_id: it.producto_id ?? null,
    sku: it.sku || '',
    nombre: it.nombre || 'Producto',
    cantidad: Number(it.cantidad || 1),
    precio_unitario_usd: Number(it.precio_unitario_usd || 0),
    subtotal_usd: Number((Number(it.cantidad || 1) * Number(it.precio_unitario_usd || 0)).toFixed(2))
  }));

  document.getElementById('pf-titulo-evaluar').textContent =
    `Evaluación en Facturación · ${ped.numero_pedido || `PED-${ped.id}`}`;
  document.getElementById('pf-subtitulo-evaluar').textContent =
    `Cliente: ${ped.cliente_nombre || '—'} (${ped.cliente_rif || '—'}) · Vendedor: ${ped.vendedor || '—'} · Estado actual: ${ped.estado || 'pendiente_facturacion'}`;

  const cuerpo = document.getElementById('pf-cuerpo-evaluar');
  const descInicial = Number(ped.descuento_usd || 0);
  const obsInicial = ped.observaciones || '';
  const yaFacturado = ['aprobado_facturado', 'facturado', 'aprobado'].includes(String(ped.estado || '').toLowerCase());

  cuerpo.innerHTML = `
    <div class="grid" style="margin-bottom:10px;">
      <div>
        <label for="pf-eval-descuento">Ajustar Descuento ($)</label>
        <input id="pf-eval-descuento" type="number" step="0.01" min="0" value="${descInicial}" oninput="recalcularTotalesEvaluacionPf()" />
      </div>
      <div style="grid-column: span 2;">
        <label for="pf-eval-obs">Nota de Administración / Facturación</label>
        <input id="pf-eval-obs" type="text" value="${_escaparPf(obsInicial)}" placeholder="Observaciones de aprobación o modificación..." />
      </div>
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
        <strong>Tasa del pedido:</strong> ${_bsPf(ped.tasa_cambio || _obtenerTasaActivaPf())}
      </div>
      <div style="text-align:right;">
        <div style="font-size:12px; color:#475569;">
          Subtotal: <strong id="pf-eval-sub-lbl">$0.00</strong> · Desc.: <strong id="pf-eval-desc-lbl">$0.00</strong>
        </div>
        <div style="font-size:15px; font-weight:800; color:#0f172a; margin-top:2px;">
          Total: <span id="pf-eval-usd-lbl">$0.00</span> · <span id="pf-eval-bs-lbl">Bs. 0,00</span>
        </div>
      </div>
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

function renderizarItemsEvaluacionPf() {
  const tbody = document.getElementById('pf-eval-tabla-items');
  if (!tbody) return;

  if (_pfItemsEdicionFacturacion.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">Sin ítems en el pedido.</td></tr>';
    recalcularTotalesEvaluacionPf();
    return;
  }

  tbody.innerHTML = _pfItemsEdicionFacturacion.map((it, idx) => `
    <tr>
      <td>
        <strong>${_escaparPf(it.nombre)}</strong>
        ${it.sku ? `<span class="pf-mini">SKU: ${_escaparPf(it.sku)}</span>` : ''}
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
  `).join('');

  recalcularTotalesEvaluacionPf();
}

function actualizarItemEvaluacionPf(idx, campo, valor) {
  const item = _pfItemsEdicionFacturacion[idx];
  if (!item) return;

  if (campo === 'cantidad') {
    item.cantidad = Math.max(1, parseInt(valor, 10) || 1);
  } else if (campo === 'precio') {
    item.precio_unitario_usd = Math.max(0, parseFloat(valor) || 0);
  }
  item.subtotal_usd = Number((Number(item.cantidad) * Number(item.precio_unitario_usd)).toFixed(2));
  renderizarItemsEvaluacionPf();
}

function quitarItemEvaluacionPf(idx) {
  _pfItemsEdicionFacturacion.splice(idx, 1);
  renderizarItemsEvaluacionPf();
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
  if (elBs) elBs.textContent = _bsPf(totBs);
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

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Pedido ${ped.numero_pedido || ped.id} modificado en SQL.`;

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}

async function rechazarPedidoEvaluacionPf() {
  if (!_pfPedidoEditandoFacturacion) return;
  const ped = _pfPedidoEditandoFacturacion;
  if (!confirm(`¿Marcar el pedido ${ped.numero_pedido || ped.id} como RECHAZADO?`)) return;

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

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Pedido ${ped.numero_pedido || ped.id} marcado como rechazado.`;

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}

async function _emitirFacturaDesdePedidoPf(ped, itemsFinales, descFinal, obsFinal) {
  const aprobador = _usuarioActualPf();
  const tasa = Number(ped.tasa_cambio || _obtenerTasaActivaPf());
  const sub = Number((itemsFinales || []).reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totUsd = Math.max(0, Number((sub - Number(descFinal || 0)).toFixed(2)));
  const totBs = Number((totUsd * tasa).toFixed(2));
  const ahoraIso = new Date().toISOString();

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
    observaciones: obsFinal || ped.observaciones || null,
    items: itemsFinales,
    estado: 'emitida',
    creado_por: aprobador,
    fecha_creacion: ahoraIso
  };

  const { data: facCreada, error: errFac } = await db
    .from('facturas')
    .insert(payloadFac)
    .select()
    .maybeSingle();

  if (errFac) {
    alert('Error al emitir factura en SQL: ' + errFac.message);
    return;
  }

  const { error: errPed } = await db
    .from('pedidos')
    .update({
      estado: 'aprobado_facturado',
      items: itemsFinales,
      descuento_usd: Number(descFinal || 0),
      subtotal_usd: sub,
      total_usd: totUsd,
      total_bs: totBs,
      observaciones: obsFinal || ped.observaciones || null,
      factura_id: facCreada?.id ? String(facCreada.id) : numeroFactura,
      aprobado_por: aprobador,
      fecha_aprobacion: ahoraIso
    })
    .eq('id', ped.id);

  if (errPed) {
    alert('Factura emitida, pero hubo un error actualizando el pedido: ' + errPed.message);
    return;
  }

  // Actualiza saldo pendiente del cliente si la tabla clientes tiene saldo_pendiente_usd
  if (ped.cliente_id && totUsd > 0) {
    try {
      const { data: cliActual } = await db
        .from('clientes')
        .select('id, saldo_pendiente_usd')
        .eq('id', ped.cliente_id)
        .maybeSingle();

      if (cliActual && cliActual.saldo_pendiente_usd !== undefined) {
        const nuevoSaldo = Number((Number(cliActual.saldo_pendiente_usd || 0) + totUsd).toFixed(2));
        await db.from('clientes').update({ saldo_pendiente_usd: nuevoSaldo }).eq('id', cliActual.id);
      }
    } catch (_) {}
  }

  const msg = document.getElementById('pf-msg');
  if (msg) {
    msg.textContent = `Pedido ${ped.numero_pedido || ped.id} aprobado por ${aprobador} · Factura ${numeroFactura} emitida.`;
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

  await _emitirFacturaDesdePedidoPf(
    _pfPedidoEditandoFacturacion,
    _pfItemsEdicionFacturacion,
    desc,
    obs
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
        <strong>Vendedor:</strong> ${_escaparPf(f.vendedor || '—')} · <strong>Tasa:</strong> ${_bsPf(f.tasa_cambio)}
      </div>
      <div style="font-size:15px; font-weight:800; color:#0f172a;">
        Total: ${_usdPf(f.total_usd)} · ${_bsPf(f.total_bs)}
      </div>
    </div>
  `;

  document.getElementById('pf-modal-evaluar-overlay').style.display = 'flex';
}

async function cargarModuloPedidosFacturacion() {
  _asegurarMontajePedidosFacturacion();
  await _cargarCatalogosYRegistrosPf();
  _actualizarKpisPf();
  renderizarTablaPedidosPf();
  renderizarColaFacturacionPf();
  renderizarFacturasEmitidasPf();
}
