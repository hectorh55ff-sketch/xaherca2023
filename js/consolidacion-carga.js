// js/consolidacion-carga.js

let _ccFacturasSinTransporte = [];
let _ccHistorialConsolidaciones = [];
let _ccCatalogoProductos = [];
let _ccCatalogoClientes = [];
let _ccSeleccionIds = new Set();
let _ccConsolidacionActivaModal = null;

function _ccDb() {
  if (typeof _clienteDbPf === 'function') {
    const c = _clienteDbPf();
    if (c) return c;
  }
  try {
    if (typeof db !== 'undefined' && db && typeof db.from === 'function') return db;
  } catch (_) {}
  if (window.db && typeof window.db.from === 'function') return window.db;
  if (window.supabaseClient && typeof window.supabaseClient.from === 'function') return window.supabaseClient;
  if (window.supabase && typeof window.supabase.from === 'function') return window.supabase;
  return null;
}

function _ccNum(val, def = 0) {
  if (typeof _parsearNumeroPf === 'function') return _parsearNumeroPf(val, def);
  const n = Number(String(val ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : def;
}

function _ccEsc(val) {
  if (typeof _escaparPf === 'function') return _escaparPf(val);
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _ccJsStr(val) {
  if (typeof _escaparJsStrPf === 'function') return _escaparJsStrPf(val);
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '&#39;')
    .replace(/"/g, '&quot;');
}

function _ccUsd(val) {
  if (typeof _usdPf === 'function') return _usdPf(val);
  return '$' + _ccNum(val, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _ccBs(val, dec = 2) {
  if (typeof _bsPf === 'function') return _bsPf(val, dec);
  return 'Bs. ' + _ccNum(val, 0).toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function _ccFechaHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function _ccUsuario() {
  if (typeof _usuarioActualPf === 'function') return _usuarioActualPf();
  return 'Administrador';
}

function _ccCodigoCons(cons) {
  return String(cons?.codigo || cons?.codigo_consolidacion || `COL-${cons?.id || ''}`).trim();
}

function _ccItemsFactura(fac) {
  if (Array.isArray(fac?.items)) return fac.items;
  if (typeof fac?.items === 'string') {
    try {
      const p = JSON.parse(fac.items);
      return Array.isArray(p) ? p : [];
    } catch (_) {
      return [];
    }
  }
  return [];
}

function _ccFactorEmpaqueItem(it) {
  const deItem = _ccNum(it?.unidades_por_empaque, 0);
  if (deItem > 1) return Math.round(deItem);
  const prod = _ccCatalogoProductos.find(p => String(p.id) === String(it?.producto_id));
  if (prod && typeof _unidadesPorEmpaqueProductoPf === 'function') {
    const f = _unidadesPorEmpaqueProductoPf(prod);
    if (f > 1) return Math.round(f);
  }
  return 1;
}

function _ccDesgloseCantidadesItem(it) {
  const cant = Math.max(0, _ccNum(it?.cantidad, 0));
  const modo = it?.modo_venta === 'unidad' ? 'unidad' : 'bulto';
  const factor = _ccFactorEmpaqueItem(it);

  let unidadesTotales = 0;
  if (it?.unidades_totales !== undefined && it?.unidades_totales !== null && it?.unidades_totales !== '') {
    unidadesTotales = Math.max(0, _ccNum(it.unidades_totales, 0));
  } else {
    unidadesTotales = modo === 'bulto' ? cant * factor : cant;
  }

  let bultos = 0;
  let unidadesSueltas = 0;

  if (factor > 1) {
    if (modo === 'bulto') {
      bultos = cant;
      unidadesSueltas = Math.max(0, unidadesTotales - (bultos * factor));
    } else {
      bultos = Math.floor(unidadesTotales / factor);
      unidadesSueltas = unidadesTotales - (bultos * factor);
    }
  } else {
    bultos = 0;
    unidadesSueltas = unidadesTotales;
  }

  return { bultos, unidadesSueltas, unidadesTotales, factor };
}

function _ccCasillerosFactura(fac) {
  if (fac?.casilleros_despacho !== undefined && fac?.casilleros_despacho !== null && fac?.casilleros_despacho !== '') {
    return Math.max(0, Math.round(_ccNum(fac.casilleros_despacho, 0)));
  }
  const items = _ccItemsFactura(fac);
  let total = 0;
  for (const it of items) {
    if (typeof _calcularCasillerosItemPf === 'function') {
      total += _calcularCasillerosItemPf(it);
    } else {
      total += Math.max(0, Math.round(_ccNum(it?.casilleros_total, 0)));
    }
  }
  return total;
}

function _ccCalcularResumenCarga(facturas) {
  const lista = Array.isArray(facturas) ? facturas : [];
  const clientesSet = new Set();
  const mapaSku = new Map();

  let totalBultos = 0;
  let totalUnidades = 0;
  let totalCasilleros = 0;
  let totalUsd = 0;
  let totalBs = 0;

  for (const fac of lista) {
    const cliKey = fac.cliente_id != null && String(fac.cliente_id).trim() !== ''
      ? `id:${fac.cliente_id}`
      : `nom:${String(fac.cliente_nombre || '').trim().toLowerCase()}`;
    if (cliKey !== 'nom:') clientesSet.add(cliKey);

    totalUsd += _ccNum(fac.total_usd, 0);
    totalBs += _ccNum(fac.total_bs, 0);
    totalCasilleros += _ccCasillerosFactura(fac);

    const items = _ccItemsFactura(fac);
    for (const it of items) {
      const sku = String(it?.sku || it?.codigo_sku || it?.producto_id || 'SKU').trim();
      const nombre = String(it?.nombre || it?.descripcion || sku).trim();
      const { bultos, unidadesSueltas, unidadesTotales, factor } = _ccDesgloseCantidadesItem(it);

      totalBultos += bultos;
      totalUnidades += unidadesTotales;

      const key = `${sku}__${nombre}`;
      const actual = mapaSku.get(key) || {
        sku,
        nombre,
        factor_empaque: factor,
        bultos: 0,
        unidades_sueltas: 0,
        unidades_totales: 0
      };
      actual.bultos += bultos;
      actual.unidades_sueltas += unidadesSueltas;
      actual.unidades_totales += unidadesTotales;
      if (factor > actual.factor_empaque) actual.factor_empaque = factor;
      mapaSku.set(key, actual);
    }
  }

  const resumenSku = Array.from(mapaSku.values()).sort((a, b) => a.sku.localeCompare(b.sku, 'es'));

  return {
    totalFacturas: lista.length,
    totalClientes: clientesSet.size,
    totalBultos: Number(totalBultos.toFixed(2)),
    totalUnidades: Number(totalUnidades.toFixed(2)),
    totalCasilleros: Math.round(totalCasilleros),
    totalUsd: Number(totalUsd.toFixed(4)),
    totalBs: Number(totalBs.toFixed(4)),
    resumenSku
  };
}

function _ccSiguienteCodigoColidad() {
  let maxNum = 0;
  for (const c of _ccHistorialConsolidaciones) {
    const cod = String(c?.codigo || c?.codigo_consolidacion || '').toUpperCase();
    const m = cod.match(/COLIDAD[-_]?(\d+)/i);
    if (m && m[1]) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const siguiente = maxNum + 1;
  return `COLIDAD${String(siguiente).padStart(4, '0')}`;
}

function obtenerPlantillaConsolidacionCarga() {
  return `
    <style>
      .cc-shell, .cc-shell * { box-sizing:border-box; }
      .cc-shell { background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:16px 18px; }
      .cc-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:14px; }
      .cc-grid { display:grid; grid-template-columns:minmax(310px, 1fr) minmax(380px, 1.35fr); gap:16px; align-items:start; }
      @media (max-width: 980px) { .cc-grid { grid-template-columns:1fr; } }
      .cc-panel { background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px; }
      .cc-flete-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; }
      @media (max-width: 560px) { .cc-flete-grid { grid-template-columns:1fr; } }
      .cc-flete-grid label { font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:3px; }
      .cc-flete-grid input { width:100%; padding:7px 9px; font-size:12.5px; border:1px solid #cbd5e1; border-radius:7px; }
      .cc-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:8px; margin-top:12px; }
      .cc-kpi { background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:9px 10px; }
      .cc-kpi-lbl { font-size:10.5px; color:#64748b; display:block; }
      .cc-kpi-val { font-size:15px; font-weight:800; color:#0f172a; margin-top:2px; display:block; }
      .cc-toolbar { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
      .cc-table-wrap { overflow-x:auto; border:1px solid #e2e8f0; border-radius:8px; }
      .cc-table { width:100%; border-collapse:collapse; font-size:12px; min-width:580px; }
      .cc-table th { background:#f8fafc; padding:7px 8px; text-align:left; font-size:11px; color:#475569; border-bottom:1px solid #e2e8f0; white-space:nowrap; }
      .cc-table td { padding:7px 8px; border-bottom:1px solid #f1f5f9; vertical-align:middle; }
      .cc-mini { display:block; font-size:10.5px; color:#64748b; margin-top:2px; }
      .cc-btn-emitir { width:100%; margin-top:12px; padding:11px 16px; border:none; border-radius:8px; background:#15803d; color:#ffffff; font-size:14px; font-weight:800; cursor:pointer; }
      .cc-btn-emitir:hover { background:#166534; }
      .cc-modal-bg { display:none; position:fixed; inset:0; background:rgba(15,23,42,0.58); z-index:9999; justify-content:center; align-items:center; padding:14px; overflow-y:auto; }
      .cc-modal-box { background:#ffffff; border-radius:12px; width:100%; max-width:860px; max-height:92vh; overflow-y:auto; padding:18px; box-shadow:0 22px 45px rgba(0,0,0,0.28); }
      .cc-doc-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; border-bottom:2px solid #0f172a; padding-bottom:10px; margin-bottom:12px; }
      .cc-doc-meta { display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:8px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; margin-bottom:12px; font-size:12px; }
      @media print {
        body * { visibility:hidden !important; }
        #cc-doc-printable, #cc-doc-printable * { visibility:visible !important; }
        #cc-doc-printable { position:fixed !important; left:0 !important; top:0 !important; width:100% !important; max-width:100% !important; max-height:none !important; overflow:visible !important; box-shadow:none !important; border:none !important; padding:10px !important; }
        .cc-no-print { display:none !important; }
      }
    </style>

    <div class="cc-shell">
      <div class="cc-head">
        <div>
          <h4 style="margin:0; font-size:17px; color:#0f172a;">Consolidación de Carga y Asignación de Transporte</h4>
          <small style="color:#64748b; font-size:12px;">
            Selecciona facturas sin transporte, asigna flete y emite el documento <strong>COLIDADxxxx</strong> con resumen por SKU.
          </small>
        </div>
        <div style="font-size:12px; color:#334155;">
          Próximo correlativo: <strong id="cc-prox-codigo" style="color:#1d4ed8;">${_ccEsc(_ccSiguienteCodigoColidad())}</strong>
        </div>
      </div>

      <div id="cc-msg" class="ok-msg"></div>

      <div class="cc-grid">
        <!-- PANEL IZQUIERDO: DATOS DEL FLETE Y RESUMEN -->
        <div class="cc-panel">
          <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:10px;">
            1. Datos del Flete / Transporte
          </div>

          <datalist id="cc-dl-transportes"></datalist>
          <datalist id="cc-dl-camiones"></datalist>
          <datalist id="cc-dl-choferes"></datalist>
          <datalist id="cc-dl-rutas"></datalist>

          <div class="cc-flete-grid">
            <div>
              <label for="cc-transporte">Transporte / Línea *</label>
              <input id="cc-transporte" type="text" list="cc-dl-transportes" placeholder="Ej: Transporte El Lago" />
            </div>
            <div>
              <label for="cc-camion">Camión / Unidad *</label>
              <input id="cc-camion" type="text" list="cc-dl-camiones" placeholder="Ej: NPR Blanco · Placa 123ABC" />
            </div>
            <div>
              <label for="cc-chofer">Chofer *</label>
              <input id="cc-chofer" type="text" list="cc-dl-choferes" placeholder="Nombre del chofer" />
            </div>
            <div>
              <label for="cc-ruta">Ruta / Zona *</label>
              <input id="cc-ruta" type="text" list="cc-dl-rutas" placeholder="Ej: Costa Oriental / Ciruma" />
            </div>
          </div>

          <div style="margin-top:10px;">
            <label for="cc-obs" style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:3px;">Observaciones de Carga</label>
            <input id="cc-obs" type="text" placeholder="Ej: Recoger envases vacíos, salida 7:00 AM..." style="width:100%; padding:7px 9px; font-size:12.5px; border:1px solid #cbd5e1; border-radius:7px;" />
          </div>

          <div class="cc-kpis">
            <div class="cc-kpi">
              <span class="cc-kpi-lbl">Total Facturas</span>
              <span id="cc-res-facturas" class="cc-kpi-val">0</span>
            </div>
            <div class="cc-kpi">
              <span class="cc-kpi-lbl">Total Clientes</span>
              <span id="cc-res-clientes" class="cc-kpi-val">0</span>
            </div>
            <div class="cc-kpi">
              <span class="cc-kpi-lbl">Total Bultos</span>
              <span id="cc-res-bultos" class="cc-kpi-val" style="color:#1d4ed8;">0</span>
            </div>
            <div class="cc-kpi">
              <span class="cc-kpi-lbl">Total Unidades</span>
              <span id="cc-res-unidades" class="cc-kpi-val" style="color:#0f766e;">0</span>
            </div>
          </div>

          <div style="margin-top:12px;">
            <div style="font-size:11px; font-weight:800; color:#475569; text-transform:uppercase; margin-bottom:6px;">
              Desglose por SKU en la Carga Seleccionada
            </div>
            <div class="cc-table-wrap">
              <table class="cc-table" style="min-width:360px;">
                <thead>
                  <tr>
                    <th>SKU / Producto</th>
                    <th style="text-align:right;">Bultos</th>
                    <th style="text-align:right;">Und. Sueltas</th>
                    <th style="text-align:right;">Total Und.</th>
                  </tr>
                </thead>
                <tbody id="cc-resumen-sku-tbody">
                  <tr><td colspan="4" class="cc-mini">Selecciona una o más facturas para ver el resumen por SKU.</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div style="margin-top:10px; padding:9px 11px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px;">
            <span id="cc-res-casilleros">Casilleros en carga: <strong>0</strong></span>
            <strong id="cc-res-montos">$0.00 · Bs. 0,00</strong>
          </div>

          <button type="button" class="cc-btn-emitir" onclick="emitirConsolidacionCarga()">
            Generar Consolidación COLIDAD
          </button>
        </div>

        <!-- PANEL DERECHO: FACTURAS SIN TRANSPORTE -->
        <div class="cc-panel">
          <div class="cc-toolbar">
            <div>
              <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase;">
                2. Facturas Sin Transporte
              </div>
              <small id="cc-conteo-sin-transporte" style="color:#64748b; font-size:11.5px;">0 disponibles</small>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="seleccionarTodasFacturasFiltradasCc(true)">
                Marcar visibles
              </button>
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="seleccionarTodasFacturasFiltradasCc(false)">
                Limpiar selección
              </button>
            </div>
          </div>

          <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
            <input id="cc-buscar-fac" type="text" placeholder="Buscar por N° factura, cliente o zona..." oninput="renderizarFacturasSinTransporteCc()" style="flex:1 1 200px; padding:6px 9px; font-size:12.5px; border:1px solid #cbd5e1; border-radius:7px;" />
            <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" onclick="cargarConsolidacionCarga()">
              Actualizar
            </button>
          </div>

          <div class="cc-table-wrap">
            <table class="cc-table">
              <thead>
                <tr>
                  <th style="width:34px; text-align:center;">Sel.</th>
                  <th>N° Factura / Fecha</th>
                  <th>Cliente</th>
                  <th style="text-align:right;">Bultos / Und.</th>
                  <th style="text-align:right;">Total</th>
                </tr>
              </thead>
              <tbody id="cc-tabla-facturas-sin-transporte">
                <tr><td colspan="5">Cargando facturas sin transporte...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- HISTORIAL DE CONSOLIDACIONES EMITIDAS -->
      <div style="margin-top:20px; padding-top:14px; border-top:1px solid #e2e8f0;">
        <div style="font-size:13px; font-weight:800; color:#0f172a; margin-bottom:8px;">
          Consolidaciones Emitidas (COLIDAD)
        </div>
        <div class="cc-table-wrap">
          <table class="cc-table">
            <thead>
              <tr>
                <th>Código / Fecha</th>
                <th>Transporte / Camión</th>
                <th>Chofer / Ruta</th>
                <th style="text-align:right;">Facturas / Clientes</th>
                <th style="text-align:right;">Bultos / Und.</th>
                <th style="text-align:right;">Total USD</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="cc-tabla-historial">
              <tr><td colspan="8">Cargando historial de consolidaciones...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- MODAL DOCUMENTO COLIDADXXXX -->
    <div id="cc-modal-doc-overlay" class="cc-modal-bg">
      <div id="cc-doc-printable" class="cc-modal-box">
        <div class="cc-no-print" style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
          <span style="font-size:12px; font-weight:700; color:#475569;">Documento de Consolidación de Carga</span>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" onclick="window.print()">
              Imprimir / Guardar PDF
            </button>
            <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarDocumentoColidadCc()">
              Cerrar
            </button>
          </div>
        </div>

        <div id="cc-doc-contenido"></div>
      </div>
    </div>
  `;
}

function _poblarDatalistsFleteCc() {
  const fill = (id, valores) => {
    const el = document.getElementById(id);
    if (!el) return;
    const unicos = Array.from(new Set(valores.map(v => String(v || '').trim()).filter(Boolean)));
    el.innerHTML = unicos.map(v => `<option value="${_ccEsc(v)}"></option>`).join('');
  };

  fill('cc-dl-transportes', _ccHistorialConsolidaciones.map(c => c.transporte));
  fill('cc-dl-camiones', _ccHistorialConsolidaciones.map(c => c.camion));
  fill('cc-dl-choferes', _ccHistorialConsolidaciones.map(c => c.chofer));
  fill('cc-dl-rutas', _ccHistorialConsolidaciones.map(c => c.ruta));
}

function _facturasFiltradasSinTransporteCc() {
  const q = (document.getElementById('cc-buscar-fac')?.value || '').trim().toLowerCase();
  return _ccFacturasSinTransporte.filter(fac => {
    const estFac = String(fac.estado || 'emitida').toLowerCase();
    if (estFac === 'anulada') return false;

    const estTrans = String(fac.estado_transporte || '').toLowerCase();
    if (estTrans === 'asignado' || estTrans === 'en_transporte' || estTrans === 'despachada') {
      return false;
    }
    if (fac.consolidacion_id != null && String(fac.consolidacion_id).trim() !== '') {
      return false;
    }

    if (!q) return true;
    const nro = String(fac.numero_factura || fac.id || '').toLowerCase();
    const cli = String(fac.cliente_nombre || '').toLowerCase();
    const zona = String(fac.ruta || fac.zona || '').toLowerCase();
    return nro.includes(q) || cli.includes(q) || zona.includes(q);
  });
}

function toggleSeleccionFacturaCc(facturaId, checked) {
  const key = String(facturaId);
  if (checked) {
    _ccSeleccionIds.add(key);
  } else {
    _ccSeleccionIds.delete(key);
  }
  renderizarResumenCargaSeleccionadaCc();
}

function seleccionarTodasFacturasFiltradasCc(marcar) {
  const visibles = _facturasFiltradasSinTransporteCc();
  for (const f of visibles) {
    const key = String(f.id);
    if (marcar) _ccSeleccionIds.add(key);
    else _ccSeleccionIds.delete(key);
  }
  renderizarFacturasSinTransporteCc();
  renderizarResumenCargaSeleccionadaCc();
}

function renderizarFacturasSinTransporteCc() {
  const tbody = document.getElementById('cc-tabla-facturas-sin-transporte');
  const conteoEl = document.getElementById('cc-conteo-sin-transporte');
  if (!tbody) return;

  const visibles = _facturasFiltradasSinTransporteCc();
  if (conteoEl) {
    conteoEl.textContent = `${visibles.length} factura(s) disponible(s) · ${_ccSeleccionIds.size} seleccionada(s)`;
  }

  if (visibles.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No hay facturas sin transporte pendientes por asignar.</td></tr>';
    return;
  }

  tbody.innerHTML = visibles.map(fac => {
    const idStr = String(fac.id);
    const idJs = _ccJsStr(fac.id);
    const checked = _ccSeleccionIds.has(idStr) ? 'checked' : '';
    const nro = fac.numero_factura || `FAC-${fac.id}`;
    const fecha = _ccFechaHora(fac.fecha_emision || fac.fecha_creacion || fac.created_at);
    const items = _ccItemsFactura(fac);

    let bultos = 0;
    let unds = 0;
    for (const it of items) {
      const d = _ccDesgloseCantidadesItem(it);
      bultos += d.bultos;
      unds += d.unidadesTotales;
    }

    const resCant = bultos > 0
      ? `${bultos} bto (${unds} und.)`
      : `${unds} und.`;

    return `
      <tr>
        <td style="text-align:center;">
          <input type="checkbox" ${checked} onchange="toggleSeleccionFacturaCc('${idJs}', this.checked)" />
        </td>
        <td><strong>${_ccEsc(nro)}</strong><span class="cc-mini">${_ccEsc(fecha)}</span></td>
        <td><strong>${_ccEsc(fac.cliente_nombre || 'Cliente')}</strong></td>
        <td style="text-align:right;"><strong>${_ccEsc(resCant)}</strong></td>
        <td style="text-align:right;"><strong>${_ccUsd(fac.total_usd)}</strong><span class="cc-mini">${_ccBs(fac.total_bs, 2)}</span></td>
      </tr>
    `;
  }).join('');
}

function renderizarResumenCargaSeleccionadaCc() {
  const seleccionadas = _ccFacturasSinTransporte.filter(f => _ccSeleccionIds.has(String(f.id)));
  const res = _ccCalcularResumenCarga(seleccionadas);

  const elFac = document.getElementById('cc-res-facturas');
  const elCli = document.getElementById('cc-res-clientes');
  const elBul = document.getElementById('cc-res-bultos');
  const elUnd = document.getElementById('cc-res-unidades');
  const elCas = document.getElementById('cc-res-casilleros');
  const elMon = document.getElementById('cc-res-montos');
  const tbodySku = document.getElementById('cc-resumen-sku-tbody');
  const conteoEl = document.getElementById('cc-conteo-sin-transporte');

  if (elFac) elFac.textContent = String(res.totalFacturas);
  if (elCli) elCli.textContent = String(res.totalClientes);
  if (elBul) elBul.textContent = String(res.totalBultos);
  if (elUnd) elUnd.textContent = String(res.totalUnidades);
  if (elCas) elCas.innerHTML = `Casilleros en carga: <strong>${res.totalCasilleros}</strong>`;
  if (elMon) elMon.textContent = `${_ccUsd(res.totalUsd)} · ${_ccBs(res.totalBs, 2)}`;

  if (conteoEl) {
    const visibles = _facturasFiltradasSinTransporteCc().length;
    conteoEl.textContent = `${visibles} factura(s) disponible(s) · ${res.totalFacturas} seleccionada(s)`;
  }

  if (tbodySku) {
    if (res.resumenSku.length === 0) {
      tbodySku.innerHTML = '<tr><td colspan="4" class="cc-mini">Selecciona una o más facturas para ver el resumen por SKU.</td></tr>';
    } else {
      tbodySku.innerHTML = res.resumenSku.map(s => `
        <tr>
          <td><strong>${_ccEsc(s.sku)}</strong><span class="cc-mini">${_ccEsc(s.nombre)}</span></td>
          <td style="text-align:right;"><strong>${s.bultos}</strong></td>
          <td style="text-align:right;">${s.unidades_sueltas}</td>
          <td style="text-align:right;"><strong>${s.unidades_totales}</strong></td>
        </tr>
      `).join('');
    }
  }
}

async function emitirConsolidacionCarga() {
  const transporte = (document.getElementById('cc-transporte')?.value || '').trim();
  const camion = (document.getElementById('cc-camion')?.value || '').trim();
  const chofer = (document.getElementById('cc-chofer')?.value || '').trim();
  const ruta = (document.getElementById('cc-ruta')?.value || '').trim();
  const obs = (document.getElementById('cc-obs')?.value || '').trim();

  if (!transporte || !camion || !chofer || !ruta) {
    alert('Completa Transporte, Camión, Chofer y Ruta antes de generar la consolidación.');
    return;
  }

  const facturasSel = _ccFacturasSinTransporte.filter(f => _ccSeleccionIds.has(String(f.id)));
  if (facturasSel.length === 0) {
    alert('Selecciona al menos una factura sin transporte para asignar al flete.');
    return;
  }

  const dbCliente = _ccDb();
  if (!dbCliente) {
    alert('No hay conexión activa con la base de datos.');
    return;
  }

  const codigo = _ccSiguienteCodigoColidad();
  const res = _ccCalcularResumenCarga(facturasSel);
  const usuario = _ccUsuario();
  const ahoraIso = new Date().toISOString();

  const payloadCons = {
    codigo,
    codigo_consolidacion: codigo,
    fecha_creacion: ahoraIso,
    transporte,
    camion,
    chofer,
    ruta,
    observaciones: obs || null,
    total_facturas: res.totalFacturas,
    total_clientes: res.totalClientes,
    total_bultos: res.totalBultos,
    total_unidades: res.totalUnidades,
    total_casilleros: res.totalCasilleros,
    total_usd: res.totalUsd,
    total_bs: res.totalBs,
    resumen_sku: res.resumenSku,
    creado_por: usuario,
    estado: 'emitida'
  };

  let creada = null;
  const { data: insData, error: insErr } = await dbCliente
    .from('consolidaciones_carga')
    .insert(payloadCons)
    .select('*')
    .single();

  if (insErr) {
    alert('Error guardando consolidación en SQL: ' + insErr.message);
    return;
  }
  creada = insData;

  const filasPivote = facturasSel.map(f => ({
    consolidacion_id: creada.id,
    codigo_consolidacion: codigo,
    factura_id: f.id,
    numero_factura: f.numero_factura || `FAC-${f.id}`,
    cliente_id: f.cliente_id ?? null,
    cliente_nombre: f.cliente_nombre || 'Cliente',
    total_usd: _ccNum(f.total_usd, 0),
    total_bs: _ccNum(f.total_bs, 0),
    casilleros: _ccCasillerosFactura(f)
  }));

  await dbCliente.from('consolidacion_facturas').insert(filasPivote);

  for (const f of facturasSel) {
    await dbCliente
      .from('facturas')
      .update({
        consolidacion_id: creada.id,
        codigo_consolidacion: codigo,
        estado_transporte: 'asignado'
      })
      .eq('id', f.id);
  }

  _ccSeleccionIds.clear();
  const obsEl = document.getElementById('cc-obs');
  if (obsEl) obsEl.value = '';

  const msgEl = document.getElementById('cc-msg');
  if (msgEl) {
    msgEl.textContent = `Documento ${codigo} generado (${res.totalFacturas} facturas, ${res.totalClientes} clientes).`;
  }

  await cargarConsolidacionCarga();

  const consGuardada = _ccHistorialConsolidaciones.find(c => String(c.id) === String(creada.id)) || creada;
  abrirDocumentoColidadCc(consGuardada.id, facturasSel);
}

function _renderHtmlDocumentoColidadCc(cons, facturasAsociadas) {
  const codigo = _ccCodigoCons(cons);
  const resumenSku = Array.isArray(cons.resumen_sku) && cons.resumen_sku.length > 0
    ? cons.resumen_sku
    : _ccCalcularResumenCarga(facturasAsociadas).resumenSku;

  const totalFacturas = _ccNum(cons.total_facturas, facturasAsociadas.length);
  const totalClientes = _ccNum(cons.total_clientes, 0);
  const totalBultos = _ccNum(cons.total_bultos, 0);
  const totalUnidades = _ccNum(cons.total_unidades, 0);
  const totalCasilleros = _ccNum(cons.total_casilleros, 0);
  const totalUsd = _ccNum(cons.total_usd, 0);
  const totalBs = _ccNum(cons.total_bs, 0);

  return `
    <div class="cc-doc-head">
      <div>
        <div style="font-size:11px; font-weight:800; color:#475569; text-transform:uppercase;">CONTROL DE DESPACHO Y CARGA</div>
        <h3 style="margin:2px 0 0; font-size:21px; color:#0f172a;">Documento ${_ccEsc(codigo)}</h3>
      </div>
      <div style="text-align:right; font-size:12px;">
        <div><strong>Fecha:</strong> ${_ccEsc(_ccFechaHora(cons.fecha_creacion))}</div>
        <div><strong>Emitido por:</strong> ${_ccEsc(cons.creado_por || '—')}</div>
      </div>
    </div>

    <div class="cc-doc-meta">
      <div><strong>Transporte:</strong> ${_ccEsc(cons.transporte)}</div>
      <div><strong>Camión:</strong> ${_ccEsc(cons.camion)}</div>
      <div><strong>Chofer:</strong> ${_ccEsc(cons.chofer)}</div>
      <div><strong>Ruta:</strong> ${_ccEsc(cons.ruta)}</div>
      <div><strong>Total Facturas:</strong> ${totalFacturas}</div>
      <div><strong>Total Clientes:</strong> ${totalClientes}</div>
      <div><strong>Total Bultos:</strong> ${totalBultos}</div>
      <div><strong>Total Unidades:</strong> ${totalUnidades}</div>
    </div>

    ${cons.observaciones ? `<div style="font-size:12px; margin-bottom:12px; color:#334155;"><strong>Observaciones:</strong> ${_ccEsc(cons.observaciones)}</div>` : ''}

    <div style="font-size:12.5px; font-weight:800; color:#0f172a; margin-bottom:6px;">
      Resumen de Carga por SKU (Bultos y Unidades)
    </div>
    <div class="cc-table-wrap" style="margin-bottom:14px;">
      <table class="cc-table" style="min-width:460px;">
        <thead>
          <tr>
            <th>SKU</th>
            <th>Producto</th>
            <th style="text-align:right;">Total Bultos</th>
            <th style="text-align:right;">Und. Sueltas</th>
            <th style="text-align:right;">Total Unidades</th>
          </tr>
        </thead>
        <tbody>
          ${resumenSku.map(s => `
            <tr>
              <td><strong>${_ccEsc(s.sku)}</strong></td>
              <td>${_ccEsc(s.nombre)}</td>
              <td style="text-align:right;"><strong>${_ccNum(s.bultos, 0)}</strong></td>
              <td style="text-align:right;">${_ccNum(s.unidades_sueltas, 0)}</td>
              <td style="text-align:right;"><strong>${_ccNum(s.unidades_totales, 0)}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div style="font-size:12.5px; font-weight:800; color:#0f172a; margin-bottom:6px;">
      Facturas Incluidas en ${_ccEsc(codigo)}
    </div>
    <div class="cc-table-wrap">
      <table class="cc-table" style="min-width:460px;">
        <thead>
          <tr>
            <th>N° Factura</th>
            <th>Cliente</th>
            <th style="text-align:right;">Casilleros</th>
            <th style="text-align:right;">Monto USD</th>
            <th style="text-align:right;">Monto Bs.</th>
          </tr>
        </thead>
        <tbody>
          ${facturasAsociadas.map(f => `
            <tr>
              <td><strong>${_ccEsc(f.numero_factura || `FAC-${f.factura_id || f.id}`)}</strong></td>
              <td>${_ccEsc(f.cliente_nombre || 'Cliente')}</td>
              <td style="text-align:right;">${_ccNum(f.casilleros ?? _ccCasillerosFactura(f), 0)}</td>
              <td style="text-align:right;"><strong>${_ccUsd(f.total_usd)}</strong></td>
              <td style="text-align:right;">${_ccBs(f.total_bs, 2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div style="margin-top:12px; padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:12.5px;">
      <span><strong>Facturas:</strong> ${totalFacturas} · <strong>Clientes:</strong> ${totalClientes} · <strong>Casilleros:</strong> ${totalCasilleros}</span>
      <strong>Total Carga: ${_ccUsd(totalUsd)} · ${_ccBs(totalBs, 2)}</strong>
    </div>
  `;
}

async function abrirDocumentoColidadCc(consolidacionId, facturasPreCargadas = null) {
  const cons = _ccHistorialConsolidaciones.find(c => String(c.id) === String(consolidacionId));
  if (!cons) return;
  _ccConsolidacionActivaModal = cons;

  let facturasAsoc = Array.isArray(facturasPreCargadas) ? facturasPreCargadas : [];
  if (facturasAsoc.length === 0) {
    const dbCliente = _ccDb();
    if (dbCliente) {
      const { data } = await dbCliente
        .from('consolidacion_facturas')
        .select('*')
        .eq('consolidacion_id', cons.id);
      if (Array.isArray(data) && data.length > 0) {
        facturasAsoc = data;
      }
    }
  }

  const cont = document.getElementById('cc-doc-contenido');
  const overlay = document.getElementById('cc-modal-doc-overlay');
  if (cont) cont.innerHTML = _renderHtmlDocumentoColidadCc(cons, facturasAsoc);
  if (overlay) overlay.style.display = 'flex';
}

function cerrarDocumentoColidadCc() {
  const overlay = document.getElementById('cc-modal-doc-overlay');
  if (overlay) overlay.style.display = 'none';
  _ccConsolidacionActivaModal = null;
}

async function anularConsolidacionCc(consolidacionId) {
  const cons = _ccHistorialConsolidaciones.find(c => String(c.id) === String(consolidacionId));
  if (!cons) return;
  const codigo = _ccCodigoCons(cons);
  if (!confirm(`¿Anular la consolidación ${codigo}? Las facturas volverán a aparecer como Sin transporte.`)) {
    return;
  }

  const dbCliente = _ccDb();
  if (!dbCliente) return;

  await dbCliente
    .from('facturas')
    .update({
      consolidacion_id: null,
      codigo_consolidacion: null,
      estado_transporte: 'sin_transporte'
    })
    .eq('consolidacion_id', cons.id);

  await dbCliente
    .from('consolidaciones_carga')
    .update({ estado: 'anulada' })
    .eq('id', cons.id);

  await cargarConsolidacionCarga();
}

function renderizarHistorialConsolidacionesCc() {
  const tbody = document.getElementById('cc-tabla-historial');
  if (!tbody) return;

  if (_ccHistorialConsolidaciones.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">Aún no se han emitido consolidaciones COLIDAD.</td></tr>';
    return;
  }

  tbody.innerHTML = _ccHistorialConsolidaciones.map(c => {
    const idJs = _ccJsStr(c.id);
    const codigo = _ccCodigoCons(c);
    const est = String(c.estado || 'emitida').toLowerCase();
    const badge = est === 'anulada'
      ? '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Anulada</span>'
      : '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Emitida</span>';

    return `
      <tr>
        <td><strong>${_ccEsc(codigo)}</strong><span class="cc-mini">${_ccEsc(_ccFechaHora(c.fecha_creacion))}</span></td>
        <td><strong>${_ccEsc(c.transporte)}</strong><span class="cc-mini">${_ccEsc(c.camion)}</span></td>
        <td><strong>${_ccEsc(c.chofer)}</strong><span class="cc-mini">${_ccEsc(c.ruta)}</span></td>
        <td style="text-align:right;"><strong>${_ccNum(c.total_facturas, 0)} fac.</strong><span class="cc-mini">${_ccNum(c.total_clientes, 0)} cli.</span></td>
        <td style="text-align:right;"><strong>${_ccNum(c.total_bultos, 0)} bto</strong><span class="cc-mini">${_ccNum(c.total_unidades, 0)} und.</span></td>
        <td style="text-align:right;"><strong>${_ccUsd(c.total_usd)}</strong><span class="cc-mini">${_ccBs(c.total_bs, 2)}</span></td>
        <td>${badge}</td>
        <td>
          <div style="display:inline-flex; gap:4px; flex-wrap:nowrap;">
            <button type="button" class="btn-accion-admin btn-editar-usr pf-btn-sm" onclick="abrirDocumentoColidadCc('${idJs}')">Ver COLIDAD</button>
            ${est !== 'anulada' ? `<button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="anularConsolidacionCc('${idJs}')">Anular</button>` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function _leerTablaCc(tabla) {
  try {
    const dbCliente = _ccDb();
    if (!dbCliente) return [];
    const { data, error } = await dbCliente.from(tabla).select('*');
    if (error) return [];
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return [];
  }
}

async function cargarConsolidacionCarga() {
  const host =
    document.getElementById('contenedor-consolidacion') ||
    document.getElementById('contenedor-consolidacion-carga') ||
    document.getElementById('contenedor-despacho');

  if (host) {
    host.innerHTML = obtenerPlantillaConsolidacionCarga();
  }

  const [facturas, consolidaciones, productos, clientes] = await Promise.all([
    _leerTablaCc('facturas'),
    _leerTablaCc('consolidaciones_carga'),
    _leerTablaCc('productos'),
    _leerTablaCc('clientes')
  ]);

  _ccCatalogoProductos = productos;
  _ccCatalogoClientes = clientes;
  _ccFacturasSinTransporte = [...facturas].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
  _ccHistorialConsolidaciones = [...consolidaciones].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));

  const proxEl = document.getElementById('cc-prox-codigo');
  if (proxEl) proxEl.textContent = _ccSiguienteCodigoColidad();

  _poblarDatalistsFleteCc();
  renderizarFacturasSinTransporteCc();
  renderizarResumenCargaSeleccionadaCc();
  renderizarHistorialConsolidacionesCc();
}

Object.assign(window, {
  obtenerPlantillaConsolidacionCarga,
  toggleSeleccionFacturaCc,
  seleccionarTodasFacturasFiltradasCc,
  renderizarFacturasSinTransporteCc,
  renderizarResumenCargaSeleccionadaCc,
  emitirConsolidacionCarga,
  abrirDocumentoColidadCc,
  cerrarDocumentoColidadCc,
  anularConsolidacionCc,
  renderizarHistorialConsolidacionesCc,
  cargarConsolidacionCarga,
  cargarModuloConsolidacionCarga: cargarConsolidacionCarga
});
