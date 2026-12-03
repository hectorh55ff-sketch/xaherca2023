// js/cobranzas.js

let _cbFacturas = [];
let _cbCobros = [];
let _cbMovCasilleros = [];
let _cbPagosCasilleros = [];
let _cbClientes = [];
let _cbProductos = [];
let _cbSaldoExternoCasilleros = [];
let _cbVistaCasillerosClientes = [];
let _cbSubpestana = 'analisis';
let _cbFacturaAbonoActiva = null;
let _cbErroresCarga = [];
let _cbClienteElegidoManual = false;
const _cbClientesExpandidos = new Set();

const _CB_TIPOS_PAGO = [
  'Efectivo USD',
  'Efectivo Bs.',
  'Transferencia Bs.',
  'Pago Móvil',
  'Zelle',
  'Punto de Venta',
  'Divisas / Mixto'
];

function _cbDb() {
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

function _cbNum(val, def = 0) {
  if (typeof _parsearNumeroPf === 'function') return _parsearNumeroPf(val, def);
  const s = String(val ?? '').trim();
  if (!s) return def;
  let limpio = s.replace(/[^0-9.,-]/g, '');
  if (limpio.includes(',') && limpio.includes('.')) {
    if (limpio.lastIndexOf(',') > limpio.lastIndexOf('.')) {
      limpio = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      limpio = limpio.replace(/,/g, '');
    }
  } else if (limpio.includes(',')) {
    const partes = limpio.split(',');
    if (partes.length === 2 && partes[1].length <= 4) {
      limpio = partes[0].replace(/\./g, '') + '.' + partes[1];
    } else {
      limpio = limpio.replace(/,/g, '');
    }
  }
  const n = Number(limpio);
  return Number.isFinite(n) ? n : def;
}

function _cbEsc(val) {
  if (typeof _escaparPf === 'function') return _escaparPf(val);
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _cbJsStr(val) {
  if (typeof _escaparJsStrPf === 'function') return _escaparJsStrPf(val);
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '&#39;')
    .replace(/"/g, '&quot;');
}

function _cbUsd(val) {
  if (typeof _usdPf === 'function') return _usdPf(val);
  return '$' + _cbNum(val, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _cbBs(val, dec = 2) {
  if (typeof _bsPf === 'function') return _bsPf(val, dec);
  return 'Bs. ' + _cbNum(val, 0).toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function _cbFecha(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('es-VE', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

function _cbFechaHora(iso) {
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

function _cbUsuario() {
  if (typeof _usuarioActualPf === 'function') return _usuarioActualPf();
  return 'Administrador';
}

function _cbNormNombre(nom) {
  return String(nom || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function _cbClaveCliente(cliId, cliNombre) {
  if (cliId != null && String(cliId).trim() !== '') {
    return `id:${String(cliId).trim()}`;
  }
  return `nom:${_cbNormNombre(cliNombre) || 'cliente'}`;
}

function _cbEstaAnuladoTexto(txt) {
  const s = String(txt || '').toLowerCase();
  return s.includes('anulado') || s.includes('anulada') || s.includes('[anulado]') || s.includes('[eliminado]');
}

function _cbTasaActiva() {
  const txt = document.getElementById('tasa-activa-header')?.textContent || '';
  const matchBs = txt.match(/Bs\.?\s*([0-9][0-9.,]*)/i);
  if (matchBs && matchBs[1]) {
    const n = _cbNum(matchBs[1], 0);
    if (n > 0) return n;
  }

  const candidatos = [
    window.tasaDelDia,
    window.tasaCambio,
    window.tasaBcv,
    window.tasaActiva,
    typeof tasaDelDia !== 'undefined' ? tasaDelDia : null,
    typeof tasaCambio !== 'undefined' ? tasaCambio : null
  ];
  for (const c of candidatos) {
    const n = _cbNum(c, 0);
    if (n > 0) return n;
  }

  return 1;
}

function _cbItemsFactura(fac) {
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

function _cbCasillerosFactura(fac) {
  const camposDirectos = [
    fac?.casilleros_entregados,
    fac?.casilleros_despacho,
    fac?.total_casilleros,
    fac?.casilleros_total,
    fac?.casilleros
  ];
  for (const val of camposDirectos) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      const n = Math.round(_cbNum(val, 0));
      if (n > 0) return n;
    }
  }

  let total = 0;
  for (const it of _cbItemsFactura(fac)) {
    if (typeof _calcularCasillerosItemPf === 'function') {
      total += _calcularCasillerosItemPf(it);
      continue;
    }
    const cantItem = Math.max(0, _cbNum(it?.cantidad ?? it?.qty ?? 1, 1));
    const porCasillero = Math.max(0, _cbNum(
      it?.unidades_por_casillero ?? it?.capacidad_casillero ?? it?.pack ?? it?.unidades ?? 0,
      0
    ));
    if (it?.casilleros_total !== undefined && it?.casilleros_total !== null && String(it.casilleros_total).trim() !== '') {
      total += Math.max(0, Math.round(_cbNum(it.casilleros_total, 0)));
    } else if (it?.casilleros !== undefined && it?.casilleros !== null && String(it.casilleros).trim() !== '') {
      const cVal = _cbNum(it.casilleros, 0);
      total += Math.max(0, Math.round(cVal * (it?.multiplicar_cantidad ? cantItem : 1)));
    } else if (it?.cajas !== undefined && it?.cajas !== null && String(it.cajas).trim() !== '') {
      total += Math.max(0, Math.round(_cbNum(it.cajas, 0)));
    } else if (porCasillero > 0 && cantItem > 0) {
      total += Math.max(0, Math.round(cantItem / porCasillero));
    }
  }
  return Math.max(0, total);
}

function _cbCantMovCasillero(mov) {
  const raw = mov?.cantidad_casilleros ?? mov?.cantidad ?? mov?.casilleros ?? mov?.total_casilleros ?? 0;
  return Math.max(0, Math.round(_cbNum(raw, 0)));
}

function _cbDiasAntiguedad(fac) {
  const fStr = fac?.fecha_emision || fac?.fecha_creacion || fac?.created_at;
  if (!fStr) return 0;
  const d = new Date(fStr);
  if (Number.isNaN(d.getTime())) return 0;
  const diffMs = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function _cbPagadoActivoFactura(facId) {
  const activos = _cbCobros.filter(
    c => String(c.factura_id) === String(facId) && String(c.estado || 'activo').toLowerCase() !== 'anulado' && !c.fecha_anulacion
  );
  return {
    usd: activos.reduce((acc, c) => acc + _cbNum(c.monto_usd, 0), 0),
    bs: activos.reduce((acc, c) => acc + _cbNum(c.monto_bs, 0), 0)
  };
}

function _cbSaldoUsdFactura(fac) {
  const totalUsd = Math.max(0, _cbNum(fac?.total_usd, 0));
  const tieneCobros = _cbCobros.some(c => String(c.factura_id) === String(fac?.id));
  if (tieneCobros) {
    const { usd } = _cbPagadoActivoFactura(fac.id);
    return Math.max(0, Number((totalUsd - usd).toFixed(4)));
  }
  if (fac?.saldo_pendiente_usd !== undefined && fac?.saldo_pendiente_usd !== null && fac?.saldo_pendiente_usd !== '') {
    return Math.max(0, _cbNum(fac.saldo_pendiente_usd, totalUsd));
  }
  return totalUsd;
}

function _cbSaldoBsFactura(fac) {
  const totalBs = Math.max(0, _cbNum(fac?.total_bs, 0));
  const tieneCobros = _cbCobros.some(c => String(c.factura_id) === String(fac?.id));
  if (tieneCobros) {
    const { bs } = _cbPagadoActivoFactura(fac.id);
    return Math.max(0, Number((totalBs - bs).toFixed(4)));
  }
  if (fac?.saldo_pendiente_bs !== undefined && fac?.saldo_pendiente_bs !== null && fac?.saldo_pendiente_bs !== '') {
    return Math.max(0, _cbNum(fac.saldo_pendiente_bs, totalBs));
  }
  return totalBs;
}

function _cbEstadoCobroFactura(fac) {
  const estFac = String(fac?.estado || 'emitida').toLowerCase();
  if (estFac === 'anulada') return 'anulada';
  const saldoUsd = _cbSaldoUsdFactura(fac);
  if (saldoUsd <= 0.009) return 'pagada';
  const totalUsd = Math.max(0, _cbNum(fac?.total_usd, 0));
  if (saldoUsd < totalUsd - 0.009) return 'parcial';
  return 'pendiente';
}

function _cbSiguienteRecibo(prefijo = 'COB') {
  const codigos = [
    ..._cbCobros.map(c => c.recibo_codigo),
    ..._cbMovCasilleros.map(m => m.recibo_codigo),
    ..._cbPagosCasilleros.map(p => p.referencia_pago)
  ];
  let maxN = 0;
  const re = new RegExp(`${prefijo}[-_]?(\\d+)`, 'i');
  for (const cod of codigos) {
    const m = String(cod || '').toUpperCase().match(re);
    if (m && m[1]) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxN) maxN = n;
    }
  }
  return `${prefijo}${String(maxN + 1).padStart(4, '0')}`;
}

function _cbResumenCasillerosPorCliente() {
  const mapa = new Map();
  const indiceNombre = new Map();
  const tasa = _cbTasaActiva() || 1;

  const asegurar = (cliId, cliNombre) => {
    const nomNorm = _cbNormNombre(cliNombre);
    let key = _cbClaveCliente(cliId, cliNombre);
    if ((!cliId || String(cliId).trim() === '') && nomNorm && indiceNombre.has(nomNorm)) {
      key = indiceNombre.get(nomNorm);
    } else if (cliId != null && String(cliId).trim() !== '' && nomNorm && indiceNombre.has(nomNorm)) {
      const previaKey = indiceNombre.get(nomNorm);
      if (previaKey !== key && mapa.has(previaKey)) {
        const prevRow = mapa.get(previaKey);
        mapa.delete(previaKey);
        mapa.set(key, { ...prevRow, key, cliente_id: cliId, cliente_nombre: cliNombre || prevRow.cliente_nombre });
        indiceNombre.set(nomNorm, key);
      }
    }

    if (!mapa.has(key)) {
      mapa.set(key, {
        key,
        cliente_id: cliId ?? null,
        cliente_nombre: cliNombre || 'Cliente',
        entregados: 0,
        devueltos: 0,
        cobrados: 0,
        pendientes: 0,
        saldo_oficial_ext: null,
        monto_cobrado_usd: 0,
        monto_cobrado_bs: 0,
        por_cobrar_estimado_bs: 0
      });
      if (nomNorm) indiceNombre.set(nomNorm, key);
    }
    return mapa.get(key);
  };

  // 1. Fuente principal SQL: v_casilleros_cuentas_por_cobrar_clientes
  for (const v of _cbVistaCasillerosClientes) {
    const row = asegurar(null, v.cliente_nombre);
    const ent = Math.max(0, Math.round(_cbNum(v.unidades_entregadas, 0)));
    const dev = Math.max(0, Math.round(_cbNum(v.unidades_devueltas, 0)));
    const pagUnd = Math.max(0, Math.round(_cbNum(v.unidades_pagadas, 0)));
    const salUnd = Math.max(0, Math.round(_cbNum(v.saldo_pendiente_und, Math.max(0, ent - dev - pagUnd))));
    const pagBs = Math.max(0, _cbNum(v.monto_pagado_bs, 0));
    const estBs = Math.max(0, _cbNum(v.por_cobrar_estimado_bs, 0));

    row.entregados += ent;
    row.devueltos += dev;
    row.cobrados += pagUnd;
    row.saldo_oficial_ext = (row.saldo_oficial_ext ?? 0) + salUnd;
    row.monto_cobrado_bs += pagBs;
    row.monto_cobrado_usd += tasa > 0 ? pagBs / tasa : 0;
    row.por_cobrar_estimado_bs += estBs;
  }

  // 2. Pagos directos en casilleros_pagos_clientes
  for (const p of _cbPagosCasilleros) {
    if (_cbEstaAnuladoTexto(p.referencia_pago) || _cbEstaAnuladoTexto(p.observacion)) continue;
    const row = asegurar(null, p.cliente_nombre);
    const cantPag = Math.max(0, Math.round(_cbNum(p.cantidad_pagada, 0)));
    const pBs = Math.max(0, _cbNum(p.monto_bs, 0));
    if (_cbVistaCasillerosClientes.length === 0) {
      row.cobrados += cantPag;
      row.monto_cobrado_bs += pBs;
      row.monto_cobrado_usd += tasa > 0 ? pBs / tasa : 0;
    }
  }

  // 3. Si no hay datos en la vista SQL, respaldar con facturas y movimientos locales
  if (_cbVistaCasillerosClientes.length === 0) {
    for (const fac of _cbFacturas) {
      if (String(fac.estado || '').toLowerCase() === 'anulada') continue;
      const ent = _cbCasillerosFactura(fac);
      if (ent > 0) {
        const row = asegurar(fac.cliente_id, fac.cliente_nombre);
        row.entregados += ent;
      }
    }

    for (const mov of _cbMovCasilleros) {
      if (String(mov.estado || 'activo').toLowerCase() === 'anulado' || mov.fecha_anulacion) continue;
      const row = asegurar(mov.cliente_id ?? mov.contraparte_id, mov.cliente_nombre ?? mov.contraparte_nombre);
      const tipo = String(mov.tipo_movimiento || '').trim().toLowerCase();
      const cant = _cbCantMovCasillero(mov);
      if (tipo.includes('devol')) {
        row.devueltos += cant;
      } else if (tipo.includes('cobro') || tipo.includes('pago')) {
        row.cobrados += cant;
        const mUsd = _cbNum(mov.monto_usd, 0);
        const mBs = _cbNum(mov.monto_bs, 0);
        row.monto_cobrado_usd += mUsd > 0 ? mUsd : (tasa > 0 ? mBs / tasa : 0);
        row.monto_cobrado_bs += mBs > 0 ? mBs : mUsd * tasa;
      } else if (tipo.includes('cargo') || tipo.includes('entrega') || tipo === 'salida') {
        row.entregados += cant;
      }
    }

    for (const ext of _cbSaldoExternoCasilleros) {
      const row = asegurar(ext.cliente_id, ext.cliente_nombre);
      if (ext.entregados !== undefined && ext.entregados !== null) {
        row.entregados = Math.max(row.entregados, Math.max(0, Math.round(_cbNum(ext.entregados, 0))));
      }
      if (ext.devueltos !== undefined && ext.devueltos !== null) {
        row.devueltos = Math.max(row.devueltos, Math.max(0, Math.round(_cbNum(ext.devueltos, 0))));
      }
      if (ext.cobrados !== undefined && ext.cobrados !== null) {
        row.cobrados = Math.max(row.cobrados, Math.max(0, Math.round(_cbNum(ext.cobrados, 0))));
      }
      if (ext.saldo_pendiente !== undefined && ext.saldo_pendiente !== null) {
        const sp = Math.max(0, Math.round(_cbNum(ext.saldo_pendiente, 0)));
        row.saldo_oficial_ext = (row.saldo_oficial_ext ?? 0) + sp;
      }
    }
  }

  const lista = Array.from(mapa.values()).map(r => {
    const calculado = Math.max(0, r.entregados - r.devueltos - r.cobrados);
    if (r.saldo_oficial_ext !== null) {
      r.pendientes = r.saldo_oficial_ext;
      if (r.pendientes > 0 && r.entregados < r.pendientes + r.devueltos + r.cobrados) {
        r.entregados = r.pendientes + r.devueltos + r.cobrados;
      }
    } else {
      r.pendientes = calculado;
    }
    return r;
  });

  return lista.sort((a, b) => b.pendientes - a.pendientes || a.cliente_nombre.localeCompare(b.cliente_nombre, 'es'));
}

function _cbResumenCuentasPorCliente() {
  const mapa = new Map();
  const casMap = new Map();
  for (const r of _cbResumenCasillerosPorCliente()) {
    casMap.set(r.key, r.pendientes);
    const nn = _cbNormNombre(r.cliente_nombre);
    if (nn) casMap.set(`nom:${nn}`, r.pendientes);
  }

  for (const fac of _cbFacturas) {
    if (String(fac.estado || 'emitida').toLowerCase() === 'anulada') continue;
    const key = _cbClaveCliente(fac.cliente_id, fac.cliente_nombre);
    if (!mapa.has(key)) {
      mapa.set(key, {
        key,
        cliente_id: fac.cliente_id ?? null,
        cliente_nombre: fac.cliente_nombre || 'Cliente',
        facturas: [],
        facturas_pendientes: 0,
        total_usd: 0,
        total_bs: 0,
        pagado_usd: 0,
        saldo_usd: 0,
        saldo_bs: 0,
        max_dias: 0,
        casilleros_pendientes: 0
      });
    }
    const row = mapa.get(key);
    const totUsd = Math.max(0, _cbNum(fac.total_usd, 0));
    const totBs = Math.max(0, _cbNum(fac.total_bs, 0));
    const salUsd = _cbSaldoUsdFactura(fac);
    const salBs = _cbSaldoBsFactura(fac);
    const pagUsd = Math.max(0, totUsd - salUsd);
    const dias = _cbDiasAntiguedad(fac);

    row.facturas.push(fac);
    row.total_usd += totUsd;
    row.total_bs += totBs;
    row.pagado_usd += pagUsd;
    row.saldo_usd += salUsd;
    row.saldo_bs += salBs;
    if (salUsd > 0.009) {
      row.facturas_pendientes += 1;
      if (dias > row.max_dias) row.max_dias = dias;
    }
  }

  const lista = Array.from(mapa.values()).map(r => {
    const nn = `nom:${_cbNormNombre(r.cliente_nombre)}`;
    r.casilleros_pendientes = casMap.get(r.key) ?? casMap.get(nn) ?? 0;
    return r;
  });

  return lista.sort((a, b) => b.saldo_usd - a.saldo_usd || a.cliente_nombre.localeCompare(b.cliente_nombre, 'es'));
}

function toggleDetalleClienteCxC(clienteKey) {
  if (_cbClientesExpandidos.has(clienteKey)) {
    _cbClientesExpandidos.delete(clienteKey);
  } else {
    _cbClientesExpandidos.add(clienteKey);
  }
  renderizarCuentasPorCobrarCb();
}

function obtenerPlantillaCobranzas() {
  return `
    <style>
      .cb-shell, .cb-shell * { box-sizing:border-box; }
      .cb-shell { background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:16px 18px; }
      .cb-top { display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:14px; }
      .cb-tabs { display:flex; gap:8px; flex-wrap:wrap; border-bottom:1px solid #e2e8f0; padding-bottom:10px; margin-bottom:16px; }
      .cb-tab { appearance:none; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; border-radius:7px; padding:8px 13px; font-size:12.5px; font-weight:700; cursor:pointer; }
      .cb-tab.activa { background:#1d4ed8; border-color:#1d4ed8; color:#ffffff; }
      .cb-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px; margin-bottom:16px; }
      .cb-kpi { background:#f8fafc; border:1px solid #e2e8f0; border-radius:9px; padding:11px 12px; }
      .cb-kpi-lbl { font-size:11px; color:#64748b; display:block; font-weight:600; }
      .cb-kpi-val { font-size:17px; font-weight:800; color:#0f172a; margin-top:3px; display:block; }
      .cb-kpi-sub { font-size:11px; color:#475569; margin-top:2px; display:block; }
      .cb-grid-2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(340px, 1fr)); gap:14px; }
      .cb-panel { background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px; }
      .cb-table-wrap { overflow-x:auto; border:1px solid #e2e8f0; border-radius:8px; }
      .cb-table { width:100%; border-collapse:collapse; font-size:12px; min-width:560px; margin-top:0; }
      .cb-table th { background:#f8fafc; padding:8px; text-align:left; font-size:11px; color:#475569; border-bottom:1px solid #e2e8f0; white-space:nowrap; }
      .cb-table td { padding:8px; border-bottom:1px solid #f1f5f9; vertical-align:middle; font-size:12px; }
      .cb-subpanel { background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin:6px 0; }
      .cb-mini { display:block; font-size:10.5px; color:#64748b; margin-top:2px; }
      .cb-subvista { display:none; }
      .cb-subvista.activa { display:block; }
      .cb-modal-bg { display:none; position:fixed; inset:0; background:rgba(15,23,42,0.58); z-index:9999; justify-content:center; align-items:center; padding:14px; overflow-y:auto; }
      .cb-modal-box { background:#ffffff; border-radius:12px; width:100%; max-width:560px; max-height:92vh; overflow-y:auto; padding:18px; box-shadow:0 22px 45px rgba(0,0,0,0.28); }
      .cb-form-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; }
      @media (max-width: 540px) { .cb-form-grid { grid-template-columns:1fr; } }
      @media print {
        body * { visibility:hidden !important; }
        #cb-recibo-printable, #cb-recibo-printable * { visibility:visible !important; }
        #cb-recibo-printable { position:fixed !important; left:0 !important; top:0 !important; width:100% !important; max-width:100% !important; box-shadow:none !important; border:none !important; }
        .cb-no-print { display:none !important; }
      }
    </style>

    <div class="cb-shell">
      <div class="cb-top">
        <div>
          <h4 style="margin:0; font-size:17px; color:#0f172a;">Gestión Integral de Cobranzas y Casilleros</h4>
          <small style="color:#64748b; font-size:12px;">
            Análisis de cartera, cuentas por cobrar globales por cliente con desglose de facturas, casilleros sincronizados e historial con anulación.
          </small>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <span style="font-size:12px; color:#334155;">Tasa activa: <strong id="cb-tasa-ref">${_cbEsc(_cbTasaActiva().toFixed(4))}</strong></span>
          <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" onclick="cargarCobranzas()">Actualizar</button>
        </div>
      </div>

      <div id="cb-msg" class="ok-msg"></div>
      <div id="cb-err" class="error-msg"></div>

      <div class="cb-tabs" role="tablist">
        <button type="button" id="cb-tab-analisis" class="cb-tab activa" onclick="cambiarSubpestanaCobranzas('analisis')">
          1. Análisis de Cobranza
        </button>
        <button type="button" id="cb-tab-cxc" class="cb-tab" onclick="cambiarSubpestanaCobranzas('cxc')">
          2. Cuentas por Cobrar
        </button>
        <button type="button" id="cb-tab-casilleros" class="cb-tab" onclick="cambiarSubpestanaCobranzas('casilleros')">
          3. Pagos de Casilleros
        </button>
        <button type="button" id="cb-tab-historial" class="cb-tab" onclick="cambiarSubpestanaCobranzas('historial')">
          4. Historial y Anulación
        </button>
      </div>

      <div id="cb-vista-analisis" class="cb-subvista activa">
        <div class="cb-kpis">
          <div class="cb-kpi">
            <span class="cb-kpi-lbl">Por Cobrar (USD)</span>
            <span id="cb-kpi-pend-usd" class="cb-kpi-val" style="color:#b91c1c;">$0.00</span>
            <span id="cb-kpi-pend-bs" class="cb-kpi-sub">Bs. 0,00</span>
          </div>
          <div class="cb-kpi">
            <span class="cb-kpi-lbl">Cobrado Activo (USD)</span>
            <span id="cb-kpi-cob-usd" class="cb-kpi-val" style="color:#15803d;">$0.00</span>
            <span id="cb-kpi-cob-bs" class="cb-kpi-sub">Bs. 0,00</span>
          </div>
          <div class="cb-kpi">
            <span class="cb-kpi-lbl">Facturas con Saldo</span>
            <span id="cb-kpi-fac-pend" class="cb-kpi-val">0</span>
            <span id="cb-kpi-cli-deud" class="cb-kpi-sub">0 clientes con saldo</span>
          </div>
          <div class="cb-kpi">
            <span class="cb-kpi-lbl">Casilleros Pendientes</span>
            <span id="cb-kpi-cas-pend" class="cb-kpi-val" style="color:#1d4ed8;">0</span>
            <span id="cb-kpi-cas-cob" class="cb-kpi-sub">Cobrado casilleros: $0.00</span>
          </div>
        </div>

        <div class="cb-grid-2" style="margin-bottom:14px;">
          <div class="cb-panel">
            <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:8px;">
              Antigüedad de Cartera por Cobrar
            </div>
            <div class="cb-table-wrap">
              <table class="cb-table" style="min-width:360px;">
                <thead>
                  <tr>
                    <th>Tramo de Días</th>
                    <th style="text-align:right;">Facturas</th>
                    <th style="text-align:right;">Saldo USD</th>
                    <th style="text-align:right;">Saldo Bs.</th>
                  </tr>
                </thead>
                <tbody id="cb-analisis-antiguedad-tbody"></tbody>
              </table>
            </div>
          </div>

          <div class="cb-panel">
            <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:8px;">
              Cobros Registrados por Tipo de Pago
            </div>
            <div class="cb-table-wrap">
              <table class="cb-table" style="min-width:360px;">
                <thead>
                  <tr>
                    <th>Tipo de Pago</th>
                    <th style="text-align:right;">Pagos</th>
                    <th style="text-align:right;">Total USD</th>
                    <th style="text-align:right;">Total Bs.</th>
                  </tr>
                </thead>
                <tbody id="cb-analisis-tipo-pago-tbody"></tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="cb-panel">
          <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:8px;">
            Top Clientes con Saldo Pendiente
          </div>
          <div class="cb-table-wrap">
            <table class="cb-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th style="text-align:right;">Facturas Pend.</th>
                  <th style="text-align:right;">Casilleros Pend.</th>
                  <th style="text-align:right;">Saldo USD</th>
                  <th style="text-align:right;">Saldo Bs.</th>
                </tr>
              </thead>
              <tbody id="cb-analisis-clientes-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div id="cb-vista-cxc" class="cb-subvista">
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; align-items:center;">
          <input id="cb-cxc-buscar" type="text" placeholder="Buscar por cliente o N° de factura..." oninput="renderizarCuentasPorCobrarCb()" style="flex:1 1 220px; padding:7px 10px; font-size:12.5px; border:1px solid #cbd5e1; border-radius:7px;" />
          <select id="cb-cxc-estado" onchange="renderizarCuentasPorCobrarCb()" style="width:auto; min-width:170px; padding:7px 10px; font-size:12.5px;">
            <option value="con_saldo">Clientes con saldo pendiente</option>
            <option value="todos">Todos los clientes con facturas</option>
          </select>
        </div>

        <div class="cb-table-wrap">
          <table class="cb-table">
            <thead>
              <tr>
                <th>Cliente</th>
                <th style="text-align:right;">Facturas Pend.</th>
                <th style="text-align:right;">Casilleros Pend.</th>
                <th style="text-align:right;">Total Facturado</th>
                <th style="text-align:right;">Pagado</th>
                <th style="text-align:right;">Saldo Global</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody id="cb-tabla-cxc">
              <tr><td colspan="7">Cargando cuentas por cobrar...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div id="cb-vista-casilleros" class="cb-subvista">
        <div class="cb-grid-2" style="margin-bottom:16px;">
          <div class="cb-panel">
            <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:10px;">
              Registrar Pago o Devolución de Casilleros
            </div>

            <div class="cb-form-grid">
              <div>
                <label for="cb-cas-cliente">Cliente *</label>
                <select id="cb-cas-cliente" onchange="onSeleccionClienteCasilleroCb()">
                  <option value="">-- Selecciona cliente --</option>
                </select>
              </div>
              <div>
                <label for="cb-cas-tipo-mov">Tipo de Operación *</label>
                <select id="cb-cas-tipo-mov" onchange="toggleCamposPagoCasilleroCb()">
                  <option value="cobro_casillero">Cobro / Pago de Casilleros</option>
                  <option value="devolucion_fisica">Devolución Física de Casilleros</option>
                  <option value="cargo_adicional">Entrega / Cargo Adicional</option>
                </select>
              </div>
              <div>
                <label for="cb-cas-cant">Cantidad de Casilleros *</label>
                <input id="cb-cas-cant" type="number" min="1" step="1" value="1" oninput="recalcularMontoCasilleroCb()" />
              </div>
              <div>
                <label for="cb-cas-precio-usd">Precio Unitario USD</label>
                <input id="cb-cas-precio-usd" type="number" min="0" step="0.01" value="0.00" oninput="recalcularMontoCasilleroCb()" />
              </div>
              <div id="cb-cas-wrap-tipo-pago">
                <label for="cb-cas-tipo-pago">Tipo de Pago *</label>
                <select id="cb-cas-tipo-pago">
                  ${_CB_TIPOS_PAGO.map(t => `<option value="${_cbEsc(t)}">${_cbEsc(t)}</option>`).join('')}
                </select>
              </div>
              <div id="cb-cas-wrap-tasa">
                <label for="cb-cas-tasa">Tasa (Bs. / USD)</label>
                <input id="cb-cas-tasa" type="number" min="0.0001" step="0.0001" value="${_cbEsc(_cbTasaActiva().toFixed(4))}" oninput="recalcularMontoCasilleroCb()" />
              </div>
              <div id="cb-cas-wrap-monto-usd">
                <label for="cb-cas-monto-usd">Monto Total USD</label>
                <input id="cb-cas-monto-usd" type="number" min="0" step="0.01" value="0.00" oninput="sincronizarCasilleroUsdABsCb()" />
              </div>
              <div id="cb-cas-wrap-monto-bs">
                <label for="cb-cas-monto-bs">Monto Total Bs.</label>
                <input id="cb-cas-monto-bs" type="number" min="0" step="0.01" value="0.00" />
              </div>
            </div>

            <div style="margin-top:8px;">
              <label for="cb-cas-ref">Referencia / Observación</label>
              <input id="cb-cas-ref" type="text" placeholder="N° referencia, guía o nota..." />
            </div>

            <button type="button" class="btn-accion-admin btn-primary-admin" style="width:100%; margin-top:12px; padding:10px;" onclick="registrarMovimientoCasilleroCb()">
              Guardar Movimiento de Casilleros
            </button>
          </div>

          <div class="cb-panel">
            <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:8px;">
              Estado de Casilleros por Cliente
            </div>
            <div class="cb-table-wrap">
              <table class="cb-table" style="min-width:440px;">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th style="text-align:right;">Entreg.</th>
                    <th style="text-align:right;">Dev.</th>
                    <th style="text-align:right;">Cob.</th>
                    <th style="text-align:right;">Pend.</th>
                    <th style="text-align:right;">Cobrado USD</th>
                  </tr>
                </thead>
                <tbody id="cb-tabla-casilleros-clientes"></tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="cb-panel">
          <div style="font-size:12px; font-weight:800; color:#0f172a; text-transform:uppercase; margin-bottom:8px;">
            Historial de Pagos y Movimientos de Casilleros
          </div>
          <div class="cb-table-wrap">
            <table class="cb-table">
              <thead>
                <tr>
                  <th>Recibo / Fecha</th>
                  <th>Cliente</th>
                  <th>Operación</th>
                  <th style="text-align:right;">Cant.</th>
                  <th>Tipo Pago / Ref.</th>
                  <th style="text-align:right;">Monto USD / Bs.</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody id="cb-tabla-mov-casilleros"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div id="cb-vista-historial" class="cb-subvista">
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; align-items:center;">
          <input id="cb-hist-buscar" type="text" placeholder="Buscar por recibo, factura, cliente o referencia..." oninput="renderizarHistorialPagosCb()" style="flex:1 1 220px; padding:7px 10px; font-size:12.5px; border:1px solid #cbd5e1; border-radius:7px;" />
          <select id="cb-hist-tipo" onchange="renderizarHistorialPagosCb()" style="width:auto; min-width:165px; padding:7px 10px; font-size:12.5px;">
            <option value="">Todos los tipos de pago</option>
            ${_CB_TIPOS_PAGO.map(t => `<option value="${_cbEsc(t)}">${_cbEsc(t)}</option>`).join('')}
          </select>
          <select id="cb-hist-estado" onchange="renderizarHistorialPagosCb()" style="width:auto; min-width:140px; padding:7px 10px; font-size:12.5px;">
            <option value="todos">Todos los estados</option>
            <option value="activo">Activos</option>
            <option value="anulado">Anulados</option>
          </select>
        </div>

        <div class="cb-table-wrap">
          <table class="cb-table">
            <thead>
              <tr>
                <th>Recibo / Fecha</th>
                <th>Factura / Cliente</th>
                <th>Tipo de Pago</th>
                <th>Referencia</th>
                <th style="text-align:right;">Monto USD</th>
                <th style="text-align:right;">Monto Bs.</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="cb-tabla-historial-pagos">
              <tr><td colspan="8">Cargando historial de pagos...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div id="cb-modal-pago-overlay" class="cb-modal-bg">
      <div class="cb-modal-box">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:10px; margin-bottom:12px;">
          <h4 id="cb-modal-pago-titulo" style="margin:0; font-size:16px; color:#0f172a;">Registrar Cobro de Factura</h4>
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalPagoCb()">Cerrar</button>
        </div>

        <div id="cb-modal-pago-info" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; margin-bottom:12px; font-size:12.5px;"></div>

        <div class="cb-form-grid">
          <div>
            <label for="cb-pago-tipo">Tipo de Pago *</label>
            <select id="cb-pago-tipo">
              ${_CB_TIPOS_PAGO.map(t => `<option value="${_cbEsc(t)}">${_cbEsc(t)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="cb-pago-tasa">Tasa de Cambio (Bs. / USD)</label>
            <input id="cb-pago-tasa" type="number" min="0.0001" step="0.0001" oninput="recalcularPagoDesdeUsdCb()" />
          </div>
          <div>
            <label for="cb-pago-usd">Monto a Cobrar (USD) *</label>
            <input id="cb-pago-usd" type="number" min="0" step="0.01" oninput="recalcularPagoDesdeUsdCb()" />
          </div>
          <div>
            <label for="cb-pago-bs">Monto a Cobrar (Bs.) *</label>
            <input id="cb-pago-bs" type="number" min="0" step="0.01" oninput="recalcularPagoDesdeBsCb()" />
          </div>
        </div>

        <div style="margin-top:10px; padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
          <label style="display:flex; align-items:center; gap:8px; margin:0; font-weight:700; cursor:pointer;">
            <input id="cb-pago-incluye-cas" type="checkbox" onchange="toggleAbonoCasilleroModalCb()" />
            <span>Este cobro también abona / paga casilleros del cliente</span>
          </label>
          <div id="cb-pago-cas-campos" class="cb-form-grid" style="display:none; margin-top:8px;">
            <div>
              <label for="cb-pago-cas-cant">Casilleros a Abonar</label>
              <input id="cb-pago-cas-cant" type="number" min="0" step="1" value="0" />
            </div>
            <div>
              <label for="cb-pago-cas-bs">Monto Casilleros (Bs.)</label>
              <input id="cb-pago-cas-bs" type="number" min="0" step="0.01" value="0.00" />
            </div>
          </div>
        </div>

        <div style="margin-top:8px;">
          <label for="cb-pago-ref">Referencia / N° Comprobante</label>
          <input id="cb-pago-ref" type="text" placeholder="Ej: Ref. 004912 / Zelle / Billete" />
        </div>

        <div style="margin-top:8px;">
          <label for="cb-pago-obs">Observaciones</label>
          <input id="cb-pago-obs" type="text" placeholder="Nota adicional del cobro..." />
        </div>

        <div style="display:flex; gap:8px; margin-top:14px; flex-wrap:wrap;">
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="llenarSaldoTotalModalCb()">
            Pagar Saldo Total
          </button>
          <button type="button" class="btn-accion-admin btn-primary-admin" style="flex:1;" onclick="guardarCobroFacturaCb()">
            Confirmar Cobro
          </button>
        </div>
      </div>
    </div>

    <div id="cb-modal-recibo-overlay" class="cb-modal-bg">
      <div id="cb-recibo-printable" class="cb-modal-box">
        <div class="cb-no-print" style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px;">
          <strong style="font-size:13px;">Comprobante de Cobro</strong>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" onclick="window.print()">Imprimir</button>
            <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarReciboCb()">Cerrar</button>
          </div>
        </div>
        <div id="cb-recibo-contenido" style="font-size:13px; line-height:1.5;"></div>
      </div>
    </div>
  `;
}

function toggleAbonoCasilleroModalCb() {
  const chk = document.getElementById('cb-pago-incluye-cas');
  const box = document.getElementById('cb-pago-cas-campos');
  if (box) box.style.display = chk?.checked ? 'grid' : 'none';
}

function cambiarSubpestanaCobranzas(sub) {
  _cbSubpestana = sub;
  const mapa = {
    analisis: 'cb-vista-analisis',
    cxc: 'cb-vista-cxc',
    casilleros: 'cb-vista-casilleros',
    historial: 'cb-vista-historial'
  };
  document.querySelectorAll('.cb-tab').forEach(b => b.classList.remove('activa'));
  document.querySelectorAll('.cb-subvista').forEach(v => v.classList.remove('activa'));

  document.getElementById(`cb-tab-${sub}`)?.classList.add('activa');
  document.getElementById(mapa[sub])?.classList.add('activa');

  if (sub === 'analisis') renderizarAnalisisCobranzaCb();
  if (sub === 'cxc') renderizarCuentasPorCobrarCb();
  if (sub === 'casilleros') renderizarModuloCasillerosCb();
  if (sub === 'historial') renderizarHistorialPagosCb();
}

function renderizarAnalisisCobranzaCb() {
  const facturasActivas = _cbFacturas.filter(f => String(f.estado || 'emitida').toLowerCase() !== 'anulada');
  const conSaldo = facturasActivas.filter(f => _cbSaldoUsdFactura(f) > 0.009);

  const pendUsd = conSaldo.reduce((acc, f) => acc + _cbSaldoUsdFactura(f), 0);
  const pendBs = conSaldo.reduce((acc, f) => acc + _cbSaldoBsFactura(f), 0);

  const cobrosActivos = _cbCobros.filter(c => String(c.estado || 'activo').toLowerCase() !== 'anulado' && !c.fecha_anulacion);
  const casActivos = _cbMovCasilleros.filter(m => String(m.estado || 'activo').toLowerCase() !== 'anulado' && !m.fecha_anulacion && String(m.tipo_movimiento) === 'cobro_casillero');

  const cobUsd = cobrosActivos.reduce((acc, c) => acc + _cbNum(c.monto_usd, 0), 0) + casActivos.reduce((acc, m) => acc + _cbNum(m.monto_usd, 0), 0);
  const cobBs = cobrosActivos.reduce((acc, c) => acc + _cbNum(c.monto_bs, 0), 0) + casActivos.reduce((acc, m) => acc + _cbNum(m.monto_bs, 0), 0);

  const clientesDeudores = new Set(conSaldo.map(f => _cbClaveCliente(f.cliente_id, f.cliente_nombre)).filter(Boolean));
  const resumenCas = _cbResumenCasillerosPorCliente();
  const casPendTotal = resumenCas.reduce((acc, r) => acc + r.pendientes, 0);
  const casCobUsd = resumenCas.reduce((acc, r) => acc + r.monto_cobrado_usd, 0);

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('cb-kpi-pend-usd', _cbUsd(pendUsd));
  setTxt('cb-kpi-pend-bs', _cbBs(pendBs, 2));
  setTxt('cb-kpi-cob-usd', _cbUsd(cobUsd));
  setTxt('cb-kpi-cob-bs', _cbBs(cobBs, 2));
  setTxt('cb-kpi-fac-pend', String(conSaldo.length));
  setTxt('cb-kpi-cli-deud', `${clientesDeudores.size} cliente(s) con saldo`);
  setTxt('cb-kpi-cas-pend', String(casPendTotal));
  setTxt('cb-kpi-cas-cob', `Cobrado casilleros: ${_cbUsd(casCobUsd)}`);

  const tramos = [
    { label: '0 - 7 días', min: 0, max: 7, fac: 0, usd: 0, bs: 0 },
    { label: '8 - 15 días', min: 8, max: 15, fac: 0, usd: 0, bs: 0 },
    { label: '16 - 30 días', min: 16, max: 30, fac: 0, usd: 0, bs: 0 },
    { label: '+30 días', min: 31, max: 999999, fac: 0, usd: 0, bs: 0 }
  ];
  for (const f of conSaldo) {
    const dias = _cbDiasAntiguedad(f);
    const tramo = tramos.find(t => dias >= t.min && dias <= t.max) || tramos[tramos.length - 1];
    tramo.fac += 1;
    tramo.usd += _cbSaldoUsdFactura(f);
    tramo.bs += _cbSaldoBsFactura(f);
  }
  const tbodyAnt = document.getElementById('cb-analisis-antiguedad-tbody');
  if (tbodyAnt) {
    tbodyAnt.innerHTML = tramos.map(t => `
      <tr>
        <td><strong>${_cbEsc(t.label)}</strong></td>
        <td style="text-align:right;">${t.fac}</td>
        <td style="text-align:right;"><strong>${_cbUsd(t.usd)}</strong></td>
        <td style="text-align:right;">${_cbBs(t.bs, 2)}</td>
      </tr>
    `).join('');
  }

  const mapaTipo = new Map();
  const sumarTipo = (tipo, usd, bs) => {
    const key = String(tipo || 'Otro').trim();
    const row = mapaTipo.get(key) || { tipo: key, cant: 0, usd: 0, bs: 0 };
    row.cant += 1;
    row.usd += usd;
    row.bs += bs;
    mapaTipo.set(key, row);
  };
  for (const c of cobrosActivos) sumarTipo(c.tipo_pago, _cbNum(c.monto_usd, 0), _cbNum(c.monto_bs, 0));
  for (const m of casActivos) sumarTipo(m.tipo_pago || 'Casilleros', _cbNum(m.monto_usd, 0), _cbNum(m.monto_bs, 0));

  const tbodyTipo = document.getElementById('cb-analisis-tipo-pago-tbody');
  if (tbodyTipo) {
    const filasTipo = Array.from(mapaTipo.values()).sort((a, b) => b.usd - a.usd);
    tbodyTipo.innerHTML = filasTipo.length === 0
      ? '<tr><td colspan="4" class="cb-mini">Aún no hay pagos activos registrados.</td></tr>'
      : filasTipo.map(r => `
        <tr>
          <td><strong>${_cbEsc(r.tipo)}</strong></td>
          <td style="text-align:right;">${r.cant}</td>
          <td style="text-align:right;"><strong>${_cbUsd(r.usd)}</strong></td>
          <td style="text-align:right;">${_cbBs(r.bs, 2)}</td>
        </tr>
      `).join('');
  }

  const filasCli = _cbResumenCuentasPorCliente().filter(r => r.saldo_usd > 0.009 || r.casilleros_pendientes > 0);
  const tbodyCli = document.getElementById('cb-analisis-clientes-tbody');
  if (tbodyCli) {
    tbodyCli.innerHTML = filasCli.length === 0
      ? '<tr><td colspan="5" class="cb-mini">No hay clientes con saldo pendiente.</td></tr>'
      : filasCli.map(r => `
        <tr>
          <td><strong>${_cbEsc(r.cliente_nombre)}</strong></td>
          <td style="text-align:right;">${r.facturas_pendientes}</td>
          <td style="text-align:right;">${r.casilleros_pendientes}</td>
          <td style="text-align:right;"><strong>${_cbUsd(r.saldo_usd)}</strong></td>
          <td style="text-align:right;">${_cbBs(r.saldo_bs, 2)}</td>
        </tr>
      `).join('');
  }
}

function renderizarCuentasPorCobrarCb() {
  const tbody = document.getElementById('cb-tabla-cxc');
  if (!tbody) return;

  const q = (document.getElementById('cb-cxc-buscar')?.value || '').trim().toLowerCase();
  const filtroEst = document.getElementById('cb-cxc-estado')?.value || 'con_saldo';

  const clientesResumen = _cbResumenCuentasPorCliente().filter(cli => {
    if (filtroEst === 'con_saldo' && cli.saldo_usd <= 0.009 && cli.casilleros_pendientes <= 0) {
      return false;
    }
    if (!q) return true;
    const matchCli = String(cli.cliente_nombre || '').toLowerCase().includes(q);
    const matchFac = cli.facturas.some(f => String(f.numero_factura || f.id || '').toLowerCase().includes(q));
    return matchCli || matchFac;
  });

  if (clientesResumen.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">No hay clientes con cuentas por cobrar que coincidan con el filtro.</td></tr>';
    return;
  }

  const filasHtml = [];
  for (const cli of clientesResumen) {
    const keyJs = _cbJsStr(cli.key);
    const expandida = _cbClientesExpandidos.has(cli.key);

    filasHtml.push(`
      <tr>
        <td>
          <strong>${_cbEsc(cli.cliente_nombre)}</strong>
          <span class="cb-mini">${cli.facturas.length} factura(s) · Máx. antigüedad: ${cli.max_dias} d</span>
        </td>
        <td style="text-align:right;"><strong>${cli.facturas_pendientes}</strong></td>
        <td style="text-align:right;"><strong>${cli.casilleros_pendientes}</strong></td>
        <td style="text-align:right;"><strong>${_cbUsd(cli.total_usd)}</strong><span class="cb-mini">${_cbBs(cli.total_bs, 2)}</span></td>
        <td style="text-align:right;">${_cbUsd(cli.pagado_usd)}</td>
        <td style="text-align:right;">
          <strong style="color:${cli.saldo_usd > 0.009 ? '#b91c1c' : '#15803d'};">${_cbUsd(cli.saldo_usd)}</strong>
          <span class="cb-mini">${_cbBs(cli.saldo_bs, 2)}</span>
        </td>
        <td>
          <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="toggleDetalleClienteCxC('${keyJs}')">
            ${expandida ? 'Ocultar facturas' : 'Ver facturas'}
          </button>
        </td>
      </tr>
    `);

    if (expandida) {
      const facturasOrdenadas = [...cli.facturas].sort((a, b) => _cbSaldoUsdFactura(b) - _cbSaldoUsdFactura(a));
      const detalleFacturas = facturasOrdenadas.map(fac => {
        const idJs = _cbJsStr(fac.id);
        const nro = fac.numero_factura || `FAC-${fac.id}`;
        const fecha = _cbFecha(fac.fecha_emision || fac.fecha_creacion || fac.created_at);
        const dias = _cbDiasAntiguedad(fac);
        const totUsd = _cbNum(fac.total_usd, 0);
        const salUsd = _cbSaldoUsdFactura(fac);
        const salBs = _cbSaldoBsFactura(fac);
        const casFac = _cbCasillerosFactura(fac);
        const estCob = _cbEstadoCobroFactura(fac);
        const items = _cbItemsFactura(fac);
        const resumenItems = items.length
          ? items.map(it => `${_cbEsc(it.nombre || it.producto_nombre || it.sku || 'Ítem')} (${_cbNum(it.cantidad, 1)})`).join(', ')
          : 'Sin detalle de ítems';

        const badge = estCob === 'pagada'
          ? '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Pagada</span>'
          : estCob === 'parcial'
            ? '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px; background:#fef3c7; color:#92400e; border-color:#fcd34d;">Parcial</span>'
            : '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Pendiente</span>';

        return `
          <tr>
            <td><strong>${_cbEsc(nro)}</strong><span class="cb-mini">${_cbEsc(fecha)} (${dias} d)</span></td>
            <td><span class="cb-mini" style="margin:0;">${resumenItems}</span></td>
            <td style="text-align:right;">${casFac}</td>
            <td style="text-align:right;">${_cbUsd(totUsd)}</td>
            <td style="text-align:right;"><strong style="color:#b91c1c;">${_cbUsd(salUsd)}</strong><span class="cb-mini">${_cbBs(salBs, 2)}</span></td>
            <td>${badge}</td>
            <td>
              ${salUsd > 0.009
                ? `<button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" onclick="abrirModalPagoFacturaCb('${idJs}')">Cobrar</button>`
                : '—'}
            </td>
          </tr>
        `;
      }).join('');

      filasHtml.push(`
        <tr>
          <td colspan="7" style="background:#f8fafc; padding:10px 12px;">
            <div class="cb-subpanel" style="margin:0; background:#ffffff;">
              <div style="font-size:11.5px; font-weight:800; color:#0f172a; margin-bottom:6px;">
                Facturas de ${_cbEsc(cli.cliente_nombre)}
              </div>
              <div class="cb-table-wrap">
                <table class="cb-table" style="min-width:520px;">
                  <thead>
                    <tr>
                      <th>Factura / Fecha</th>
                      <th>Detalle de Productos</th>
                      <th style="text-align:right;">Casilleros</th>
                      <th style="text-align:right;">Total</th>
                      <th style="text-align:right;">Saldo Pend.</th>
                      <th>Estado</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>${detalleFacturas}</tbody>
                </table>
              </div>
            </div>
          </td>
        </tr>
      `);
    }
  }

  tbody.innerHTML = filasHtml.join('');
}

function abrirModalPagoFacturaCb(facturaId) {
  const fac = _cbFacturas.find(f => String(f.id) === String(facturaId));
  if (!fac) return;
  _cbFacturaAbonoActiva = fac;

  const salUsd = _cbSaldoUsdFactura(fac);
  const salBs = _cbSaldoBsFactura(fac);
  const tasa = _cbTasaActiva();

  const infoEl = document.getElementById('cb-modal-pago-info');
  if (infoEl) {
    infoEl.innerHTML = `
      <div><strong>Factura:</strong> ${_cbEsc(fac.numero_factura || `FAC-${fac.id}`)} · <strong>Cliente:</strong> ${_cbEsc(fac.cliente_nombre || 'Cliente')}</div>
      <div style="margin-top:4px;"><strong>Saldo Pendiente:</strong> <span style="color:#b91c1c; font-weight:800;">${_cbUsd(salUsd)}</span> (${_cbBs(salBs, 2)})</div>
    `;
  }

  const tasaEl = document.getElementById('cb-pago-tasa');
  const usdEl = document.getElementById('cb-pago-usd');
  const bsEl = document.getElementById('cb-pago-bs');
  const refEl = document.getElementById('cb-pago-ref');
  const obsEl = document.getElementById('cb-pago-obs');
  const chkCas = document.getElementById('cb-pago-incluye-cas');
  const cantCasEl = document.getElementById('cb-pago-cas-cant');
  const bsCasEl = document.getElementById('cb-pago-cas-bs');

  if (tasaEl) tasaEl.value = tasa.toFixed(4);
  if (usdEl) usdEl.value = salUsd.toFixed(2);
  if (bsEl) bsEl.value = (salBs > 0 ? salBs : salUsd * tasa).toFixed(2);
  if (refEl) refEl.value = '';
  if (obsEl) obsEl.value = '';
  if (chkCas) chkCas.checked = false;
  if (cantCasEl) cantCasEl.value = '0';
  if (bsCasEl) bsCasEl.value = '0.00';
  toggleAbonoCasilleroModalCb();

  const overlay = document.getElementById('cb-modal-pago-overlay');
  if (overlay) overlay.style.display = 'flex';
}

function cerrarModalPagoCb() {
  const overlay = document.getElementById('cb-modal-pago-overlay');
  if (overlay) overlay.style.display = 'none';
  _cbFacturaAbonoActiva = null;
}

function llenarSaldoTotalModalCb() {
  if (!_cbFacturaAbonoActiva) return;
  const salUsd = _cbSaldoUsdFactura(_cbFacturaAbonoActiva);
  const salBs = _cbSaldoBsFactura(_cbFacturaAbonoActiva);
  const tasa = Math.max(0.0001, _cbNum(document.getElementById('cb-pago-tasa')?.value, _cbTasaActiva()));
  const usdEl = document.getElementById('cb-pago-usd');
  const bsEl = document.getElementById('cb-pago-bs');
  if (usdEl) usdEl.value = salUsd.toFixed(2);
  if (bsEl) bsEl.value = (salBs > 0 ? salBs : salUsd * tasa).toFixed(2);
}

function recalcularPagoDesdeUsdCb() {
  const usd = Math.max(0, _cbNum(document.getElementById('cb-pago-usd')?.value, 0));
  const tasa = Math.max(0.0001, _cbNum(document.getElementById('cb-pago-tasa')?.value, _cbTasaActiva()));
  const bsEl = document.getElementById('cb-pago-bs');
  if (bsEl) bsEl.value = (usd * tasa).toFixed(2);
}

function recalcularPagoDesdeBsCb() {
  const bs = Math.max(0, _cbNum(document.getElementById('cb-pago-bs')?.value, 0));
  const tasa = Math.max(0.0001, _cbNum(document.getElementById('cb-pago-tasa')?.value, _cbTasaActiva()));
  const usdEl = document.getElementById('cb-pago-usd');
  if (usdEl) usdEl.value = (bs / tasa).toFixed(2);
}

async function _insertarPagoCasilleroUnificadoCb({ clienteNombre, casilleroId = 1, cantidadPagada = 0, montoBs = 0, referencia = '', observacion = '' }) {
  const dbCliente = _cbDb();
  if (!dbCliente) return;

  const payload = {
    cliente_nombre: clienteNombre,
    casillero_id: casilleroId || 1,
    cantidad_pagada: Math.max(0, Math.round(_cbNum(cantidadPagada, 0))),
    monto_bs: Number(Math.max(0, _cbNum(montoBs, 0)).toFixed(4)),
    referencia_pago: referencia || null,
    observacion: observacion || null
  };

  try {
    await dbCliente.from('casilleros_pagos_clientes').insert(payload);
  } catch (_) {}
}

async function guardarCobroFacturaCb() {
  if (!_cbFacturaAbonoActiva) return;
  const fac = _cbFacturaAbonoActiva;
  const salUsd = _cbSaldoUsdFactura(fac);
  const salBs = _cbSaldoBsFactura(fac);

  const tipoPago = document.getElementById('cb-pago-tipo')?.value || 'Efectivo USD';
  const tasa = Math.max(0.0001, _cbNum(document.getElementById('cb-pago-tasa')?.value, _cbTasaActiva()));
  const montoUsd = Math.max(0, _cbNum(document.getElementById('cb-pago-usd')?.value, 0));
  const montoBs = Math.max(0, _cbNum(document.getElementById('cb-pago-bs')?.value, montoUsd * tasa));
  const referencia = (document.getElementById('cb-pago-ref')?.value || '').trim();
  const obs = (document.getElementById('cb-pago-obs')?.value || '').trim();
  const incluyeCas = Boolean(document.getElementById('cb-pago-incluye-cas')?.checked);
  const cantCasAbono = Math.max(0, Math.round(_cbNum(document.getElementById('cb-pago-cas-cant')?.value, 0)));
  const montoCasBs = Math.max(0, _cbNum(document.getElementById('cb-pago-cas-bs')?.value, 0));

  if (montoUsd <= 0 && montoBs <= 0) {
    alert('Ingresa un monto válido a cobrar.');
    return;
  }

  if (montoUsd > salUsd + 0.02) {
    alert(`El monto en USD (${_cbUsd(montoUsd)}) supera el saldo pendiente (${_cbUsd(salUsd)}).`);
    return;
  }

  const dbCliente = _cbDb();
  if (!dbCliente) {
    alert('No hay conexión activa con la base de datos.');
    return;
  }

  const recibo = _cbSiguienteRecibo('COB');
  const nuevoSaldoUsd = Math.max(0, Number((salUsd - montoUsd).toFixed(4)));
  const nuevoSaldoBs = Math.max(0, Number((salBs - montoBs).toFixed(4)));
  const nuevoPagadoUsd = Math.max(0, Number((_cbNum(fac.total_usd, 0) - nuevoSaldoUsd).toFixed(4)));
  const nuevoPagadoBs = Math.max(0, Number((_cbNum(fac.total_bs, 0) - nuevoSaldoBs).toFixed(4)));
  const nuevoEstadoCobro = nuevoSaldoUsd <= 0.009 ? 'pagada' : 'parcial';

  const obsFinal = incluyeCas
    ? `[Casillero: ${cantCasAbono} und / Bs. ${montoCasBs.toFixed(2)}] ${obs}`.trim()
    : (obs || null);

  const payloadCobro = {
    recibo_codigo: recibo,
    fecha_pago: new Date().toISOString(),
    factura_id: fac.id,
    numero_factura: fac.numero_factura || `FAC-${fac.id}`,
    cliente_id: fac.cliente_id ?? null,
    cliente_nombre: fac.cliente_nombre || 'Cliente',
    tipo_pago: incluyeCas ? `${tipoPago} (Casillero)` : tipoPago,
    moneda: tipoPago.includes('Bs.') ? 'BS' : 'USD',
    tasa_cambio: tasa,
    monto_usd: Number(montoUsd.toFixed(4)),
    monto_bs: Number(montoBs.toFixed(4)),
    referencia: referencia || recibo,
    observaciones: obsFinal,
    registrado_por: _cbUsuario(),
    estado: 'activo'
  };

  const { data: cobroCreado, error: errCobro } = await dbCliente
    .from('cobros_facturas')
    .insert(payloadCobro)
    .select('*')
    .single();

  if (errCobro) {
    alert('Error guardando cobro en SQL: ' + errCobro.message);
    return;
  }

  if (incluyeCas && (cantCasAbono > 0 || montoCasBs > 0)) {
    const vCli = _cbVistaCasillerosClientes.find(v => _cbNormNombre(v.cliente_nombre) === _cbNormNombre(fac.cliente_nombre));
    await _insertarPagoCasilleroUnificadoCb({
      clienteNombre: fac.cliente_nombre || 'Cliente',
      casilleroId: vCli?.casillero_id || 1,
      cantidadPagada: cantCasAbono,
      montoBs: montoCasBs > 0 ? montoCasBs : montoBs,
      referencia: referencia || recibo,
      observacion: `Cobro factura ${fac.numero_factura || fac.id} (${recibo})`
    });
  }

  const { error: errFac } = await dbCliente
    .from('facturas')
    .update({
      monto_pagado_usd: nuevoPagadoUsd,
      saldo_pendiente_usd: nuevoSaldoUsd,
      monto_pagado_bs: nuevoPagadoBs,
      saldo_pendiente_bs: nuevoSaldoBs,
      estado_cobro: nuevoEstadoCobro
    })
    .eq('id', fac.id);

  if (errFac) {
    alert('El cobro se guardó, pero hubo un error actualizando el saldo en facturas: ' + errFac.message);
  }

  cerrarModalPagoCb();

  const msgEl = document.getElementById('cb-msg');
  if (msgEl) {
    msgEl.textContent = `Cobro ${recibo} registrado para ${fac.numero_factura || `FAC-${fac.id}`} por ${_cbUsd(montoUsd)} (${_cbBs(montoBs, 2)}).`;
  }

  await cargarCobranzas();
  if (cobroCreado) abrirReciboCobroCb(cobroCreado.recibo_codigo, 'factura');
}

function _poblarSelectClientesCasillerosCb() {
  const sel = document.getElementById('cb-cas-cliente');
  if (!sel) return;
  const actual = sel.value;
  const resumen = _cbResumenCasillerosPorCliente();

  const mapa = new Map();
  for (const r of resumen) {
    const idKey = r.cliente_id != null && String(r.cliente_id).trim() !== ''
      ? String(r.cliente_id)
      : `nom:${_cbNormNombre(r.cliente_nombre)}`;
    mapa.set(idKey, { id: idKey, nombre: r.cliente_nombre, pendientes: r.pendientes });
  }
  for (const c of _cbClientes) {
    if (c.id != null) {
      const idStr = String(c.id);
      const nom = c.nombre || c.razon_social || `Cliente ${c.id}`;
      const rMatch = resumen.find(r => String(r.cliente_id) === idStr || _cbNormNombre(r.cliente_nombre) === _cbNormNombre(nom));
      if (!mapa.has(idStr)) {
        mapa.set(idStr, { id: idStr, nombre: nom, pendientes: rMatch ? rMatch.pendientes : 0 });
      }
    }
  }
  for (const f of _cbFacturas) {
    if (f.cliente_id != null) {
      const idStr = String(f.cliente_id);
      const nom = f.cliente_nombre || `Cliente ${f.cliente_id}`;
      if (!mapa.has(idStr)) {
        mapa.set(idStr, { id: idStr, nombre: nom, pendientes: 0 });
      }
    }
  }

  const opciones = Array.from(mapa.values())
    .sort((a, b) => b.pendientes - a.pendientes || a.nombre.localeCompare(b.nombre, 'es'));

  sel.innerHTML = '<option value="">-- Selecciona cliente --</option>' +
    opciones.map(o => `<option value="${_cbEsc(o.id)}">${_cbEsc(o.nombre)}${o.pendientes > 0 ? ` (${o.pendientes} pend.)` : ''}</option>`).join('');

  if (_cbClienteElegidoManual && actual && opciones.some(o => String(o.id) === String(actual))) {
    sel.value = actual;
  } else {
    const conPend = opciones.find(o => o.pendientes > 0);
    if (conPend) {
      sel.value = conPend.id;
    } else if (actual && opciones.some(o => String(o.id) === String(actual))) {
      sel.value = actual;
    } else if (opciones.length > 0) {
      sel.value = opciones[0].id;
    }
  }
}

function onSeleccionClienteCasilleroCb() {
  _cbClienteElegidoManual = true;
  autocompletarCasillerosClienteCb();
}

function autocompletarCasillerosClienteCb() {
  const sel = document.getElementById('cb-cas-cliente');
  const cliId = sel?.value || '';
  const rawTexto = sel?.selectedOptions?.[0]?.textContent || '';
  const cliNombre = rawTexto.replace(/\s*\(\d+\s*pend\.\)\s*$/i, '').trim();
  const cantEl = document.getElementById('cb-cas-cant');

  if (!cliId && !cliNombre) return;

  const lista = _cbResumenCasillerosPorCliente();
  const res = lista.find(r =>
    (cliId && (String(r.cliente_id) === String(cliId) || `nom:${_cbNormNombre(r.cliente_nombre)}` === String(cliId))) ||
    (cliNombre && _cbNormNombre(r.cliente_nombre) === _cbNormNombre(cliNombre))
  );

  if (res && cantEl) {
    cantEl.value = String(res.pendientes > 0 ? res.pendientes : 1);
  }
  recalcularMontoCasilleroCb();
}

function toggleCamposPagoCasilleroCb() {
  const tipoMov = document.getElementById('cb-cas-tipo-mov')?.value || 'cobro_casillero';
  const esCobro = tipoMov === 'cobro_casillero';
  const ids = ['cb-cas-wrap-tipo-pago', 'cb-cas-wrap-tasa', 'cb-cas-wrap-monto-usd', 'cb-cas-wrap-monto-bs'];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) el.style.display = esCobro ? 'block' : 'none';
  }
  recalcularMontoCasilleroCb();
}

function recalcularMontoCasilleroCb() {
  const tipoMov = document.getElementById('cb-cas-tipo-mov')?.value || 'cobro_casillero';
  if (tipoMov !== 'cobro_casillero') return;
  const cant = Math.max(0, Math.round(_cbNum(document.getElementById('cb-cas-cant')?.value, 0)));
  const precioUsd = Math.max(0, _cbNum(document.getElementById('cb-cas-precio-usd')?.value, 0));
  const tasa = Math.max(0.0001, _cbNum(document.getElementById('cb-cas-tasa')?.value, _cbTasaActiva()));
  const totalUsd = cant * precioUsd;
  const totalBs = totalUsd * tasa;

  const usdEl = document.getElementById('cb-cas-monto-usd');
  const bsEl = document.getElementById('cb-cas-monto-bs');
  if (usdEl) usdEl.value = totalUsd.toFixed(2);
  if (bsEl) bsEl.value = totalBs.toFixed(2);
}

function sincronizarCasilleroUsdABsCb() {
  const usd = Math.max(0, _cbNum(document.getElementById('cb-cas-monto-usd')?.value, 0));
  const tasa = Math.max(0.0001, _cbNum(document.getElementById('cb-cas-tasa')?.value, _cbTasaActiva()));
  const bsEl = document.getElementById('cb-cas-monto-bs');
  if (bsEl) bsEl.value = (usd * tasa).toFixed(2);
}

async function registrarMovimientoCasilleroCb() {
  const cliSel = document.getElementById('cb-cas-cliente');
  const cliId = cliSel?.value || '';
  const rawTexto = cliSel?.selectedOptions?.[0]?.textContent || '';
  const cliNombre = rawTexto.replace(/\s*\(\d+\s*pend\.\)\s*$/i, '').trim();
  const tipoMov = document.getElementById('cb-cas-tipo-mov')?.value || 'cobro_casillero';
  const cant = Math.max(0, Math.round(_cbNum(document.getElementById('cb-cas-cant')?.value, 0)));
  const precioUsd = Math.max(0, _cbNum(document.getElementById('cb-cas-precio-usd')?.value, 0));
  const tipoPago = tipoMov === 'cobro_casillero' ? (document.getElementById('cb-cas-tipo-pago')?.value || 'Efectivo USD') : null;
  const tasa = Math.max(0.0001, _cbNum(document.getElementById('cb-cas-tasa')?.value, _cbTasaActiva()));
  const montoUsd = tipoMov === 'cobro_casillero' ? Math.max(0, _cbNum(document.getElementById('cb-cas-monto-usd')?.value, 0)) : 0;
  const montoBs = tipoMov === 'cobro_casillero' ? Math.max(0, _cbNum(document.getElementById('cb-cas-monto-bs')?.value, montoUsd * tasa)) : 0;
  const ref = (document.getElementById('cb-cas-ref')?.value || '').trim();

  if (!cliId && !cliNombre) {
    alert('Selecciona un cliente.');
    return;
  }
  if (cant <= 0) {
    alert('Ingresa una cantidad de casilleros mayor a 0.');
    return;
  }
  if (tipoMov === 'cobro_casillero' && montoUsd <= 0 && montoBs <= 0) {
    alert('Ingresa el monto en USD o Bs. para el cobro de casilleros.');
    return;
  }

  const dbCliente = _cbDb();
  if (!dbCliente) {
    alert('No hay conexión activa con la base de datos.');
    return;
  }

  const cliNumId = cliId && !String(cliId).startsWith('nom:') && Number.isFinite(Number(cliId))
    ? Number(cliId)
    : null;
  const recibo = _cbSiguienteRecibo('CAS');
  const payload = {
    recibo_codigo: recibo,
    fecha_registro: new Date().toISOString(),
    factura_id: null,
    numero_factura: null,
    cliente_id: cliNumId,
    cliente_nombre: cliNombre,
    contraparte_id: cliNumId,
    contraparte_nombre: cliNombre,
    tipo_contraparte: 'cliente',
    tipo_movimiento: tipoMov,
    cantidad_casilleros: cant,
    precio_unitario_usd: Number(precioUsd.toFixed(4)),
    tipo_pago: tipoPago,
    tasa_cambio: tasa,
    monto_usd: Number(montoUsd.toFixed(4)),
    monto_bs: Number(montoBs.toFixed(4)),
    referencia: ref || null,
    observaciones: null,
    registrado_por: _cbUsuario(),
    estado: 'activo'
  };

  try {
    await dbCliente.from('movimientos_casilleros').insert(payload);
  } catch (_) {}

  if (tipoMov === 'cobro_casillero') {
    const vCli = _cbVistaCasillerosClientes.find(v => _cbNormNombre(v.cliente_nombre) === _cbNormNombre(cliNombre));
    await _insertarPagoCasilleroUnificadoCb({
      clienteNombre: cliNombre,
      casilleroId: vCli?.casillero_id || 1,
      cantidadPagada: cant,
      montoBs: montoBs > 0 ? montoBs : montoUsd * tasa,
      referencia: ref || recibo,
      observacion: `Cobro casilleros (${recibo}) - ${tipoPago || ''}`
    });
  }

  _cbClienteElegidoManual = false;
  const msgEl = document.getElementById('cb-msg');
  if (msgEl) msgEl.textContent = `Movimiento de casilleros ${recibo} guardado para ${cliNombre}.`;

  await cargarCobranzas();
  cambiarSubpestanaCobranzas('casilleros');
}

function renderizarModuloCasillerosCb() {
  _poblarSelectClientesCasillerosCb();
  autocompletarCasillerosClienteCb();
  toggleCamposPagoCasilleroCb();

  const tbodyCli = document.getElementById('cb-tabla-casilleros-clientes');
  if (tbodyCli) {
    const lista = _cbResumenCasillerosPorCliente();
    tbodyCli.innerHTML = lista.length === 0
      ? '<tr><td colspan="6" class="cb-mini">No hay registros de casilleros aún.</td></tr>'
      : lista.map(r => `
        <tr>
          <td><strong>${_cbEsc(r.cliente_nombre)}</strong></td>
          <td style="text-align:right;">${r.entregados}</td>
          <td style="text-align:right;">${r.devueltos}</td>
          <td style="text-align:right;">${r.cobrados}</td>
          <td style="text-align:right;"><strong style="color:${r.pendientes > 0 ? '#b91c1c' : '#15803d'};">${r.pendientes}</strong></td>
          <td style="text-align:right;"><strong>${_cbUsd(r.monto_cobrado_usd)}</strong><span class="cb-mini">${_cbBs(r.monto_cobrado_bs, 2)}</span></td>
        </tr>
      `).join('');
  }

  const tbodyMov = document.getElementById('cb-tabla-mov-casilleros');
  if (tbodyMov) {
    const movs = [..._cbMovCasilleros].sort((a, b) => new Date(b.fecha_registro || 0).getTime() - new Date(a.fecha_registro || 0).getTime());
    tbodyMov.innerHTML = movs.length === 0
      ? '<tr><td colspan="8" class="cb-mini">No hay movimientos de casilleros registrados.</td></tr>'
      : movs.map(m => {
        const idJs = _cbJsStr(m.id);
        const est = String(m.estado || 'activo').toLowerCase();
        const badge = est === 'anulado'
          ? '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Anulado</span>'
          : '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Activo</span>';
        const tipo = String(m.tipo_movimiento || '').toLowerCase();
        const opLbl = tipo.includes('devol')
          ? 'Devolución Física'
          : (tipo.includes('cargo') || tipo.includes('entrega'))
            ? 'Cargo Adicional'
            : 'Cobro Casilleros';

        return `
          <tr>
            <td><strong>${_cbEsc(m.recibo_codigo)}</strong><span class="cb-mini">${_cbEsc(_cbFechaHora(m.fecha_registro))}</span></td>
            <td><strong>${_cbEsc(m.cliente_nombre || m.contraparte_nombre || 'Cliente')}</strong></td>
            <td>${_cbEsc(opLbl)}</td>
            <td style="text-align:right;"><strong>${_cbCantMovCasillero(m)}</strong></td>
            <td>${_cbEsc(m.tipo_pago || '—')}<span class="cb-mini">${_cbEsc(m.referencia || '')}</span></td>
            <td style="text-align:right;"><strong>${_cbUsd(m.monto_usd)}</strong><span class="cb-mini">${_cbBs(m.monto_bs, 2)}</span></td>
            <td>${badge}</td>
            <td>
              ${est !== 'anulado'
                ? `<button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="anularMovimientoCasilleroCb('${idJs}')">Anular</button>`
                : '—'}
            </td>
          </tr>
        `;
      }).join('');
  }
}

async function anularMovimientoCasilleroCb(movId) {
  const mov = _cbMovCasilleros.find(m => String(m.id) === String(movId));
  if (!mov) return;
  const motivo = prompt(`Motivo de anulación para ${mov.recibo_codigo || 'el movimiento'}:`, 'Error de registro');
  if (motivo === null) return;

  const dbCliente = _cbDb();
  if (!dbCliente) return;

  try {
    await dbCliente
      .from('movimientos_casilleros')
      .update({
        estado: 'anulado',
        anulado_por: _cbUsuario(),
        fecha_anulacion: new Date().toISOString(),
        motivo_anulacion: motivo.trim() || 'Anulado'
      })
      .eq('id', mov.id);
  } catch (_) {}

  if (mov.recibo_codigo || mov.referencia) {
    try {
      const refClave = mov.recibo_codigo || mov.referencia;
      await dbCliente
        .from('casilleros_pagos_clientes')
        .update({
          observacion: `[ANULADO] ${motivo.trim() || 'Anulado'}`
        })
        .eq('referencia_pago', refClave);
    } catch (_) {}
  }

  await cargarCobranzas();
  cambiarSubpestanaCobranzas('casilleros');
}

function renderizarHistorialPagosCb() {
  const tbody = document.getElementById('cb-tabla-historial-pagos');
  if (!tbody) return;

  const q = (document.getElementById('cb-hist-buscar')?.value || '').trim().toLowerCase();
  const tipoFiltro = document.getElementById('cb-hist-tipo')?.value || '';
  const estFiltro = document.getElementById('cb-hist-estado')?.value || 'todos';

  const combinados = [
    ..._cbCobros.map(c => ({
      origen: 'factura',
      id: c.id,
      recibo: c.recibo_codigo,
      fecha: c.fecha_pago,
      docRef: c.numero_factura || `FAC-${c.factura_id}`,
      cliente: c.cliente_nombre || 'Cliente',
      tipoPago: c.tipo_pago || '',
      referencia: c.referencia || '',
      montoUsd: _cbNum(c.monto_usd, 0),
      montoBs: _cbNum(c.monto_bs, 0),
      estado: (String(c.estado || 'activo').toLowerCase() === 'anulado' || c.fecha_anulacion) ? 'anulado' : 'activo',
      motivoAnulacion: c.motivo_anulacion || ''
    })),
    ..._cbMovCasilleros
      .filter(m => String(m.tipo_movimiento) === 'cobro_casillero')
      .map(m => ({
        origen: 'casillero',
        id: m.id,
        recibo: m.recibo_codigo,
        fecha: m.fecha_registro,
        docRef: `CAS (${_cbCantMovCasillero(m)} und.)`,
        cliente: m.cliente_nombre || m.contraparte_nombre || 'Cliente',
        tipoPago: m.tipo_pago || '',
        referencia: m.referencia || '',
        montoUsd: _cbNum(m.monto_usd, 0),
        montoBs: _cbNum(m.monto_bs, 0),
        estado: (String(m.estado || 'activo').toLowerCase() === 'anulado' || m.fecha_anulacion) ? 'anulado' : 'activo',
        motivoAnulacion: m.motivo_anulacion || ''
      }))
  ].sort((a, b) => new Date(b.fecha || 0).getTime() - new Date(a.fecha || 0).getTime());

  const filtrados = combinados.filter(item => {
    if (estFiltro !== 'todos' && item.estado !== estFiltro) return false;
    if (tipoFiltro && item.tipoPago !== tipoFiltro) return false;
    if (!q) return true;
    const texto = `${item.recibo} ${item.docRef} ${item.cliente} ${item.referencia} ${item.tipoPago}`.toLowerCase();
    return texto.includes(q);
  });

  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay pagos que coincidan con el filtro.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados.map(item => {
    const idJs = _cbJsStr(item.id);
    const origenJs = _cbJsStr(item.origen);
    const badge = item.estado === 'anulado'
      ? '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Anulado</span>'
      : '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Activo</span>';

    return `
      <tr>
        <td><strong>${_cbEsc(item.recibo)}</strong><span class="cb-mini">${_cbEsc(_cbFechaHora(item.fecha))}</span></td>
        <td><strong>${_cbEsc(item.cliente)}</strong><span class="cb-mini">${_cbEsc(item.docRef)}</span></td>
        <td>${_cbEsc(item.tipoPago || '—')}</td>
        <td>${_cbEsc(item.referencia || '—')}${item.motivoAnulacion ? `<span class="cb-mini" style="color:#b91c1c;">Anulado: ${_cbEsc(item.motivoAnulacion)}</span>` : ''}</td>
        <td style="text-align:right;"><strong>${_cbUsd(item.montoUsd)}</strong></td>
        <td style="text-align:right;">${_cbBs(item.montoBs, 2)}</td>
        <td>${badge}</td>
        <td>
          <div style="display:inline-flex; gap:4px; flex-wrap:nowrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="abrirReciboCobroCb('${_cbJsStr(item.recibo)}', '${origenJs}')">Recibo</button>
            ${item.estado !== 'anulado'
              ? `<button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="anularPagoCb('${idJs}', '${origenJs}')">Anular</button>`
              : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function anularPagoCb(pagoId, origen = 'factura') {
  if (origen === 'casillero') {
    await anularMovimientoCasilleroCb(pagoId);
    cambiarSubpestanaCobranzas('historial');
    return;
  }

  const cobro = _cbCobros.find(c => String(c.id) === String(pagoId));
  if (!cobro) return;
  if (String(cobro.estado || 'activo').toLowerCase() === 'anulado' || cobro.fecha_anulacion) return;

  const motivo = prompt(`Motivo de anulación para el recibo ${cobro.recibo_codigo}:`, 'Error de registro');
  if (motivo === null) return;

  const dbCliente = _cbDb();
  if (!dbCliente) return;

  const { error: errUpd } = await dbCliente
    .from('cobros_facturas')
    .update({
      estado: 'anulado',
      anulado_por: _cbUsuario(),
      fecha_anulacion: new Date().toISOString(),
      motivo_anulacion: motivo.trim() || 'Anulado'
    })
    .eq('id', cobro.id);

  if (errUpd) {
    alert('Error anulando el pago: ' + errUpd.message);
    return;
  }

  const fac = _cbFacturas.find(f => String(f.id) === String(cobro.factura_id));
  if (fac) {
    const totalUsd = Math.max(0, _cbNum(fac.total_usd, 0));
    const totalBs = Math.max(0, _cbNum(fac.total_bs, 0));
    const pagadoRestanteUsd = _cbCobros
      .filter(c => String(c.factura_id) === String(fac.id) && String(c.id) !== String(cobro.id) && String(c.estado || 'activo').toLowerCase() !== 'anulado' && !c.fecha_anulacion)
      .reduce((acc, c) => acc + _cbNum(c.monto_usd, 0), 0);
    const pagadoRestanteBs = _cbCobros
      .filter(c => String(c.factura_id) === String(fac.id) && String(c.id) !== String(cobro.id) && String(c.estado || 'activo').toLowerCase() !== 'anulado' && !c.fecha_anulacion)
      .reduce((acc, c) => acc + _cbNum(c.monto_bs, 0), 0);

    const nuevoSaldoUsd = Math.max(0, Number((totalUsd - pagadoRestanteUsd).toFixed(4)));
    const nuevoSaldoBs = Math.max(0, Number((totalBs - pagadoRestanteBs).toFixed(4)));
    const nuevoEstado = nuevoSaldoUsd <= 0.009
      ? 'pagada'
      : nuevoSaldoUsd < totalUsd - 0.009
        ? 'parcial'
        : 'pendiente';

    const { error: errFac } = await dbCliente
      .from('facturas')
      .update({
        monto_pagado_usd: Number(pagadoRestanteUsd.toFixed(4)),
        saldo_pendiente_usd: nuevoSaldoUsd,
        monto_pagado_bs: Number(pagadoRestanteBs.toFixed(4)),
        saldo_pendiente_bs: nuevoSaldoBs,
        estado_cobro: nuevoEstado
      })
      .eq('id', fac.id);

    if (errFac) {
      alert('El pago se anuló, pero hubo un error actualizando la factura: ' + errFac.message);
    }
  }

  const msgEl = document.getElementById('cb-msg');
  if (msgEl) msgEl.textContent = `Pago ${cobro.recibo_codigo} anulado y saldo restaurado.`;

  await cargarCobranzas();
  cambiarSubpestanaCobranzas('historial');
}

function abrirReciboCobroCb(reciboCodigo, origen = 'factura') {
  let datos = null;
  if (origen === 'casillero') {
    const m = _cbMovCasilleros.find(x => String(x.recibo_codigo) === String(reciboCodigo));
    if (m) {
      datos = {
        recibo: m.recibo_codigo,
        fecha: m.fecha_registro,
        cliente: m.cliente_nombre || m.contraparte_nombre,
        concepto: `Cobro de ${_cbCantMovCasillero(m)} casillero(s)`,
        tipoPago: m.tipo_pago,
        referencia: m.referencia,
        tasa: m.tasa_cambio,
        montoUsd: m.monto_usd,
        montoBs: m.monto_bs,
        estado: m.estado,
        usuario: m.registrado_por
      };
    }
  } else {
    const c = _cbCobros.find(x => String(x.recibo_codigo) === String(reciboCodigo));
    if (c) {
      datos = {
        recibo: c.recibo_codigo,
        fecha: c.fecha_pago,
        cliente: c.cliente_nombre,
        concepto: `Abono a factura ${c.numero_factura || `FAC-${c.factura_id}`}`,
        tipoPago: c.tipo_pago,
        referencia: c.referencia,
        tasa: c.tasa_cambio,
        montoUsd: c.monto_usd,
        montoBs: c.monto_bs,
        estado: c.estado,
        usuario: c.registrado_por
      };
    }
  }

  if (!datos) return;
  const cont = document.getElementById('cb-recibo-contenido');
  const overlay = document.getElementById('cb-modal-recibo-overlay');
  if (cont) {
    cont.innerHTML = `
      <div style="border-bottom:2px solid #0f172a; padding-bottom:8px; margin-bottom:10px; display:flex; justify-content:space-between;">
        <div>
          <div style="font-size:11px; font-weight:800; color:#475569;">COMPROBANTE DE COBRO</div>
          <h3 style="margin:2px 0 0; font-size:19px;">${_cbEsc(datos.recibo)}</h3>
        </div>
        <div style="text-align:right; font-size:12px;">
          <div><strong>Fecha:</strong> ${_cbEsc(_cbFechaHora(datos.fecha))}</div>
          <div><strong>Estado:</strong> ${_cbEsc(String(datos.estado || 'activo').toUpperCase())}</div>
        </div>
      </div>
      <div><strong>Cliente:</strong> ${_cbEsc(datos.cliente || 'Cliente')}</div>
      <div><strong>Concepto:</strong> ${_cbEsc(datos.concepto || '—')}</div>
      <div><strong>Tipo de Pago:</strong> ${_cbEsc(datos.tipoPago || '—')}</div>
      <div><strong>Referencia:</strong> ${_cbEsc(datos.referencia || '—')}</div>
      <div><strong>Tasa de Cambio:</strong> ${_cbNum(datos.tasa, 1).toFixed(4)}</div>
      <div style="margin-top:10px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div><strong>Monto USD:</strong> ${_cbUsd(datos.montoUsd)}</div>
        <div><strong>Monto Bs.:</strong> ${_cbBs(datos.montoBs, 2)}</div>
      </div>
      <div style="margin-top:10px; font-size:11.5px; color:#64748b;">Registrado por: ${_cbEsc(datos.usuario || '—')}</div>
    `;
  }
  if (overlay) overlay.style.display = 'flex';
}

function cerrarReciboCb() {
  const overlay = document.getElementById('cb-modal-recibo-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function _leerTablaCb(tabla, opcional = false) {
  try {
    const dbCliente = _cbDb();
    if (!dbCliente) {
      if (!opcional) _cbErroresCarga.push(`Sin conexión a BD al leer ${tabla}`);
      return [];
    }
    const { data, error } = await dbCliente.from(tabla).select('*');
    if (error) {
      if (!opcional) _cbErroresCarga.push(`${tabla}: ${error.message}`);
      return [];
    }
    return Array.isArray(data) ? data : [];
  } catch (e) {
    if (!opcional) _cbErroresCarga.push(`${tabla}: ${e?.message || e}`);
    return [];
  }
}

async function _cargarSaldoExternoCasillerosCb() {
  const candidatos = [
    window.saldosCasillerosClientes,
    window.reporteCasillerosClientes,
    window.casillerosPorCliente
  ];
  for (const arr of candidatos) {
    if (Array.isArray(arr) && arr.length > 0) {
      return arr.map(item => ({
        cliente_id: item.cliente_id ?? item.id_cliente ?? null,
        cliente_nombre: item.cliente_nombre ?? item.cliente ?? item.nombre ?? 'Cliente',
        entregados: item.entregados ?? item.total_entregados ?? null,
        devueltos: item.devueltos ?? item.total_devueltos ?? null,
        cobrados: item.cobrados ?? item.total_cobrados ?? null,
        saldo_pendiente: item.saldo_pendiente ?? item.saldo_en_cliente ?? item.pendientes ?? item.saldo ?? null
      }));
    }
  }

  const dbCliente = _cbDb();
  if (!dbCliente) return [];

  for (const vista of ['v_casilleros_cuentas_por_cobrar_clientes', 'vista_saldo_casilleros_clientes', 'casilleros_saldo_clientes']) {
    try {
      const { data, error } = await dbCliente.from(vista).select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data.map(item => ({
          cliente_id: item.cliente_id ?? item.id_cliente ?? null,
          cliente_nombre: item.cliente_nombre ?? item.cliente ?? item.nombre ?? 'Cliente',
          entregados: item.entregados ?? item.unidades_entregadas ?? item.total_entregados ?? null,
          devueltos: item.devueltos ?? item.unidades_devueltas ?? item.total_devueltos ?? null,
          cobrados: item.cobrados ?? item.unidades_pagadas ?? item.total_cobrados ?? null,
          saldo_pendiente: item.saldo_pendiente ?? item.saldo_pendiente_und ?? item.saldo_en_cliente ?? item.pendientes ?? item.saldo ?? null
        }));
      }
    } catch (_) {}
  }

  return [];
}

async function cargarCobranzas() {
  const host =
    document.getElementById('contenedor-cobranzas') ||
    document.getElementById('contenedor-cobranza');

  if (host && !document.getElementById('cb-tab-analisis')) {
    host.innerHTML = obtenerPlantillaCobranzas();
  }

  _cbErroresCarga = [];

  const [facturas, cobros, movCas, pagosCas, vistaCasCli, clientes, productos, saldoExt] = await Promise.all([
    _leerTablaCb('facturas', false),
    _leerTablaCb('cobros_facturas', false),
    _leerTablaCb('movimientos_casilleros', true),
    _leerTablaCb('casilleros_pagos_clientes', true),
    _leerTablaCb('v_casilleros_cuentas_por_cobrar_clientes', true),
    _leerTablaCb('clientes', false),
    _leerTablaCb('productos', false),
    _cargarSaldoExternoCasillerosCb()
  ]);

  _cbFacturas = [...facturas].sort((a, b) => new Date(b.created_at || b.fecha_emision || 0).getTime() - new Date(a.created_at || a.fecha_emision || 0).getTime());
  _cbCobros = [...cobros].sort((a, b) => new Date(b.fecha_pago || 0).getTime() - new Date(a.fecha_pago || 0).getTime());
  _cbMovCasilleros = [...movCas].sort((a, b) => new Date(b.fecha_registro || 0).getTime() - new Date(a.fecha_registro || 0).getTime());
  _cbPagosCasilleros = Array.isArray(pagosCas) ? pagosCas : [];
  _cbVistaCasillerosClientes = Array.isArray(vistaCasCli) ? vistaCasCli : [];
  _cbClientes = clientes;
  _cbProductos = productos;
  _cbSaldoExternoCasilleros = saldoExt;

  const errEl = document.getElementById('cb-err');
  if (errEl) {
    errEl.textContent = _cbErroresCarga.length ? 'Aviso de lectura: ' + _cbErroresCarga.join(' | ') : '';
  }

  const tasaRef = document.getElementById('cb-tasa-ref');
  if (tasaRef) tasaRef.textContent = _cbTasaActiva().toFixed(4);

  renderizarAnalisisCobranzaCb();
  renderizarCuentasPorCobrarCb();
  renderizarModuloCasillerosCb();
  renderizarHistorialPagosCb();
  cambiarSubpestanaCobranzas(_cbSubpestana);
}

Object.assign(window, {
  obtenerPlantillaCobranzas,
  cambiarSubpestanaCobranzas,
  renderizarAnalisisCobranzaCb,
  renderizarCuentasPorCobrarCb,
  toggleDetalleClienteCxC,
  abrirModalPagoFacturaCb,
  cerrarModalPagoCb,
  llenarSaldoTotalModalCb,
  recalcularPagoDesdeUsdCb,
  recalcularPagoDesdeBsCb,
  toggleAbonoCasilleroModalCb,
  guardarCobroFacturaCb,
  onSeleccionClienteCasilleroCb,
  autocompletarCasillerosClienteCb,
  toggleCamposPagoCasilleroCb,
  recalcularMontoCasilleroCb,
  sincronizarCasilleroUsdABsCb,
  registrarMovimientoCasilleroCb,
  renderizarModuloCasillerosCb,
  anularMovimientoCasilleroCb,
  renderizarHistorialPagosCb,
  anularPagoCb,
  abrirReciboCobroCb,
  cerrarReciboCb,
  cargarCobranzas,
  cargarModuloCobranzas: cargarCobranzas
});
```[cite: 12]

### Cómo probarlo y verificar la sincronización
1. Reemplaza `js/cobranzas.js` con este código y recarga la página con **`Ctrl + F5`**[cite: 12].
2. Entra a **Cobranzas** → pestaña **3. Pagos de Casilleros** (o **2. Cuentas por Cobrar** → **Cobrar** activando *"Este cobro también abona / paga casilleros del cliente"*)[cite: 12].
3. Registra un cobro de casilleros y luego ejecuta en Supabase:
   ```sql
   select * from public.v_casilleros_cuentas_por_cobrar_clientes;
   select * from public.casilleros_pagos_clientes;
